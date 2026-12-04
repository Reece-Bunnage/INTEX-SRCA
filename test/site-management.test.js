const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const app = require('../app');
const pages = require('../data/site-pages');
const impact = require('../data/impact');
let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); await closeDatabase(); });
beforeEach(() => resetDatabase());
const request = async (path, role = 'editor', fields) => fetch(base + path, {
  redirect: 'manual', method: fields ? 'POST' : 'GET',
  headers: { ...(role ? { cookie: await sessionCookie(role) } : {}), ...(fields ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
  ...(fields ? { body: new URLSearchParams(Object.entries(fields).map(([k, v]) => [k, Array.isArray(v) ? JSON.stringify(v) : v])) } : {}),
});
const tokens = async (key) => ({ baseVersion: (await pages.latest(key)).version, publicationGeneration: (await pages.publication(key)).generation });
const save = async (key, changes = {}) => {
  const current = await pages.latest(key);
  return pages.save(key, { ...(current?.content || pages.baseline(key)), baseVersion: current?.version || 0, ...changes }, 2);
};
const publish = async (key, enabled = true) => pages.setPublication(key, await tokens(key), 2, enabled);

test('all public pages publish saved revisions, retain history and withdraw to original content', async () => {
  for (const { key, path } of await pages.list()) {
    assert.equal((await save(key, { heading: `Published ${key} headline` })).status, 200);
    assert.doesNotMatch(await (await request(path, null)).text(), new RegExp(`Published ${key} headline`));
    assert.equal((await request(`/office/website/${key}/publish`, 'editor', await tokens(key))).status, 303);
    assert.match(await (await request(path, null)).text(), new RegExp(`Published ${key} headline`));
    assert.equal((await save(key, { heading: `Unpublished ${key} edit` })).status, 200);
    assert.match(await (await request(path, null)).text(), new RegExp(`Published ${key} headline`));
    assert.equal((await request(`/office/website/${key}/unpublish`, 'admin', await tokens(key))).status, 303);
    assert.doesNotMatch(await (await request(path, null)).text(), /Published .* headline|Unpublished .* edit/);
    assert.equal((await pages.history(key)).length, 3);
    assert.deepEqual((await pages.publication(key)).events.map((e) => e.action), ['unpublished', 'published']);
  }
});

test('publication checks permissions, latest saved revision and publication generation', async () => {
  await save('home', { heading: 'Approved home heading' });
  const stale = await tokens('home');
  for (const role of ['viewer', 'field_worker']) {
    assert.equal((await request('/office/website/home/publish', role, stale)).status, 403);
    assert.equal((await request('/office/website/home/unpublish', role, stale)).status, 403);
  }
  assert.equal((await publish('home')).status, 200);
  assert.equal((await pages.setPublication('home', stale, 2, false)).status, 409);
  const oldDraft = await tokens('home');
  await save('home', { heading: 'Newer unsaved approval' });
  assert.equal((await pages.setPublication('home', oldDraft, 2, true)).status, 409);
  assert.match(await (await request('/', null)).text(), /Approved home heading/);
  assert.equal((await request('/office/website/home/restore/1', 'editor', { baseVersion: 3 })).status, 303);
  assert.equal((await pages.latest('home')).version, 4);
  assert.match(await (await request('/', null)).text(), /Approved home heading/, 'restoring only creates a draft');
  assert.equal((await pages.setPublication('home', {}, 2, true)).status, 409);
});

test('business profiles remain private until published and can be withdrawn without losing versions', async () => {
  const key = 'business:community-bakery';
  const fields = { ...pages.baseline(key), name: 'Community bakery', location: 'Honiara', whatItDoes: 'Bread for local families.',
    slug: 'community-bakery', started: '2026-11-01', employees: 5, costsCoveredPct: 25.5,
    reportedOn: '2026-12-01', source: 'December payroll', photo: 'village-waterfront' };
  assert.equal((await request('/office/website/businesses', 'viewer', fields)).status, 403);
  assert.equal((await request('/office/website/businesses', 'editor', fields)).status, 303);
  assert.doesNotMatch(await (await request('/our-work', null)).text(), /Community bakery/);
  const preview = await request('/office/website/businesses/community-bakery/preview');
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.match(await preview.text(), /Community bakery/);
  assert.equal((await request('/office/website/businesses/community-bakery/publish', 'editor', await tokens(key))).status, 303);
  const html = await (await request('/our-work', null)).text();
  assert.match(html, /Community bakery/);
  assert.match(html, /December payroll/);
  const snapshot = await pages.publicSnapshot();
  const business = impact.getBusinesses(snapshot).find((b) => b.slug === 'community-bakery');
  assert.equal(business.employees, 5);
  assert.equal(snapshot.report.employees, 110, 'business staffing does not change organization totals');
  assert.equal((await request('/office/website/businesses', 'editor', fields)).status, 422, 'duplicate creation cannot overwrite');
  assert.equal((await publish(key, false)).status, 200);
  assert.doesNotMatch(await (await request('/our-work', null)).text(), /Community bakery/);
  assert.equal((await pages.history(key)).length, 1);
  assert.equal((await request('/office/website/businesses/community-bakery')).status, 200);
});

test('the newest published results report is the public baseline that field entries add to', async () => {
  const key = 'results:2026-12';
  const fields = { ...pages.baseline(key), children: 1000, washStations: 110, peopleServed: 500, employees: 120, source: 'December approved totals' };
  assert.equal((await request('/office/website/results', 'editor', fields)).status, 303);
  assert.equal((await pages.publicSnapshot()).report.children, 977);
  assert.match(await (await request('/office/website/results/2026-12/preview')).text(), /December approved totals/);
  assert.equal((await request('/office/website/results/2026-12/publish', 'admin', await tokens(key))).status, 303);
  assert.equal((await pages.publicSnapshot()).report.children, 1000);
  for (const path of ['/', '/our-work/education']) {
    const html = await (await request(path, null)).text();
    assert.match(html, /1,?000/, 'the published December total is public');
    assert.match(html, /December approved totals/);
    assert.doesNotMatch(html, /977/);
  }
  await save('results:2026-10', { children: 20, source: 'October totals' });
  assert.equal((await publish('results:2026-10')).status, 200);
  assert.equal((await pages.publicSnapshot()).report.children, 1000);
  await save(key, { children: 2000, source: 'Unapproved newer figures' });
  assert.equal((await pages.publicSnapshot()).report.children, 1000);
  assert.equal((await publish('results:2026-11', false)).status, 200);
  assert.equal((await publish('results:2026-10', false)).status, 200);
  assert.equal((await publish(key, false)).status, 409, 'a complete published report must remain');
  assert.equal((await pages.publicSnapshot()).report.children, 1000);
});

test('management forms and validation reject unsafe identities, invalid totals and unsupported business progress', async () => {
  for (const path of ['/office/website/businesses', '/office/website/results', '/office/website/businesses/new', '/office/website/results/new']) {
    assert.equal((await request(path)).status, 200);
    assert.equal((await request(path, 'field_worker')).status, 403);
  }
  const key = 'business:test-bakery';
  const valid = { ...pages.baseline(key), name: 'Test bakery', location: 'Honiara', whatItDoes: 'Bread' };
  for (const changes of [{ latitude: 91 }, { longitude: -181 }, { employees: -1 }, { employees: 2 }, { costsCoveredPct: 101 },
    { reportedOn: '2026-11-01' }, { started: '2026-02-30' }, { photo: '../private' }]) {
    assert.equal((await pages.save(key, { ...valid, ...changes, baseVersion: 0 }, 2)).status, 422);
  }
  assert.equal((await request('/office/website/businesses', 'editor', { ...valid, slug: 'school-fees' })).status, 422);
  assert.equal((await request('/office/website/businesses/missing')).status, 404);
  for (const changes of [{ children: -1 }, { employees: 1.5 }, { peopleServed: 'NaN' }, { period: '2026-10' }, { source: '' }]) {
    assert.equal((await save('results:2026-12', changes)).status, 422);
  }
  assert.equal((await save('results:2099-01', { source: 'Future report' })).status, 422);
  assert.equal((await query('SELECT * FROM site_page_publication_event')).length, 0);
});

test('concurrent saves and publications preserve revisions and reject stale actions', async () => {
  const values = { ...pages.baseline('home'), baseVersion: 1 };
  await pages.latest('home');
  const saves = await Promise.all(['First editor', 'Second editor'].map((heading) => pages.save('home', { ...values, heading }, 2)));
  assert.deepEqual(saves.map((r) => r.status).sort(), [200, 409]);
  const approval = await tokens('home');
  const publications = await Promise.all([pages.setPublication('home', approval, 1, true), pages.setPublication('home', approval, 2, true)]);
  assert.deepEqual(publications.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await pages.publication('home')).events.length, 1);
  assert.equal((await pages.history('home')).length, 2);
});

test('publishing rechecks photo approval and the migration preserves published content when rerun', async () => {
  const { photos } = require('../data/photos');
  await save('home', { heading: 'Approved draft', heroPhoto: 'village-waterfront' });
  const status = photos['village-waterfront'].consent.status;
  try {
    photos['village-waterfront'].consent.status = 'withdrawn';
    assert.equal((await publish('home')).status, 422);
  } finally { photos['village-waterfront'].consent.status = status; }
  assert.equal((await publish('home')).status, 200);
  const sql = require('node:fs').readFileSync(require.resolve('../sql/migrations/013_site_management.sql'), 'utf8');
  await query(sql);
  assert.equal((await pages.publication('home')).version, 2);
  assert.equal((await pages.publication('home')).events.length, 1);
  assert.match(await (await request('/', null)).text(), /Approved draft/);
});
