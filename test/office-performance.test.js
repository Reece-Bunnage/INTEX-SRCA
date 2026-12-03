const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const sharp = require('sharp');
const app = require('../app');
const db = require('../db/knex');
const records = require('../data/work-records');
const { contactsPage } = require('../data/contact-index');
const supporters = require('../data/supporters');
const { contactRows } = require('../lib/crm');

let server, base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await closeDatabase(); });
beforeEach(async () => { await resetDatabase({ office: true }); });
const get = async (path, role = 'editor') => fetch(base + path, {
  redirect: 'manual', headers: role ? { cookie: await sessionCookie(role) } : {},
});
const filters = (extra = {}) => ({ q: '', type: '', stage: '', queue: 'all', ...extra });

test('contact list summaries preserve journey, follow-up and activity rules without per-inquiry queries', async () => {
  const inquiries = await supporters.listInquiries();
  const old = contactRows(await supporters.listContacts(), await Promise.all(inquiries.map((i) => supporters.getInquiry(i.id))));
  let queries = 0;
  const countQuery = () => queries++;
  db.on('query', countQuery);
  let result;
  try { result = await contactsPage(filters(), 2, 1); } finally { db.removeListener('query', countQuery); }
  assert.equal(queries, 2, 'two set-based queries regardless of inquiry count');
  const fields = ['id', 'name', 'inquiryCount', 'activeCount', 'dueCount', 'completedCount', 'lastActivity'];
  for (const row of result.rows) {
    const previous = old.find((contact) => contact.id === row.id);
    for (const field of fields) assert.deepEqual(row[field], previous[field], `${row.name}: ${field}`);
    assert.equal(row.latest?.journey.label, previous.latest?.journey.label);
    assert.deepEqual(row.next, previous.next ? { id: previous.next.id, followUpOn: previous.next.followUpOn } : null);
    assert.deepEqual(row.owners.map((owner) => owner.id).sort(), previous.owners.map((owner) => owner.id).sort());
  }
  assert.equal(result.summary.inquiries, inquiries.length);
});

test('contact filters run before pagination; totals, queue counts and navigation remain global', async () => {
  await query(`INSERT INTO contact (name, email, country_region)
    SELECT 'Performance contact ' || lpad(n::text, 3, '0'), 'perf-' || n || '@example.org', 'Fiji'
    FROM generate_series(1, 61) n`);
  await query(`INSERT INTO inquiry (contact_id, inquiry_type, status, message, source_page, contact_consent, newsletter_opt_in, assigned_staff_id)
    SELECT contact_id, 'donor', 'New', 'Private body not needed in the list', '/contact', true, false, 2
    FROM contact WHERE email LIKE 'perf-%'`);
  const selected = filters({ q: 'PERFORMANCE CONTACT', type: 'donor', stage: 'received', queue: 'mine' });
  const first = await contactsPage(selected, 2, 1);
  const second = await contactsPage(selected, 2, 2);
  const last = await contactsPage(selected, 2, '999999');
  assert.equal(first.pagination.total, 61);
  assert.equal(first.rows.length, 25);
  assert.equal(second.rows.length, 25);
  assert.equal(last.pagination.page, 3);
  assert.equal(last.rows.length, 11);
  assert.equal(new Set([...first.rows, ...second.rows, ...last.rows].map((row) => row.id)).size, 61);
  assert.equal(first.summary.contacts, 68, 'summary covers contacts outside the current search');
  assert.equal(first.queueCounts.all, 68);
  assert.equal((await contactsPage(filters({ q: '%' }), 2, 1)).pagination.total, 0, 'search treats SQL wildcard characters literally');
  assert.equal((await contactsPage(selected, 2, '-2')).pagination.page, 1);
  const html = await (await get('/office/contacts?q=performance&type=donor&stage=received&queue=mine&page=2')).text();
  assert.match(html, /Showing 26–50/);
  assert.match(html, /queue=mine&amp;type=donor&amp;stage=received&amp;page=3/);
  assert.doesNotMatch(html, /Private body not needed/);
  const empty = await (await get('/office/contacts?q=not-a-contact&page=100')).text();
  assert.match(empty, /No contacts match/);
  assert.match(empty, /Showing 0–0/);
});

