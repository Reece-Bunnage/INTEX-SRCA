const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const app = require('../app');
let server, origin;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await closeDatabase(); });
beforeEach(() => resetDatabase({ stories: false }));
const payload = (changes = {}) => ({ id: randomUUID(), revision: randomUUID(), baseVersion: 0, kind: 'home_visit',
  details: { household: 'Test household', notes: 'Follow up next week.' }, occurredOn: '2026-12-01',
  community: 'Test community', location: null, photoIds: [], photosExpected: 0, ...changes });
async function request(path, { role = 'field_worker', method = 'GET', json, bytes } = {}) {
  return fetch(origin + path, { method, redirect: 'manual', headers: {
    ...(role ? { cookie: await sessionCookie(role) } : {}),
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(bytes ? { 'Content-Type': 'image/jpeg', 'X-Photo-Info': encodeURIComponent(JSON.stringify({ kind: 'photo', showsPerson: false })) } : {}),
  }, ...(json ? { body: JSON.stringify(json) } : {}), ...(bytes ? { body: bytes } : {}) });
}
const send = (json, role) => request('/work/api/records', { method: 'POST', json, role });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

test('mobile starts empty with no fictional suggestions or demo controls', async () => {
  const page = await (await request('/work')).text();
  assert.doesNotMatch(page, /Demo testing controls|data-sim-controls|Hillside Primary|Lily P\./);
  assert.deepEqual((await (await request('/work/api/records')).json()).records, []);
  const help = await (await request('/work/help')).text();
  assert.doesNotMatch(help, /fictional|Grace T\./);
  assert.match(help, /How to put the app on your phone \(Android\)/);
  assert.match(help, /Add to Home screen/);
});

test('concurrent retries create one durable record; other workers cannot see or overwrite it', async () => {
  const record = payload();
  const replies = await Promise.all(Array.from({ length: 5 }, () => send(record)));
  assert.equal(replies.filter((res) => res.status === 201).length, 1);
  assert.ok(replies.every((res) => [200, 201].includes(res.status)));
  const rows = await query('SELECT details, version FROM field_entry WHERE client_uuid = ?', [record.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].details.household, 'Test household');
  assert.equal((await send(record, 5)).status, 403);
  assert.deepEqual((await (await request('/work/api/records', { role: 5 })).json()).records, []);
  require('../data/office-demo').resetDemo();
  delete require.cache[require.resolve('../data/work-records')];
  const reloaded = require('../data/work-records');
  assert.equal((await reloaded.getRecord(record.id)).details.household, 'Test household');
  assert.equal((await (await request('/work/demo-api/records')).json()).records[0].id, record.id, 'old installed apps still sync');
});

test('photo bytes are durable, private, retry safe and removed evidence is no longer served', async () => {
  const photoId = randomUUID();
  const record = payload({ photoIds: [photoId], photosExpected: 1 });
  assert.equal((await send(record)).status, 201);
  assert.equal((await request(`/office/checks/${record.id}/accept`, { role: 'editor', method: 'POST' })).status, 422, 'cannot accept before photos arrive');
  const photoPath = `/work/api/records/${record.id}/photos/${photoId}`;
  assert.equal((await request(photoPath, { method: 'PUT', bytes: JPEG })).status, 201);
  assert.equal((await request(photoPath, { method: 'PUT', bytes: JPEG })).status, 200);
  const rows = await query('SELECT jpeg_bytes FROM entry_media WHERE client_uuid = ?', [photoId]);
  assert.deepEqual(rows[0].jpeg_bytes, JPEG);
  assert.equal((await request(`/office/evidence/${photoId}`, { role: 'viewer' })).status, 403);
  assert.equal((await request(`/office/evidence/${photoId}`, { role: null })).status, 303);
  const image = await request(`/office/evidence/${photoId}`, { role: 'editor' });
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), JPEG);
  assert.equal(image.headers.get('cache-control'), 'private, no-store');
  assert.equal((await send({ ...record, revision: randomUUID(), baseVersion: 1, photosExpected: 0, photoIds: [] })).status, 200);
  assert.equal((await request(`/office/evidence/${photoId}`, { role: 'editor' })).status, 404);
});

test('conflict retries preserve one copy and accepted records cannot be silently overwritten', async () => {
  const record = payload();
  await send(record);
  const repo = require('../data/work-records');
  await repo.correctRecord(2, record.id, { notes: 'Office correction' });
  const stale = { ...record, revision: randomUUID(), baseVersion: 1 };
  assert.equal((await send(stale)).status, 409);
  assert.equal((await send(stale)).status, 409);
  const conflicted = await repo.getRecord(record.id);
  assert.equal(conflicted.openConflicts.length, 1);
  assert.equal(await repo.acceptRecord(2, record.id), null);
  await repo.resolveConflict(2, record.id, conflicted.openConflicts[0].id, 'kept_office');
  const accepted = await repo.acceptRecord(2, record.id);
  assert.equal(accepted.status, 'accepted');
  assert.equal((await send({ ...record, revision: randomUUID(), baseVersion: accepted.version })).status, 409);
  assert.equal((await repo.getRecord(record.id)).status, 'accepted');
});

test('invalid dates, coordinates and photo manifests are rejected before database writes', async () => {
  for (const changes of [{ occurredOn: '2026-02-30' }, { location: { lat: 100, lon: 1 } },
    { photoIds: ['bad-id'], photosExpected: 1 }, { photosExpected: 2 }, { details: [] }]) {
    assert.equal((await send(payload(changes))).status, 422);
  }
  assert.equal((await query('SELECT count(*)::int AS total FROM field_entry'))[0].total, 0);
});

test('rerunning the migration preserves mobile records and existing non-mobile entries', async () => {
  const record = payload();
  await send(record);
  await query("INSERT INTO field_entry(recorded_by, entry_type, entry_date, location_description, review_status) VALUES (4, 'program_report', '2026-12-01', 'Existing report', 'accepted')");
  const sql = fs.readFileSync(path.join(__dirname, '../sql/migrations/008_field_work_storage.sql'), 'utf8');
  await query(sql);
  await query(sql);
  assert.equal((await query('SELECT count(*)::int AS total FROM field_entry'))[0].total, 2);
  const received = (await (await request('/work/api/records')).json()).records;
  assert.equal(received.length, 1, 'legacy program reports stay outside the phone sync API');
  assert.equal(received[0].id, record.id);
});
