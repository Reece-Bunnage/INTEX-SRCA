// Website editor: after adding or moving a section, the page opens at that
// section, with a note saying what happened (it used to jump to the top of
// the list, leaving a new section closed and off screen).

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

test('adding a section opens the editor at the new section, open, with a note', async () => {
  const cookie = await sessionCookie('editor');
  const res = await pressSectionButton('add:text-photo', cookie);
  assert.equal(res.status, 303);
  const location = res.headers.get('location');
  const added = (await pages.latest('about')).content.sections.at(-1);
  assert.equal(added.type, 'text-photo');
  assert.equal(location, `/office/website/about?saved=1&section=${added.id}&sectionDone=add#section-${added.id}`);

  const page = await (await fetch(baseUrl + location, { headers: { cookie } })).text();
  assert.match(page, new RegExp(`<details class="cms-editor-section" id="section-${added.id}" open>`));
  assert.match(page, /Section added as number 7\. Fill it in, then choose Save draft\./);
});

test('moving a section follows it; removing one returns to the list', async () => {
  const cookie = await sessionCookie('editor');
  let res = await pressSectionButton('down:about-1', cookie);
  assert.equal(res.headers.get('location'), '/office/website/about?saved=1&section=about-1&sectionDone=down#section-about-1');
  const page = await (await fetch(baseUrl + res.headers.get('location'), { headers: { cookie } })).text();
  assert.match(page, /<details class="cms-editor-section" id="section-about-1" open>[\s\S]*?Section moved to number 2\. The draft is saved\./);

  res = await pressSectionButton('remove:about-6', cookie);
  assert.equal(res.headers.get('location'), '/office/website/about?saved=1#f-sections');

  const plain = await (await fetch(`${baseUrl}/office/website/about?saved=1&section=<script>&sectionDone=hack`, { headers: { cookie } })).text();
  assert.doesNotMatch(plain, /Section added|Section moved|<script>/, 'unknown values in the address are ignored');
});
