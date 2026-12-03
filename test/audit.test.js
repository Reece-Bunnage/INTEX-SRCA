const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const app = require('../app');
const audit = require('../data/audit');
const pages = require('../data/site-pages');
let server, origin;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); await closeDatabase(); });
beforeEach(() => resetDatabase({ office: true }));
const get = async (url, role = 'admin') => fetch(origin + url, { redirect: 'manual', headers: role ? { cookie: await sessionCookie(role) } : {} });

test('audit page is admin-only, noncacheable and has no mutation endpoint', async () => {
  assert.equal((await get('/office/audit', null)).status, 303);
  for (const role of ['editor', 'viewer', 'field_worker']) assert.equal((await get('/office/audit', role)).status, 403);
  const response = await get('/office/audit');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal((await fetch(origin + '/office/audit', { method: 'POST', headers: { cookie: await sessionCookie('admin') } })).status, 404);
  const html = await (await get('/office', 'editor')).text();
  assert.doesNotMatch(html, /href="\/office\/audit"/);
});

test('UTC end dates are inclusive, filters combine, and pagination retains filters', async () => {
  for (let i = 0; i < 27; i++) await query(`INSERT INTO audit_event (staff_id, record_type, record_id, action, summary, created_at)
    VALUES (1, 'staff', 1, 'mfa', ?, '2026-12-03 23:59:59')`, [`Marker ${i}`]);
  await query(`INSERT INTO audit_event (staff_id, record_type, record_id, action, summary, created_at)
    VALUES (2, 'staff', 2, 'mfa', 'Wrong staff', '2026-12-03 12:00:00'),
    (1, 'staff', 1, 'mfa', 'Next day', '2026-12-04 00:00:00')`);
  const filters = 'staff=1&action=mfa&type=staff&from=2026-12-03&to=2026-12-03';
  const html = await (await get('/office/audit?' + filters)).text();
  assert.match(html, /of 27 events/);
  assert.doesNotMatch(html, /Wrong staff|Next day/);
  assert.match(html, /page=2/);
  assert.match(html, /staff=1/);
  const second = await (await get('/office/audit?' + filters + '&page=2')).text();
  assert.match(second, /Showing 26.*27 of 27/);
  assert.equal((await get('/office/audit?from=2026-02-30')).status, 422);
});

test('CSV issuance logs actor, filters, count and IDs, including empty exports; unauthorized requests do not log', async () => {
  const beforeCount = (await query("SELECT count(*)::int AS n FROM audit_event WHERE action='exported'"))[0].n;
  assert.equal((await get('/office/messages/download.csv', 'editor')).status, 403);
  assert.equal((await query("SELECT count(*)::int AS n FROM audit_event WHERE action='exported'"))[0].n, beforeCount);
  const response = await get('/office/messages/download.csv?view=all');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/csv/);
  const [event] = await query("SELECT * FROM audit_event WHERE action='exported' ORDER BY audit_event_id DESC");
  assert.equal(Number(event.staff_id), 1);
  assert.equal(event.details.dataset, 'messages');
  assert.equal(event.details.view, 'all');
  assert.ok(event.details.recordCount > 0);
  assert.equal(event.details.recordIds.length, event.details.recordCount);
  assert.equal((await get('/office/messages/download.csv?view=all&q=UNMATCHED_PRIVATE_SEARCH_123')).status, 200);
  const [empty] = await query("SELECT * FROM audit_event WHERE action='exported' ORDER BY audit_event_id DESC");
  assert.equal(empty.details.recordCount, 0);
  assert.deepEqual(empty.details.recordIds, []);
  assert.equal(empty.details.filters.searchApplied, true);
  assert.doesNotMatch(JSON.stringify(empty), /UNMATCHED_PRIVATE/);
});

test('a logging failure prevents CSV issuance', async () => {
  const original = audit.log;
  audit.log = async () => { throw new Error('Simulated audit outage'); };
  try {
    const response = await get('/office/messages/download.csv?view=all');
    assert.equal(response.status, 500);
    assert.equal(response.headers.get('content-disposition'), null);
    assert.doesNotMatch(response.headers.get('content-type'), /csv/);
  } finally { audit.log = original; }
});

test('website drafts and publication events reach the central audit log', async () => {
  const key = 'home';
  const draft = await pages.latest(key);
  assert.equal((await pages.save(key, { ...draft.content, baseVersion: draft.version, heading: 'Audited heading' }, 2)).status, 200);
  const latest = await pages.latest(key);
  assert.equal((await pages.setPublication(key, { baseVersion: latest.version, publicationGeneration: (await pages.publication(key)).generation }, 1, true)).status, 200);
  const events = await query("SELECT action, staff_id, details FROM audit_event WHERE record_type='site_page' ORDER BY audit_event_id");
  assert.deepEqual(events.map((e) => e.action), ['draft', 'published']);
  assert.equal(events[0].details.pageKey, 'home');
  assert.equal(Number(events[1].staff_id), 1);
  await assert.rejects(require('../db/knex')('audit_event').update({ summary: 'tampered' }), /permission denied/i);
  await assert.rejects(require('../db/knex')('audit_event').delete(), /permission denied/i);
});
