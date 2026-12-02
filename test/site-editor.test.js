const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const pages = require('../data/site-pages');
const demo = require('../data/office-demo');
let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => demo.resetDemo());
const request = (path, role = 'editor', fields) => fetch(base + path, {
  redirect: 'manual', method: fields ? 'POST' : 'GET',
  headers: { ...(role ? { cookie: `srca_demo_staff=${demo.demoStaffForRole(role).id}` } : {}), ...(fields ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
  ...(fields ? { body: new URLSearchParams(fields) } : {}),
});
const draft = (key, extra = {}) => ({ ...pages.baseline(key), baseVersion: pages.latest(key).version, ...extra });

test('website editor and previews enforce role permissions', async () => {
  for (const path of ['/office/website', '/office/website/home', '/office/website/about/preview']) {
    assert.equal((await request(path, null)).status, 303);
    assert.equal((await request(path, 'field_worker')).status, 403);
    const viewer = await request(path, 'viewer');
    assert.equal(viewer.status, 200);
    assert.equal(viewer.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await request('/office/website/home', 'viewer', draft('home'))).status, 403);
  assert.equal((await request('/office/website/home/restore/1', 'viewer', { baseVersion: 1 })).status, 403);
  for (const key of ['home', 'about']) {
    const result = await request(`/office/website/${key}`);
    assert.equal(result.status, 200);
    assert.match(await result.text(), /Save draft/);
  }
  assert.equal((await request('/office/website/unknown')).status, 404);
  assert.equal((await request('/office/website/home/preview?version=999')).status, 404);
});

test('saved drafts render escaped content through public templates without changing public pages', async () => {
  for (const key of ['home', 'about']) {
    const heading = '<script>alert("draft")</script>';
    const result = await request(`/office/website/${key}`, 'editor', draft(key, { heading, pageTitle: 'Draft browser title', changeNote: 'Updated heading' }));
    assert.equal(result.status, 303);
    const preview = await request(`/office/website/${key}/preview`);
    assert.equal(preview.status, 200);
    assert.equal(preview.headers.get('x-robots-tag'), 'noindex, nofollow');
    const html = await preview.text();
    assert.match(html, /&lt;script&gt;alert/);
    assert.doesNotMatch(html, /<script>alert/);
    assert.match(html, /Draft browser title/);
    assert.match(html, /Draft preview/);
    assert.match(html, /name="robots" content="noindex, nofollow"/);
    assert.doesNotMatch(html, /href="#preview-story"/);
    const publicHtml = await (await request(pages.definition(key).path, null)).text();
    assert.doesNotMatch(publicHtml, /Draft browser title|&lt;script&gt;alert/);
    assert.match(await (await request(`/office/website/${key}?saved=1`)).text(), /Draft saved/);
  }
});

test('validation and stale writes preserve revision history; restore appends a draft', async () => {
  for (const changes of [{ heading: '' }, { intro: 'x'.repeat(801) }, { heroPhoto: '../private' }, { changeNote: 'x'.repeat(201) }]) {
    assert.equal((await request('/office/website/home', 'editor', draft('home', changes))).status, 422);
    assert.equal(pages.latest('home').version, 1);
  }
  const first = draft('home', { heading: 'First revision', heroPhoto: '' });
  assert.equal((await request('/office/website/home', 'editor', first)).status, 303);
  assert.equal((await request('/office/website/home', 'editor', { ...first, heading: 'Stale revision' })).status, 409);
  assert.equal(pages.latest('home').content.heading, 'First revision');
  assert.equal((await request('/office/website/home/restore/1', 'editor', { baseVersion: 1 })).status, 409);
  assert.equal((await request('/office/website/home/restore/1', 'editor', { baseVersion: 2 })).status, 303);
  assert.equal(pages.latest('home').version, 3);
  assert.equal(pages.latest('home').content.heading, pages.baseline('home').heading);
  assert.equal(pages.revision('home', 2).content.heading, 'First revision');
  assert.match(await (await request('/office/website/home/preview?version=2')).text(), /First revision/);
  demo.resetDemo();
  assert.equal(pages.latest('home').version, 1);
});
