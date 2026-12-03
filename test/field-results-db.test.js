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

test('office approval updates public pages; returning an entry removes it without publishing a manual report', async () => {
  const id = randomUUID();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Guadalcanal' }).format(new Date());
  await query(`INSERT INTO field_entry (client_uuid, client_revision, recorded_by, entry_type, entry_date, details,
    location_description, review_status, version, photos_expected, expected_photo_ids, sent_at, updated_at)
    VALUES (?, ?, 4, 'school_payment', ?, ?::jsonb, 'Private location', 'submitted', 1, 0, '[]'::jsonb, now(), now())`,
  [id, randomUUID(), today, JSON.stringify({ student: 'Private student', school: 'Private school', amount: 50, currency: 'SBD' })]);
  const headline = async () => impact.getHeadlineResults(await pages.publicSnapshot());
  assert.equal((await headline()).stats[0].value, 0);
  assert.ok(await records.acceptRecord(2, id));
  assert.equal((await headline()).stats[0].value, 1);
  assert.ok((await headline()).stats[0].asOf);
  for (const path of ['/', '/our-work', '/our-work/education']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /From field entries approved by SR&amp;C staff/);
    assert.doesNotMatch(html, /Private student|Private school|Private location/);
  }
  await records.requestChange(2, id, 'Please check the receipt');
  assert.equal((await headline()).stats[0].value, 0);
  assert.equal((await headline()).stats[0].asOf, null);
});
