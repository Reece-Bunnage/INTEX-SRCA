const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const app = require('../app');
const pages = require('../data/site-pages');
let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await closeDatabase();
});
beforeEach(() => resetDatabase());
const request = async (path, role = 'editor', fields) => fetch(base + path, {
  redirect: 'manual', method: fields ? 'POST' : 'GET',
  headers: { ...(role ? { cookie: await sessionCookie(role) } : {}), ...(fields ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
  ...(fields ? { body: new URLSearchParams(Object.entries(fields).map(([name, value]) => [name, Array.isArray(value) ? JSON.stringify(value) : value])) } : {}),
});
const draft = async (key, extra = {}) => {
  const current = await pages.latest(key);
  return { ...current.content, baseVersion: current.version, ...extra };
};
// The editor form as the browser would submit it: inputs, textareas and selected options.
const decodeHtml = (text) => text.replace(/&quot;/g, '"').replace(/&#34;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function formFields(html, action = '/office/website/about') {
  const form = html.match(new RegExp(`<form method="post" action="${action}"[\\s\\S]*?</form>`))[0];
  const fields = {};
  for (const match of form.matchAll(/<input\b[^>]*name="([^"]+)"[^>]*value="([^"]*)"[^>]*>/g)) fields[decodeHtml(match[1])] = decodeHtml(match[2]);
  for (const match of form.matchAll(/<textarea\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) fields[decodeHtml(match[1])] = decodeHtml(match[2]);
  for (const match of form.matchAll(/<select\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const option = [...match[2].matchAll(/<option value="([^"]*)"([^>]*)>/g)].find((item) => item[2].includes('selected'));
    fields[decodeHtml(match[1])] = option ? decodeHtml(option[1]) : '';
  }
  return fields;
}

test('website editor and previews enforce role permissions', async () => {
  for (const path of ['/office/website', '/office/website/home', '/office/website/about/preview']) {
    assert.equal((await request(path, null)).status, 303);
    assert.equal((await request(path, 'field_worker')).status, 403);
    const viewer = await request(path, 'viewer');
    assert.equal(viewer.status, 200);
    assert.equal(viewer.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await request('/office/website/home', 'viewer', await draft('home'))).status, 403);
  assert.equal((await request('/office/website/home/restore/1', 'viewer', { baseVersion: 1 })).status, 403);
  for (const { key } of (await pages.list())) {
    const result = await request(`/office/website/${key}`);
    assert.equal(result.status, 200);
    assert.match(await result.text(), /Save draft/);
  }
  assert.equal((await request('/office/website/unknown')).status, 404);
  assert.equal((await request('/office/website/home/preview?version=999')).status, 404);
});

test('saved drafts render escaped content through public templates without changing public pages', async () => {
  for (const { key } of (await pages.list())) {
    const heading = '<script>alert("draft")</script>';
    const result = await request(`/office/website/${key}`, 'editor', await draft(key, { heading, pageTitle: 'Draft browser title', changeNote: 'Updated heading' }));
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

test('section buttons change the form only; Save draft saves them as one version', async () => {
  let res = await request('/office/website/about', 'editor', await draft('about', { heading: 'A new heading', 'section.about-4.copy2': 'Values edited with the move', sectionAction: 'up:about-4' }));
  assert.equal(res.status, 200);
  assert.equal((await pages.latest('about')).version, 1, 'moving a section saves nothing');
  let fields = formFields(await res.text());
  assert.equal(JSON.parse(fields.sections)[1].type, 'about-4');
  assert.equal(fields.heading, 'A new heading', 'other edits stay on screen');
  assert.equal(fields['section.about-4.copy2'], 'Values edited with the move');

  res = await request('/office/website/about', 'editor', { ...fields, sectionAction: 'add:text-photo' });
  assert.equal(res.status, 200);
  fields = formFields(await res.text());
  const added = JSON.parse(fields.sections).at(-1);
  assert.equal(added.type, 'text-photo');
  assert.equal((await pages.latest('about')).version, 1, 'adding a section saves nothing');
  Object.assign(fields, {
    [`section.${added.id}.heading`]: 'Added community section',
    [`section.${added.id}.body`]: '<script>unsafe()</script>\nSecond paragraph',
    [`section.${added.id}.photo`]: 'village-waterfront',
  });
  assert.equal((await request('/office/website/about', 'editor', fields)).status, 303);
  const current = await pages.latest('about');
  assert.equal(current.version, 2, 'one Save draft, one version');
  assert.equal(current.content.sections[1].type, 'about-4');
  assert.equal(current.content.heading, 'A new heading');
  let html = await (await request('/office/website/about/preview')).text();
  assert.ok(html.indexOf('Values edited with the move') < html.indexOf('Our founders'));
  assert.match(html, /Added community section/);
  assert.match(html, /&lt;script&gt;unsafe/);
  assert.match(html, /<p>Second paragraph<\/p>/);
  assert.match(html, /village-waterfront-640/);

  res = await request('/office/website/about', 'editor', { ...formFields(await (await request('/office/website/about')).text()), sectionAction: `remove:${added.id}` });
  assert.equal(res.status, 200);
  assert.equal((await request('/office/website/about', 'editor', formFields(await res.text()))).status, 303);
  assert.equal((await pages.latest('about')).version, 3);
  assert.doesNotMatch(await (await request('/office/website/about/preview')).text(), /Added community section/);
  assert.match(await (await request('/office/website/about/preview?version=2')).text(), /Added community section/);
  assert.doesNotMatch(await (await request('/about', null)).text(), /Values edited with the move|Added community section/);
});

test('section schema rejects invalid composition and unsafe references without writing revisions', async () => {
  for (const sections of [
    'bad json', {}, [{ id: 'x', type: '../../private', content: {} }],
    [...pages.baseline('about').sections, pages.baseline('about').sections[0]],
    [{ id: 'not-allowed', type: 'accountability-1', content: {} }],
    Array.from({length: 19}, () => pages.baseline('about').sections[0]),
  ]) {
    assert.equal((await request('/office/website/about', 'editor', await draft('about', {sections}))).status, 422);
    assert.equal((await pages.latest('about')).version, 1);
  }
  for (const extra of [
    { 'section.about-4.copy2': '' },
    { sectionAction: 'add:about-4' },
    { sectionAction: 'add:accountability-1' },
    { sectionAction: 'remove:missing' },
  ]) assert.equal((await request('/office/website/about', 'editor', await draft('about', extra))).status, 422);
  assert.equal((await request('/office/website/about', 'viewer', await draft('about', {sectionAction:'remove:about-1'}))).status, 403);
  const res = await request('/office/website/about', 'editor', await draft('about', {sectionAction:'add:text-photo'}));
  assert.equal(res.status, 200);
  const fields = formFields(await res.text());
  const added = JSON.parse(fields.sections).at(-1);
  assert.equal((await request('/office/website/about', 'editor', { ...fields, [`section.${added.id}.photo`]: '../private' })).status, 422);
  assert.equal((await pages.latest('about')).version, 1);
});

test('pillar drafts edit program copy while keeping calculated results and story previews', async () => {
  assert.equal((await request('/office/website/education', 'editor', await draft('education', {
    'section.education-goals.goals': 'New first goal\nNew second goal',
    'section.education-programs.program0name': 'Updated education program',
  }))).status, 303);
  const html = await (await request('/office/website/education/preview')).text();
  assert.match(html, /New first goal/);
  assert.match(html, /Updated education program/);
  assert.match(html, /Results/);
  assert.match(html, /Success stories/);
  assert.match(html, /977/);
  const publicHtml = await (await request('/our-work/education', null)).text();
  assert.doesNotMatch(publicHtml, /New first goal|Updated education program/);
});

test('the no-JavaScript editor form saves flat fields and section composition beyond 20 KB', async () => {
  const decode = (text) => text.replace(/&quot;/g, '"').replace(/&#34;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const html = await (await request('/office/website/about')).text();
  const form = html.match(/<form method="post" action="\/office\/website\/about"[\s\S]*?<\/form>/)[0];
  const fields = {};
  for (const match of form.matchAll(/<input\b[^>]*name="([^"]+)"[^>]*value="([^"]*)"[^>]*>/g)) fields[decode(match[1])] = decode(match[2]);
  for (const match of form.matchAll(/<textarea\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) fields[decode(match[1])] = decode(match[2]);
  for (const match of form.matchAll(/<select\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const option = [...match[2].matchAll(/<option value="([^"]*)"([^>]*)>/g)].find((item) => item[2].includes('selected'));
    fields[decode(match[1])] = option ? decode(option[1]) : '';
  }
  const metadata = JSON.parse(fields.sections);
  assert.equal(metadata.length, 5);
  assert.equal(metadata[0].content, undefined, 'only section identity is transported in the hidden list');
  fields['section.about-2.biography'] = 'Biography paragraph. '.repeat(250);
  for (const field of ['section.about-1.copy2', 'section.about-1.copy5', 'section.about-4.copy4', 'section.about-4.copy6', 'section.about-3.copy4', 'section.about-3.copy6']) fields[field] = 'Long draft paragraph. '.repeat(130);
  fields.sectionAction = 'down:about-1';
  assert.ok(new URLSearchParams(fields).toString().length > 20 * 1024);
  const moved = await request('/office/website/about', 'editor', fields);
  assert.equal(moved.status, 200);
  const shown = formFields(await moved.text());
  assert.equal(JSON.parse(shown.sections)[1].type, 'about-1');
  assert.ok(new URLSearchParams(shown).toString().length > 20 * 1024, 'long edits survive the move');
  assert.equal((await request('/office/website/about', 'editor', shown)).status, 303);
  assert.equal((await pages.latest('about')).content.sections[1].type, 'about-1');
  assert.match(await (await request('/office/website/about/preview')).text(), /Biography paragraph/);
  assert.equal((await request('/office/website/about/restore/1', 'editor', {baseVersion: 2})).status, 303);
  assert.equal((await pages.latest('about')).content.sections[0].type, 'about-1');
  assert.doesNotMatch(await (await request('/office/website/about/preview')).text(), /Biography paragraph/);
});

test('validation and stale writes preserve revision history; restore appends a draft', async () => {
  for (const changes of [{ heading: '' }, { intro: 'x'.repeat(801) }, { heroPhoto: '../private' }, { changeNote: 'x'.repeat(201) }]) {
    assert.equal((await request('/office/website/home', 'editor', await draft('home', changes))).status, 422);
    assert.equal((await pages.latest('home')).version, 1);
  }
  const first = await draft('home', { heading: 'First revision', heroPhoto: '' });
  assert.equal((await request('/office/website/home', 'editor', first)).status, 303);
  assert.equal((await request('/office/website/home', 'editor', { ...first, heading: 'Stale revision' })).status, 409);
  assert.equal((await pages.latest('home')).content.heading, 'First revision');
  assert.equal((await request('/office/website/home/restore/1', 'editor', { baseVersion: 1 })).status, 409);
  assert.equal((await request('/office/website/home/restore/1', 'editor', { baseVersion: 2 })).status, 303);
  assert.equal((await pages.latest('home')).version, 3);
  assert.equal((await pages.latest('home')).content.heading, pages.baseline('home').heading);
  assert.equal((await pages.revision('home', 2)).content.heading, 'First revision');
  assert.match(await (await request('/office/website/home/preview?version=2')).text(), /First revision/);
  const stored = await query("SELECT version, author_staff_id FROM site_page_revision WHERE page_key = 'home' ORDER BY version");
  assert.deepEqual(stored.map((row) => row.version), [1, 2, 3], 'every version is kept in the database');
  assert.equal(stored[0].author_staff_id, null, 'version 1 is the current website');
  assert.equal(stored[1].author_staff_id, 2, 'later versions record who saved them');
});
