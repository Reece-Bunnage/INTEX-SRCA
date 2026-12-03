// Donor updates: figures calculated from accepted field entries only, each
// linked to its sources; drafts staff can reword without breaking the links.

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const app = require('../app');
const updates = require('../data/donor-updates');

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

const get = (path, cookie) => fetch(baseUrl + path, { redirect: 'manual', headers: cookie ? { cookie } : {} });
const post = (path, fields, cookie) => fetch(baseUrl + path, {
  method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) },
});

/** A field entry as the phone would send it, with a review status. */
async function entry(kind, date, details, status = 'accepted') {
  const id = randomUUID();
  await query(`INSERT INTO field_entry (client_uuid, client_revision, recorded_by, entry_type, entry_date, details, location_description,
    review_status, version, photos_expected, expected_photo_ids, sent_at, updated_at)
    VALUES (?, ?, 4, ?, ?, ?::jsonb, 'Honiara', ?, 1, 0, '[]'::jsonb, now(), now())`, [id, randomUUID(), kind, date, JSON.stringify(details), status]);
  return id;
}

async function seedMarch() {
  const ids = {};
  await entry('school_payment', '2025-03-03', { student: 'Ana P.', school: 'Honiara High', amount: 500, currency: 'SBD' });
  await entry('school_payment', '2025-03-04', { student: 'Ben K.', school: 'honiara high ', amount: 300, currency: 'SBD' });
  await entry('school_payment', '2025-03-18', { student: 'ana p.', school: 'Honiara High', amount: 200, currency: 'SBD' });
  await entry('school_payment', '2025-03-19', { student: 'Cara L.', school: 'Other School', amount: 999, currency: 'SBD' }, 'submitted');
  await entry('school_payment', '2025-04-02', { student: 'Dan M.', school: 'Other School', amount: 999, currency: 'SBD' });
  await entry('water_station', '2025-03-02', { household: 'Tome family', stage: 'Started work', peopleServed: 4 });
  ids.tomeFinished = await entry('water_station', '2025-03-20', { household: 'Tome Family', stage: 'Finished and working', peopleServed: 6 });
  ids.rua = await entry('water_station', '2025-03-11', { household: 'Rua family', stage: 'Tank installed', peopleServed: 3 });
  await entry('home_visit', '2025-03-06', { household: 'Tome family', needs: ['Home repair', 'School fees'], notes: 'Private note about the family' });
  await entry('home_visit', '2025-03-07', { household: 'Kiko family', needs: ['Home repair'] });
  await entry('business_update', '2025-03-05', { business: 'Bakery', employees: '3', sales: 1500, salesCurrency: 'SBD' });
  await entry('business_update', '2025-03-25', { business: 'Bakery', employees: '5', sales: 2000, salesCurrency: 'SBD' });
  return ids;
}

const NAMES = /Ana P\.|Ben K\.|Tome|Rua family|Kiko|Private note|Honiara High/;

test('figures come only from accepted entries in the period, each household or business counted once', async () => {
  await seedMarch();
  const figures = Object.fromEntries((await updates.buildFigures('2025-03-01', '2025-03-31')).map((f) => [f.key, f]));
  const values = Object.fromEntries(Object.entries(figures).map(([key, f]) => [key, f.display]));
  assert.deepEqual(values, {
    'students-supported': '2', schools: '1', 'school-payments': '3', 'school-paid-sbd': 'SBD 1,000',
    'water-households': '2', 'water-finished': '1', 'people-served': '9',
    'home-visits': '2', 'families-visited': '2', 'need-school-fees': '1', 'need-home-repair': '2',
    'businesses-reporting': '1', 'business-employees': '5', 'business-sales-sbd': 'SBD 3,500',
  });
  assert.equal(figures['people-served'].entryIds.length, 2, 'the latest report per household');
  assert.equal(figures['water-finished'].entryIds.length, 1);
  assert.equal(figures['school-payments'].entryIds.length, 3, 'not the unaccepted or April ones');
  assert.equal(figures['business-employees'].entryIds.length, 1, 'latest headcount only');
});

