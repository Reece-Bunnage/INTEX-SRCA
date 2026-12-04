// Website editor sections: closed until clicked; adding, moving or removing a
// section changes the form on screen only (no version is saved), opens and
// focuses the section concerned, and says Save draft is still needed.

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { resetDatabase, closeDatabase, sessionCookie } = require('./helpers/db');
const app = require('../app');
const pages = require('../data/site-pages');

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

/** The About editor form as the browser sends it, with a section button pressed. */
async function pressSectionButton(action, cookie) {
  await pages.history('about');
  const latest = await pages.latest('about');
  const body = new URLSearchParams({ baseVersion: String(latest.version), sectionAction: action,
    sections: JSON.stringify(latest.content.sections.map(({ id, type }) => ({ id, type }))) });
  for (const [name, value] of Object.entries(latest.content)) if (name !== 'sections') body.set(name, value ?? '');
  for (const section of latest.content.sections) {
    for (const [name, value] of Object.entries(section.content || {})) body.set(`section.${section.id}.${name}`, value ?? '');
  }
  return fetch(`${baseUrl}/office/website/about`, { method: 'POST', redirect: 'manual', body,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie } });
}

test('no section is open when the editor first loads', async () => {
  const page = await (await fetch(`${baseUrl}/office/website/about`, { headers: { cookie: await sessionCookie('editor') } })).text();
  assert.equal((page.match(/<details class="cms-editor-section"/g) || []).length, 4);
  assert.doesNotMatch(page, /<details class="cms-editor-section"[^>]*\bopen\b/);
  assert.doesNotMatch(page, /unsaved changes to the page sections/);
});

test('adding a section saves nothing, and opens and focuses the new section', async () => {
  const res = await pressSectionButton('add:text-photo', await sessionCookie('editor'));
  assert.equal(res.status, 200);
  assert.equal((await pages.latest('about')).version, 1, 'no new version');
  const page = await res.text();
  const [, id] = page.match(/<details class="cms-editor-section" id="section-([0-9a-f-]{36})" open>/) || [];
  assert.ok(id, 'the new section is open');
  assert.match(page, new RegExp(`id="section-${id}" open>\\s*<summary autofocus>7\\. Text and photo`));
  assert.match(page, /Section added as number 7\. It isn’t saved yet: fill it in, then choose Save draft\./);
  assert.match(page, /You have unsaved changes to the page sections\. Choose Save draft to keep them\./);
  assert.equal((page.match(/<details class="cms-editor-section"[^>]*\bopen\b/g) || []).length, 1, 'only that section is open');
});

test('moving follows the section; removing says so; neither saves', async () => {
  const cookie = await sessionCookie('editor');
  let page = await (await pressSectionButton('down:about-1', cookie)).text();
  assert.match(page, /<details class="cms-editor-section" id="section-about-1" open>\s*<summary autofocus>2\./);
  assert.match(page, /Section moved to number 2\. Choose Save draft to keep this order\./);

  page = await (await pressSectionButton('remove:about-3', cookie)).text();
  assert.match(page, /Section removed\. Choose Save draft to keep this change\./);
  assert.doesNotMatch(page, /id="section-about-3"/);
  assert.equal((await pages.latest('about')).version, 1, 'still nothing saved');
});