test('checked reports page in stable groups and bounded queries, with private thumbnail URLs', async () => {
  await query(`INSERT INTO field_entry (client_uuid, entry_type, entry_date, recorded_by, location_description, review_status, details)
    SELECT gen_random_uuid(), 'home_visit', CURRENT_DATE, 4, 'Test community',
      CASE WHEN n <= 28 THEN 'changes_requested' ELSE 'accepted' END,
      jsonb_build_object('household', 'Performance household ' || n)
    FROM generate_series(1, 60) n`);
  let queries = 0;
  const countQuery = () => queries++;
  db.on('query', countQuery);
  let first;
  try { first = await records.checkedRecordsPage(1, true); } finally { db.removeListener('query', countQuery); }
  assert.equal(queries, 2);
  const second = await records.checkedRecordsPage(2, true);
  assert.equal(first.records.length, 25);
  assert.equal(second.records.length, 25);
  assert.equal(new Set([...first.records, ...second.records].map((r) => r.id)).size, 50);
  const expected = await query(`SELECT client_uuid FROM field_entry WHERE client_uuid IS NOT NULL
    AND review_status IN ('changes_requested', 'accepted')
    ORDER BY CASE WHEN review_status = 'changes_requested' THEN 0 ELSE 1 END, updated_at DESC, entry_id DESC LIMIT 25`);
  assert.deepEqual(first.records.map((row) => row.id), expected.map((row) => row.client_uuid));
  const viewer = await records.checkedRecordsPage(1, false);
  assert.ok(viewer.records.every((row) => row.title === row.kindLabel && !row.photos.length));
  const last = await records.checkedRecordsPage('999999', true);
  assert.equal(last.pagination.page, last.pagination.pages);
  const html = await (await get('/office/checks?view=checked&page=2')).text();
  assert.match(html, /Showing 26–50/);
  assert.match(html, /view=checked&amp;page=3/);
});

test('evidence thumbnails stay small, retain authorization, preserve originals and respect removal after caching', async () => {
  const photoId = randomUUID();
  const [{ entry_id }] = await query('SELECT entry_id FROM field_entry LIMIT 1');
  const bytes = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#28533d' } })
    .jpeg({ quality: 90 }).toBuffer();
  await query(`INSERT INTO entry_media (entry_id, client_uuid, file_path, mime_type, jpeg_bytes)
    VALUES (?, ?, ?, 'image/jpeg', ?)`, [entry_id, photoId, `database:${photoId}`, bytes]);
  const path = `/office/evidence/${photoId}/thumbnail`;
  assert.equal((await get(path, null)).status, 303);
  assert.equal((await get(path, 'viewer')).status, 403);
  assert.equal((await get(path, 'field_worker')).status, 403);
  const response = await get(path);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.match(response.headers.get('content-type'), /image\/jpeg/);
  const preview = Buffer.from(await response.arrayBuffer());
  const info = await sharp(preview).metadata();
  assert.ok(info.width <= 160 && info.height <= 160);
  assert.ok(preview.length < 20_000 && preview.length < bytes.length);
  const original = Buffer.from(await (await get(`/office/evidence/${photoId}`)).arrayBuffer());
  assert.deepEqual(original, bytes);
  const html = await (await get('/office/checks?view=checked')).text();
  assert.ok([...html.matchAll(/<img[^>]+src="([^"]+)"/g)].every((match) => match[1].endsWith('/thumbnail')));
  await query('UPDATE entry_media SET removed_at = now() WHERE client_uuid = ?', [photoId]);
  assert.equal((await get(path)).status, 404, 'cached preview cannot bypass removal');
  assert.equal((await get('/office/evidence/not-a-uuid/thumbnail')).status, 404);
});

test('invalid legacy JPEGs never cause original evidence to be sent as a thumbnail', async () => {
  const photoId = randomUUID();
  const [{ entry_id }] = await query('SELECT entry_id FROM field_entry LIMIT 1');
  await query(`INSERT INTO entry_media (entry_id, client_uuid, file_path, mime_type, jpeg_bytes)
    VALUES (?, ?, ?, 'image/jpeg', ?)`, [entry_id, photoId, `database:${photoId}`, Buffer.from([255, 216, 255, 0])]);
  assert.equal((await get(`/office/evidence/${photoId}/thumbnail`)).status, 404);
});