test('staff create a draft: every number links to its sources, and no names reach the text', async () => {
  await seedMarch();
  const editor = await sessionCookie('editor');
  let res = await post('/office/updates', { start: '2025-03-01', end: '2025-03-31', title: '' }, editor);
  assert.equal(res.status, 303);
  const location = res.headers.get('location');
  const id = Number(location.match(/^\/office\/updates\/(\d+)\?done=update-created$/)[1]);

  const page = await (await get(`/office/updates/${id}`, editor)).text();
  assert.match(page, /SR&amp;C update: March 2025/);
  assert.match(page, new RegExp(`<a class="update-figure" href="/office/updates/${id}/figures/people-served"[^>]*>9</a>`));
  assert.match(page, /We paid school costs for <a[^>]*>2<\/a> students at <a[^>]*>1<\/a> school, <a[^>]*>SBD 1,000<\/a> in all\./);
  assert.match(page, /Figures from field reports approved by SR&amp;C staff for March 2025, as of/);
  assert.doesNotMatch(page, /These numbers were typed into the text/, 'the first draft has no unlinked numbers');

  const [text] = page.match(/<textarea class="form-control update-export"[\s\S]*?<\/textarea>/);
  assert.match(text, /serve 9 people/);
  assert.doesNotMatch(text, /\{\{|\/office\//, 'the copy has no tokens or office links');
  const body = (await query('SELECT body FROM donor_update WHERE update_id = ?', [id]))[0].body;
  assert.doesNotMatch(body + text, NAMES);

  const sources = await query('SELECT figure_key, count(*)::int AS n FROM donor_update_source WHERE update_id = ? GROUP BY figure_key', [id]);
  assert.equal(sources.find((row) => row.figure_key === 'people-served').n, 2);
  assert.ok((await query("SELECT 1 FROM audit_event WHERE record_type = 'donor_update' AND action = 'created'")).length);
});

test('a figure’s sources page lists its entries; names only for staff who may see them', async () => {
  const ids = await seedMarch();
  const id = await updates.createUpdate(1, { start: '2025-03-01', end: '2025-03-31' });
  const editor = await sessionCookie('editor');
  let page = await (await get(`/office/updates/${id}/figures/people-served`, editor)).text();
  assert.match(page, /People served by those water stations/);
  assert.ok(page.includes(`/office/checks/${ids.tomeFinished}`));
  assert.ok(page.includes(`/office/checks/${ids.rua}`));
  assert.match(page, /Tome Family/);

  const viewer = await sessionCookie('viewer');
  page = await (await get(`/office/updates/${id}/figures/people-served`, viewer)).text();
  assert.doesNotMatch(page, /Tome|Rua/);
  assert.match(page, /Water station work/);

  await query("UPDATE field_entry SET review_status = 'changes_requested' WHERE client_uuid = ?", [ids.rua]);
  page = await (await get(`/office/updates/${id}/figures/people-served`, editor)).text();
  assert.match(page, /No longer accepted/);
  assert.match(page, /create a new draft/);
  assert.equal((await get(`/office/updates/${id}/figures/nonsense`, editor)).status, 404);
});

test('staff reword the draft; unknown figures are refused and typed numbers are flagged', async () => {
  await seedMarch();
  const id = await updates.createUpdate(1, { start: '2025-03-01', end: '2025-03-31' });
  const editor = await sessionCookie('editor');

  let res = await post(`/office/updates/${id}`, { title: 'March news', body: 'We helped {{bogus}} families.' }, editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /These aren’t figures in this update: \{\{bogus\}\}/);

  res = await post(`/office/updates/${id}`, { title: 'March news', body: 'In {{period}} we helped 12 families.\n\n## Water\n\nStations now serve {{people-served}} people.' }, editor);
  assert.equal(res.status, 303);
  const page = await (await get(`/office/updates/${id}`, editor)).text();
  assert.match(page, /<h3>Water<\/h3>/);
  assert.match(page, /In March 2025 we helped 12 families\./);
  assert.match(page, /These numbers were typed into the text and aren’t linked to a field report: <strong>12<\/strong>/);

  assert.equal((await post(`/office/updates/${id}`, { title: 'x', body: 'y' }, await sessionCookie('viewer'))).status, 403);
  res = await post(`/office/updates/${id}/delete`, {}, editor);
  assert.equal(res.headers.get('location'), '/office/updates?done=update-deleted');
  assert.equal((await query('SELECT count(*)::int AS n FROM donor_update_source'))[0].n, 0);
});

test('stories published in the period are included and link to the public site', async () => {
  const [story] = await query('SELECT story_id::int AS id FROM story WHERE published_version IS NOT NULL ORDER BY story_id LIMIT 1');
  await query("UPDATE story SET published_at = '2025-03-15T10:00:00Z' WHERE story_id = ?", [story.id]);
  const id = await updates.createUpdate(1, { start: '2025-03-01', end: '2025-03-31' });
  const update = await updates.getUpdate(id);
  assert.equal(update.stories.length, 1);
  assert.match(update.body, new RegExp(`\\{\\{story:${story.id}\\}\\}`));
  const text = updates.toText(update, 'https://example.org');
  assert.match(text, new RegExp(`Read the full story: https://example.org/our-work/${update.stories[0].pillar}`));
  assert.match(updates.toHtml(update), new RegExp(`/office/stories/${story.id}`));
});

test('an empty period says so; periods are checked', async () => {
  const id = await updates.createUpdate(1, { start: '2024-01-01', end: '2024-01-31' });
  assert.match((await updates.getUpdate(id)).body, /There are no approved field reports or published stories for \{\{period\}\} yet/);
  const res = await post('/office/updates', { start: '2025-03-31', end: '2025-03-01' }, await sessionCookie('editor'));
  assert.equal(res.status, 422);
  assert.match(await res.text(), /The end date must be on or after the start date/);
  assert.equal(updates.checkPeriod('2025-02-30', '2025-03-01').error, 'Choose a start and end date.');
  assert.equal(updates.periodLabel('2026-11-01', '2026-11-30'), 'November 2026');
  assert.equal(updates.periodLabel('2026-12-02', '2026-12-03'), '2–3 December 2026');
  assert.equal(updates.periodLabel('2026-10-15', '2026-12-03'), '15 October to 3 December 2026');
});

// ------------------------------------------- Better wording (fake Gemini)

const gemini = require('../lib/gemini');

/** Turns Gemini on with a fake that returns this text (or throws). */
function fakeGemini(t, body, { error } = {}) {
  const real = gemini.gemini.generateJson;
  const calls = [];
  process.env.GEMINI_API_KEY = 'test-key';
  gemini.gemini.generateJson = async (request) => {
    calls.push(request);
    if (error) throw error;
    return { model: 'fake-gemini', data: { body } };
  };
  t.after(() => {
    gemini.gemini.generateJson = real;
    delete process.env.GEMINI_API_KEY;
  });
  return calls;
}

const GOOD = 'Thank you! In {{period}} your gifts reached {{families-visited}} families on home visits.\n\n## Clean water\n\nOur crews worked with {{water-households}} households, and these stations now serve {{people-served}} people.\n\nWith gratitude,\nThe SR&C team';

test('Gemini suggests wording from totals only; staff see it checked, then choose to use it', async (t) => {
  await seedMarch();
  const id = await updates.createUpdate(1, { start: '2025-03-01', end: '2025-03-31' });
  const before = (await updates.getUpdate(id)).body;
  const calls = fakeGemini(t, GOOD);
  const editor = await sessionCookie('editor');

  let page = await (await get(`/office/updates/${id}`, editor)).text();
  assert.match(page, /Suggest better wording/);
  let res = await post(`/office/updates/${id}/ai`, {}, editor);
  assert.equal(res.status, 200);
  page = await res.text();
  assert.match(page, /Google Gemini suggests this wording/);
  assert.match(page, new RegExp(`your gifts reached <a class="update-figure" href="/office/updates/${id}/figures/families-visited"[^>]*>2</a> families`));
  assert.match(page, /Use this wording/);
  assert.equal((await updates.getUpdate(id)).body, before, 'nothing is saved yet');

  assert.equal(calls.length, 1);
  assert.match(calls[0].system, /Never write a number yourself/);
  const sent = JSON.parse(calls[0].input);
  assert.ok(sent.facts.some((fact) => fact.marker === '{{people-served}}' && fact.value === '9'));
  assert.doesNotMatch(calls[0].input.replace(sent.first_draft_for_reference_only, ''), NAMES, 'no names go to Gemini');
  assert.doesNotMatch(calls[0].input, NAMES);

  res = await post(`/office/updates/${id}`, { source: 'ai', model: 'fake-gemini', title: 'SR&C update: March 2025', body: GOOD }, editor);
  assert.equal(res.headers.get('location'), `/office/updates/${id}?done=update-ai-used`);
  assert.equal((await updates.getUpdate(id)).body, GOOD);
  assert.ok((await query("SELECT 1 FROM audit_event WHERE record_type = 'donor_update' AND summary = 'Used wording suggested by Google Gemini (fake-gemini)'")).length);
});

test('Gemini wording with its own numbers, missing stories or unknown figures is rejected', async (t) => {
  await seedMarch();
  const [story] = await query('SELECT story_id::int AS id FROM story WHERE published_version IS NOT NULL ORDER BY story_id LIMIT 1');
  await query("UPDATE story SET published_at = '2025-03-15T10:00:00Z' WHERE story_id = ?", [story.id]);
  const id = await updates.createUpdate(1, { start: '2025-03-01', end: '2025-03-31' });
  const update = await updates.getUpdate(id);
  const withStory = (text) => `${text}\n\n{{story:${story.id}}}`;

  assert.deepEqual(updates.aiProblems(withStory(GOOD), update), []);
  assert.match(updates.aiProblems(withStory('We helped 12 families and {{people-served}} people.'), update).join(' '), /numbers that aren’t linked to a field report: 12/);
  assert.match(updates.aiProblems(withStory('We helped dozens of families, about two hundred people.'), update).join(' '), /amounts in words.*dozens, two, hundred/);
  assert.match(updates.aiProblems(GOOD, update).join(' '), /left out or changed a story/);
  assert.match(updates.aiProblems(withStory('{{volunteers}} helped.'), update).join(' '), /These aren’t figures in this update: \{\{volunteers\}\}/);
  assert.match(updates.aiProblems(withStory('See <b>this</b> at https://evil.example'), update).join(' '), /HTML or links/);
  assert.match(updates.aiProblems(withStory('## 5 stations\n\nDone.'), update).join(' '), /numbers that aren’t linked.*5/, 'headings too');

  fakeGemini(t, 'We helped 40 families in {{period}}.');
  const editor = await sessionCookie('editor');
  let res = await post(`/office/updates/${id}/ai`, {}, editor);
  let page = await res.text();
  assert.match(page, /Gemini’s wording didn’t pass the checks, so your current text is unchanged/);
  assert.match(page, /numbers that aren’t linked to a field report: 40/);
  assert.doesNotMatch(page, /Use this wording/);

  // Tampering with the suggestion before saving is caught too.
  res = await post(`/office/updates/${id}`, { source: 'ai', model: 'fake-gemini', title: 'x', body: withStory('We helped 40 families.') }, editor);
  assert.equal(res.status, 422);
  assert.equal((await updates.getUpdate(id)).body, update.body);
});

test('Gemini errors leave the draft alone; without a key or edit rights there is no AI', async (t) => {
  await seedMarch();
  const id = await updates.createUpdate(1, { start: '2025-03-01', end: '2025-03-31' });
  const editor = await sessionCookie('editor');
  assert.doesNotMatch(await (await get(`/office/updates/${id}`, editor)).text(), /Suggest better wording/);
  assert.equal((await post(`/office/updates/${id}/ai`, {}, editor)).status, 404, 'no key: no AI');

  fakeGemini(t, '', { error: new Error('Gemini error 503: busy') });
  const page = await (await post(`/office/updates/${id}/ai`, {}, editor)).text();
  assert.match(page, /Gemini didn’t answer: Gemini error 503: busy/);
  assert.match(page, /Try again/);
  assert.equal((await post(`/office/updates/${id}/ai`, {}, await sessionCookie('viewer'))).status, 403);
});

test('donor updates open from a button at the bottom of Messages, not the menu', async () => {
  const editor = await sessionCookie('editor');
  const messages = await (await get('/office/messages', editor)).text();
  const footer = messages.slice(messages.indexOf('class="msg-footer"'));
  assert.match(footer, /<a class="check-footer-btn" href="\/office\/updates">[\s\S]*?Donor updates<\/a>/);
  assert.doesNotMatch(messages.slice(0, messages.indexOf('class="msg-footer"')), /href="\/office\/updates"/, 'not in the menu');

  const page = await (await get('/office/updates', editor)).text();
  assert.match(page, /<a href="\/office\/messages" aria-current="page">/, 'Messages stays highlighted');
  assert.match(page, /<a class="back-link" href="\/office\/messages">/);
});
