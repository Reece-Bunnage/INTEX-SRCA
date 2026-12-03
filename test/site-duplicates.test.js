// Website editor: adding a results month or business identifier that already
// exists says so clearly, instead of reporting a save conflict.

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const app = require('../app');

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
beforeEach(() => resetDatabase());

const post = (path, fields, cookie) => fetch(baseUrl + path, {
  method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
});
const report = (period, cookie) => post('/office/website/results', {
  baseVersion: '0', period, children: '10', washStations: '2', peopleServed: '8', employees: '3', source: 'Monthly program report',
}, cookie);
const business = (slug, cookie) => post('/office/website/businesses', {
  baseVersion: '0', slug, name: 'Community Bakery', location: 'Honiara', whatItDoes: 'Bakes bread for the market.',
  startNote: 'Open', started: '2026-01-15', latitude: '-9.43', longitude: '159.99', employees: '4', costsCoveredPct: '40',
  reportedOn: '2026-11-30', source: 'Monthly business report', photo: '',
}, cookie);
const versions = async (key) => (await query('SELECT count(*)::int AS n FROM site_page_revision WHERE page_key = ?', [key]))[0].n;

test('a results report for the built-in month (November 2026) is a duplicate, not a conflict', async () => {
  const res = await report('2026-11', await sessionCookie('editor'));
  assert.equal(res.status, 422);
  const html = await res.text();
  assert.match(html, /A results report for November 2026 already exists\. Open it from Results reports to edit it, or choose a different month\./);
  assert.doesNotMatch(html, /Another draft was saved/);
  const [row] = await query("SELECT content FROM site_page_revision WHERE page_key = 'results:2026-11' ORDER BY version DESC LIMIT 1");
  assert.equal(row.content.children, 977, 'the existing report is untouched');
});

test('adding the same month or business identifier twice is refused with a clear message', async () => {
  const editor = await sessionCookie('editor');
  assert.equal((await report('2026-10', editor)).status, 303);
  let res = await report('2026-10', editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /A results report for October 2026 already exists/);
  assert.equal(await versions('results:2026-10'), 1);

  assert.equal((await business('community-bakery', editor)).status, 303);
  res = await business('community-bakery', editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /A business profile with the identifier “community-bakery” already exists\. Open it from Business profiles to edit it, or choose a different identifier\./);
  assert.equal(await versions('business:community-bakery'), 1);
});

test('a real save conflict on an existing report is still reported as one', async () => {
  const editor = await sessionCookie('editor');
  await report('2026-10', editor);
  const res = await post('/office/website/results/2026-10', {
    baseVersion: '0', children: '11', washStations: '2', peopleServed: '8', employees: '3', source: 'Monthly program report',
  }, editor);
  assert.equal(res.status, 409);
  assert.match(await res.text(), /Another draft was saved since you opened this page/);
});
