const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { resetDatabase, closeDatabase, query } = require('./helpers/db');
const app = require('../app');
const records = require('../data/work-records');
const pages = require('../data/site-pages');
const impact = require('../data/impact');
let server, origin;
before(async () => {
  await resetDatabase();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise((resolve) => server.close(resolve)); await closeDatabase(); });

test('approving an entry adds to the public totals; returning it takes it away again', async () => {
  const id = randomUUID();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Guadalcanal' }).format(new Date());
  await query(`INSERT INTO field_entry (client_uuid, client_revision, recorded_by, entry_type, entry_date, details,
    location_description, review_status, version, photos_expected, expected_photo_ids, sent_at, updated_at)
    VALUES (?, ?, 4, 'school_payment', ?, ?::jsonb, 'Private location', 'submitted', 1, 0, '[]'::jsonb, now(), now())`,
  [id, randomUUID(), today, JSON.stringify({ student: 'Private student', school: 'Private school', amount: 50, currency: 'SBD' })]);
  const headline = async () => impact.getHeadlineResults(await pages.publicSnapshot());
  assert.equal((await headline()).stats[0].value, 977, 'SR&C’s November 2026 total');
  assert.ok(await records.acceptRecord(2, id));
  assert.equal((await headline()).stats[0].value, 978);
  assert.notEqual((await headline()).stats[0].asOf, '30 November 2026', 'dated by the new entry');
  for (const path of ['/', '/our-work', '/our-work/education']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /plus field entries approved by SR&amp;C staff since 30 November 2026/);
    assert.doesNotMatch(html, /Private student|Private school|Private location/);
  }
  await records.requestChange(2, id, 'Please check the receipt');
  assert.equal((await headline()).stats[0].value, 977);
  assert.equal((await headline()).stats[0].asOf, '30 November 2026');
});
