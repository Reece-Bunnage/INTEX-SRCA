// Admins delete reports that were already checked. A deleted report leaves
// every list and figure, its photos are erased, and the worker's phone is
// told to drop its copy instead of sending it again.

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const app = require('../app');
const workRecords = require('../data/work-records');
const { can } = require('../lib/permissions');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await closeDatabase();
});
beforeEach(() => resetDatabase({ office: true }));

const get = (path, cookie) => fetch(baseUrl + path, { redirect: 'manual', headers: cookie ? { cookie } : {} });
const post = (path, fields, cookie) => fetch(baseUrl + path, {
  method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) },
});
const postJson = (path, json, cookie) => fetch(baseUrl + path, {
  method: 'POST', body: JSON.stringify(json), headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
});
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PHOTO_ID = 'bbbbbbbb-2222-4333-8444-555555555555';
const putPhoto = (recordId, cookie) => fetch(`${baseUrl}/work/api/records/${recordId}/photos/${PHOTO_ID}`, {
  method: 'PUT', body: JPEG,
  headers: { 'Content-Type': 'image/jpeg', 'X-Photo-Info': encodeURIComponent(JSON.stringify({ kind: 'receipt' })), cookie },
});
const newRecord = (overrides = {}) => ({
  id: '11111111-2222-4333-8444-555555555555',
  revision: 'aaaaaaaa-2222-4333-8444-555555555555',
  kind: 'school_payment',
  details: { student: 'Lily P. (Year 4)', school: 'Hillside Primary School', amount: 300, currency: 'SBD' },
  occurredOn: new Date().toISOString().slice(0, 10),
  community: 'East Point',
  location: null,
  baseVersion: 0,
  photoIds: [PHOTO_ID],
  photosExpected: 1,
  ...overrides,
});

/** A report from Joseph R.'s phone, with its receipt, approved by an editor. */
async function acceptedReport() {
  const worker = await sessionCookie('field_worker');
  assert.equal((await postJson('/work/api/records', newRecord(), worker)).status, 201);
  assert.equal((await putPhoto(newRecord().id, worker)).status, 201);
  assert.equal((await post(`/office/checks/${newRecord().id}/accept`, {}, await sessionCookie('editor'))).status, 303);
  return { id: newRecord().id, worker };
}

test('only admins may delete reports', () => {
  for (const role of ['field_worker', 'viewer', 'editor']) assert.equal(can({ role, active: true }, 'records.delete'), false, role);
  assert.equal(can({ role: 'admin', active: true }, 'records.delete'), true);
});

test('the delete button is shown to admins on checked reports only', async () => {
  const worker = await sessionCookie('field_worker');
  await postJson('/work/api/records', newRecord(), worker);
  const admin = await sessionCookie('admin');
  const path = `/office/checks/${newRecord().id}`;
  assert.doesNotMatch(await (await get(path, admin)).text(), /\/delete"/, 'not while it waits for a check');
  assert.equal((await post(`${path}/delete`, {}, admin)).status, 422, 'waiting reports can’t be deleted');
  assert.ok(await workRecords.getRecord(newRecord().id), 'and it is still there');

  await post(`${path}/request-change`, { note: 'Add the term.' }, await sessionCookie('editor'));
  assert.match(await (await get(path, admin)).text(), /action="\/office\/checks\/[^"]+\/delete"/, 'shown once checked');
  assert.doesNotMatch(await (await get(path, await sessionCookie('editor'))).text(), /\/delete"/, 'not to editors');
});

test('editors, viewers and field workers can’t delete a report', async () => {
  const { id } = await acceptedReport();
  for (const role of ['editor', 'viewer', 'field_worker']) {
    assert.equal((await post(`/office/checks/${id}/delete`, {}, await sessionCookie(role))).status, 403, role);
  }
  assert.ok(await workRecords.getRecord(id));
});

test('deleting a checked report hides it, erases its photos and logs who did it', async () => {
  const { id, worker } = await acceptedReport();
  const [{ media_id: mediaId }] = await query('SELECT m.media_id FROM entry_media m JOIN field_entry e USING (entry_id) WHERE e.client_uuid = ?', [id]);
  const admin = await sessionCookie('admin');

  const res = await post(`/office/checks/${id}/delete`, {}, admin);
  assert.equal(res.status, 303);
  assert.match(res.headers.get('location'), /^\/office\/checks\?view=checked/);

  assert.equal(await workRecords.getRecord(id), null);
  assert.equal((await get(`/office/checks/${id}`, admin)).status, 404);
  assert.ok(!(await workRecords.listRecords()).some((record) => record.id === id), 'gone from lists');
  assert.equal((await get(`/office/evidence/${PHOTO_ID}`, admin)).status, 404, 'photo no longer served');
  const [media] = await query('SELECT jpeg_bytes, removed_at FROM entry_media WHERE media_id = ?', [mediaId]);
  assert.equal(media.jpeg_bytes, null, 'photo bytes erased');
  assert.ok(media.removed_at);
  const [row] = await query('SELECT deleted_at, deleted_by::int AS deleted_by FROM field_entry WHERE client_uuid = ?', [id]);
  assert.ok(row.deleted_at);
  const [audit] = await query("SELECT action, staff_id::int AS staff_id FROM audit_event WHERE record_type = 'field_entry' AND action = 'deleted'");
  assert.equal(audit.staff_id, row.deleted_by, 'the audit log names the admin');

  // The phone is told to drop its copy, and a resend doesn't bring it back.
  const list = await (await get('/work/api/records', worker)).json();
  assert.ok(!list.records.some((record) => record.id === id));
  assert.deepEqual(list.deletedIds, [id]);
  const resend = await postJson('/work/api/records', newRecord({ revision: 'cccccccc-2222-4333-8444-555555555555' }), worker);
  assert.equal(resend.status, 410);
  assert.equal((await resend.json()).result, 'deleted');
  assert.equal(await workRecords.getRecord(id), null, 'still deleted');

  // Another worker still can't learn anything about it. Mary A. (id 5) does
  // home visits, so her record passes the checks and reaches the owner check.
  const mary = await sessionCookie(5);
  const marysCopy = newRecord({ kind: 'home_visit', details: { household: 'Family K.' }, photoIds: [], photosExpected: 0 });
  assert.equal((await postJson('/work/api/records', marysCopy, mary)).status, 403);
  assert.deepEqual((await (await get('/work/api/records', mary)).json()).deletedIds, []);
});
