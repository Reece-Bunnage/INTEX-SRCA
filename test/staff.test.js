// Staff prototype: demo sign-in, role gating, field worker sync API, report
// checking, CRM, stories and consent, exports and page weight.

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const demo = require('../data/office-demo');
const { can, PERMISSIONS } = require('../lib/permissions');
const { toCsv } = require('../lib/csv');
const { gzipSync } = require('node:zlib');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => demo.resetDemo());

const cookieFrom = (res) => (res.headers.getSetCookie?.() || [res.headers.get('set-cookie')]).map((c) => c.split(';')[0]).join('; ');

async function signInAs(role) {
  const res = await fetch(`${baseUrl}/staff/demo/role`, {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ role, next: '/office' }),
  });
  return cookieFrom(res);
}

const get = (path, cookie) => fetch(baseUrl + path, { redirect: 'manual', headers: cookie ? { cookie } : {} });
const post = (path, fields, cookie) => {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) for (const item of [].concat(value)) body.append(key, item);
  return fetch(baseUrl + path, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) }, body });
};
const postJson = (path, json, cookie) =>
  fetch(baseUrl + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(json) });
// A photo as the phone sends it: the JPEG bytes, with who/what it shows in a header.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const putPhoto = (recordId, photoId, cookie, { body = JPEG, info = { kind: 'receipt' }, type = 'image/jpeg' } = {}) =>
  fetch(`${baseUrl}/work/demo-api/records/${recordId}/photos/${photoId}`, {
    method: 'PUT',
    headers: { 'Content-Type': type, 'X-Photo-Info': encodeURIComponent(JSON.stringify(info)), ...(cookie ? { cookie } : {}) },
    body,
  });

// ---------------------------------------------------------------- Sign-in

test('demo sign-in goes directly to work without a two-factor step', async () => {
  let res = await post('/staff/sign-in', { email: 'nobody@example.org', password: 'x' });
  assert.equal(res.status, 422);
  assert.match(await res.text(), /match an active staff account/);

  res = await post('/staff/sign-in', { email: 'joseph.r@example.org', password: '' });
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Enter your password/);

  for (const email of ['joseph.r@example.org', 'mary.a@example.org']) {
    res = await post('/staff/sign-in', { email, password: 'anything' });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/work?done=signed-in');
    assert.equal((await get('/work', cookieFrom(res))).status, 200);
  }
  res = await post('/staff/sign-in', { email: 'daniel.m@example.org', password: 'anything' });
  assert.equal(res.headers.get('location'), '/office?done=signed-in');
  res = await post('/staff/sign-in', { email: 'samuel.k@example.org', password: 'anything' });
  assert.equal(res.status, 422);

  for (const path of ['/staff/sign-in/code', '/staff/sign-in/setup', '/staff/sign-in/finish']) {
    assert.equal((await get(path)).headers.get('location'), '/staff/sign-in');
    assert.equal((await post(path, { code: '123456' })).headers.get('location'), '/staff/sign-in');
  }
});

test('office admins can return from every field-work screen without changing accounts', async () => {
  const login = await post('/staff/sign-in', { email: 'grace.t@example.org', password: 'anything' });
  const admin = cookieFrom(login);
  const office = await get('/office', admin);
  assert.match(await office.text(), /href="\/work"/);

  const worker = await signInAs('field_worker');
  for (const path of ['/work', '/work/new', '/work/records', '/work/records/example-record', '/work/help']) {
    const page = await get(path, admin);
    assert.equal(page.status, 200, path);
    assert.match(await page.text(), /href="\/office"[^>]*>[^<]*<svg[\s\S]*?Back to office/, path);
    assert.doesNotMatch(await (await get(path, worker)).text(), /Back to office/, path);
  }
  assert.equal((await get('/office', admin)).status, 200, 'the same admin session still opens the office');
});

test('every staff page says it is a prototype with fictional data', async () => {
  const page = await (await get('/staff/sign-in')).text();
  assert.ok(!page.includes('class="proto-bar"'), 'sign-in has no prototype banner');
  assert.match(page, /Prototype sign-in: not secure/);
  assert.match(page, /noindex/);
});

// ------------------------------------------------------------ Permissions

test('permission matrix: admin-only staff and exports; viewers read only; evidence for checkers', () => {
  const user = (role) => ({ role, active: true });
  assert.ok(can(user('admin'), 'exports.csv'));
  assert.ok(!can(user('editor'), 'exports.csv'));
  assert.ok(!can(user('editor'), 'staff.manage'));
  assert.ok(can(user('viewer'), 'supporters.view') && !can(user('viewer'), 'supporters.edit'));
  assert.ok(!can(user('viewer'), 'records.evidence'));
  assert.ok(!can(user('field_worker'), 'office.use'));
  assert.ok(!can({ role: 'admin', active: false }, 'office.use'), 'deactivated accounts can do nothing');
  assert.throws(() => can(user('admin'), 'made.up'));
  for (const roles of Object.values(PERMISSIONS)) assert.ok(roles.includes('admin') || roles.includes('field_worker'));
});

test('pages are gated by role, and the nav only shows what the role can use', async () => {
  assert.equal((await get('/office')).status, 303, 'signed out → sign-in');
  const viewer = await signInAs('viewer');
  const viewerHome = await (await get('/office', viewer)).text();
  assert.ok(!viewerHome.includes('href="/office/staff"') && !viewerHome.includes('href="/office/exports"'));
  assert.equal((await get('/office/staff', viewer)).status, 403);
  assert.equal((await get('/office/exports/supporters.csv', viewer)).status, 403);
  assert.equal((await post('/office/supporters/101/notes', { note: 'hi' }, viewer)).status, 403);

  const worker = await signInAs('field_worker');
  assert.equal((await get('/office', worker)).status, 403);
  assert.equal((await get('/work', worker)).status, 200);

  const admin = await signInAs('admin');
  const adminHome = await (await get('/office', admin)).text();
  assert.ok(adminHome.includes('href="/office/staff"') && adminHome.includes('href="/office/exports"'));
});

test('viewers see records but not receipts or private evidence', async () => {
  const id = '6f1c2a40-0001-4c1a-9b10-000000000001';
  const viewerPage = await (await get(`/office/checks/${id}`, await signInAs('viewer'))).text();
  assert.ok(!viewerPage.includes('demo-receipt.svg'));
  assert.match(viewerPage, /only shown to staff who check reports/);
  const editorPage = await (await get(`/office/checks/${id}`, await signInAs('editor'))).text();
  assert.ok(editorPage.includes('demo-receipt.svg'));
});

// ---------------------------------------------------- Field worker sync API

const newRecord = (overrides = {}) => ({
  id: '11111111-2222-4333-8444-555555555555',
  revision: 'aaaaaaaa-2222-4333-8444-555555555555',
  kind: 'school_payment',
  details: { student: 'Lily P. (Year 4)', school: 'Hillside Primary School', amount: 300, currency: 'SBD' },
  occurredOn: new Date().toISOString().slice(0, 10),
  community: 'East Point',
  location: null,
  baseVersion: 0,
  photoIds: ['bbbbbbbb-2222-4333-8444-555555555555'],
  photosExpected: 1,
  ...overrides,
});

test('a phone sends a record once, even when it retries', async () => {
  const worker = await signInAs('field_worker'); // Joseph R.
  let res = await postJson('/work/demo-api/records', newRecord(), worker);
  assert.equal(res.status, 201);
  assert.equal((await res.json()).record.status, 'submitted');

  res = await postJson('/work/demo-api/records', newRecord(), worker); // same revision = a retry
  assert.equal(res.status, 200);
  assert.equal((await res.json()).result, 'duplicate');
  assert.equal(demo.listRecords().filter((r) => r.id === newRecord().id).length, 1);

  const photoId = 'bbbbbbbb-2222-4333-8444-555555555555';
  assert.equal((await putPhoto(newRecord().id, photoId, worker)).status, 201);
  assert.equal((await putPhoto(newRecord().id, photoId, worker)).status, 200, 'photo retry ignored');
  const record = demo.getRecord(newRecord().id);
  assert.equal(record.photosReceived, 1);
  assert.equal(record.photos[0].kind, 'receipt');
  assert.ok(record.photos[0].src.startsWith('data:image/jpeg;base64,/9j/'), 'the office can show the photo');
});

test('photos are checked: JPEG only, size-limited, the worker’s own record only', async () => {
  const worker = await signInAs('field_worker'); // Joseph R.
  await postJson('/work/demo-api/records', newRecord(), worker);
  const photoId = 'bbbbbbbb-2222-4333-8444-555555555555';
  assert.equal((await putPhoto(newRecord().id, photoId, worker, { body: Buffer.from('<svg onload=alert(1)>') })).status, 422, 'not a JPEG');
  assert.equal((await putPhoto(newRecord().id, photoId, worker, { type: 'text/plain' })).status, 422, 'wrong type');
  assert.equal((await putPhoto(newRecord().id, 'not-a-uuid', worker)).status, 422, 'photo id must be a UUID');
  const tooBig = Buffer.concat([JPEG, Buffer.alloc(1_300_000)]);
  assert.equal((await putPhoto(newRecord().id, photoId, worker, { body: tooBig })).status, 413);
  assert.equal((await putPhoto(newRecord().id, photoId, '')).status, 401, 'signed out');
  // Mary A. can't add photos to Joseph's record.
  const mary = await post('/staff/sign-in', { email: 'mary.a@example.org', password: 'x' }).then(cookieFrom);
  assert.equal((await putPhoto(newRecord().id, photoId, mary)).status, 403);
  assert.equal(demo.getRecord(newRecord().id).photosReceived, 0);
});

test('the field app installs: manifest, icons and a service worker limited to /work', async () => {
  const manifest = await get('/work/manifest.webmanifest');
  assert.equal(manifest.status, 200);
  assert.match(manifest.headers.get('content-type'), /application\/manifest\+json/);
  const json = await manifest.json();
  assert.equal(json.start_url, '/work');
  assert.equal(json.scope, '/work');
  assert.equal(json.display, 'standalone');
  for (const icon of json.icons) {
    const res = await get(icon.src);
    assert.equal(res.status, 200, icon.src);
    assert.equal(res.headers.get('content-type'), 'image/png', icon.src);
  }
  assert.ok(json.icons.some((icon) => icon.purpose === 'maskable'));

  const sw = await get('/work/sw.js');
  assert.equal(sw.status, 200, 'served without sign-in');
  assert.equal(sw.headers.get('service-worker-allowed'), '/work');
  assert.equal(sw.headers.get('cache-control'), 'no-cache');
  const code = await sw.text();
  assert.match(code, /RECORD_SHELL/);
  assert.doesNotMatch(code, /indexedDB/, 'the service worker never touches saved records');

  const worker = await signInAs('field_worker');
  const home = await (await get('/work', worker)).text();
  assert.match(home, /<link rel="manifest" href="\/work\/manifest.webmanifest">/);
  assert.match(home, /data-worker-id="4"/);
  assert.match(home, /src="\/js\/work\/app.js"/);
  const office = await (await get('/office', await signInAs('admin'))).text();
  assert.doesNotMatch(office, /rel="manifest"|\/js\/work\/app.js/, 'the office is not part of the app');
});

test('the phone gets specific errors, and only for its assigned work', async () => {
  const worker = await signInAs('field_worker');
  let res = await postJson('/work/demo-api/records', newRecord({ details: { student: 'A', school: 'B', amount: '' } }), worker);
  assert.equal(res.status, 422);
  assert.ok((await res.json()).problems.includes('Enter the amount paid.'));
  res = await postJson('/work/demo-api/records', newRecord({ community: '', location: null }), worker);
  assert.ok((await res.json()).problems.includes('We could not find your location. Add the community name.'));
  res = await postJson('/work/demo-api/records', newRecord({ kind: 'water_station' }), worker); // Joseph isn't assigned water work
  assert.ok((await res.json()).problems.includes('This record type isn’t assigned to you.'));
  res = await postJson('/work/demo-api/records', newRecord(), '');
  assert.equal(res.status, 401);
});

test('if the office changed a record meanwhile, both copies are kept', async () => {
  const worker = await signInAs('field_worker');
  const editor = await signInAs('editor');
  await postJson('/work/demo-api/records', newRecord(), worker);
  // Office corrects the amount (version 2)...
  await post(`/office/checks/${newRecord().id}/correct`, { d_amount: '310' }, editor);
  // ...while the phone edits version 1.
  const res = await postJson('/work/demo-api/records', newRecord({ revision: 'cccccccc-2222-4333-8444-555555555555', baseVersion: 1, details: { ...newRecord().details, amount: 350 } }), worker);
  assert.equal(res.status, 409);
  const record = demo.getRecord(newRecord().id);
  assert.equal(record.openConflicts.length, 1);
  assert.equal(record.openConflicts[0].officeCopy.details.amount, '310');
  assert.equal(record.openConflicts[0].phoneCopy.details.amount, 350);

  const page = await (await get(`/office/checks/${record.id}`, editor)).text();
  assert.match(page, /Two copies of this record/);
  await post(`/office/checks/${record.id}/conflicts/${record.openConflicts[0].id}`, { choice: 'used_phone' }, editor);
  assert.equal(demo.getRecord(record.id).details.amount, 350);
  assert.equal(demo.getRecord(record.id).openConflicts.length, 0);
});

// ------------------------------------------------------ Checking reports

test('checkers accept a report or ask for a change, and the worker sees it', async () => {
  const editor = await signInAs('editor');
  const [first, second] = demo.listRecords({ status: 'submitted' });
  let res = await post(`/office/checks/${first.id}/accept`, {}, editor);
  assert.equal(res.status, 303);
  assert.match(res.headers.get('location'), new RegExp(`/office/checks/${second.id}\\?done=accepted`), 'goes to the next report');
  assert.equal(demo.getRecord(first.id).status, 'accepted');

  res = await post(`/office/checks/${second.id}/request-change`, { note: '' }, editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Write what the worker needs to change/);
  await post(`/office/checks/${second.id}/request-change`, { note: 'Add the community name.' }, editor);
  const forPhone = demo.recordsForWorker(second.workerId).find((r) => r.id === second.id);
  assert.equal(forPhone.status, 'changes_requested');
  assert.equal(forPhone.reviewNote, 'Add the community name.');

  assert.equal((await post(`/office/checks/${first.id}/accept`, {}, await signInAs('viewer'))).status, 403);
});

// -------------------------------------------------------------------- CRM

test('Forms groups submissions and combines category, queue, pillar and support filters', async () => {
  const editor = await signInAs('editor');
  const formList = async (query = '') => {
    const res = await get(`/office/forms${query}`, editor);
    assert.equal(res.status, 200);
    return res.text();
  };
  const ids = (html) => [...html.matchAll(/href="\/office\/supporters\/(\d+)"/g)].map((match) => Number(match[1]));
  const all = await formList();
  assert.match(all, /<h1>Inquiries<\/h1>/);
  assert.match(all, /Project applications/);
  assert.ok(!all.includes('Export all inquiries (CSV)'), 'editors cannot export');
  assert.deepEqual(ids(await formList('?category=universities')), [103]);
  assert.deepEqual(ids(await formList('?category=giving&queue=new&pillar=education&assigned=me')), [108]);
  assert.deepEqual(ids(await formList('?support=equipment')), [104]);
  assert.deepEqual(ids(await formList('?category=giving&pillar=job-creation')), []);
  assert.match(await formList('?category=giving&pillar=job-creation'), /No submissions match/);

  const { inquiry } = demo.createContact(2, { name: 'Fictional Added Contact', email: 'added@example.org', inquiryType: 'donor' });
  assert.deepEqual(ids(await formList('?category=contacts')), [inquiry.id]);
  assert.ok(!ids(await formList('?category=giving')).includes(inquiry.id), 'staff contacts have their own category');
  demo.updateInquiry(2, 108, { status: 'Closed' });
  assert.ok(!ids(await formList('?queue=due')).includes(108), 'closed submissions are excluded from the due queue');
  assert.deepEqual(ids(await formList('?queue=closed')), [108]);

  const admin = await (await get('/office/forms', await signInAs('admin'))).text();
  assert.match(admin, /Export all inquiries \(CSV\)/);
  assert.equal((await get('/office/forms', await signInAs('field_worker'))).status, 403);
});

test('Forms project inbox displays public applications safely and supports filtering', async () => {
  // The public site no longer has a project form, so add an application directly.
  const slug = 'small-business-bookkeeping';
  await require('../data/university-projects').createApplication({
    problem: slug, teamName: 'Fictional <Team>', university: 'Example University', program: 'Accounting',
    contactName: 'Test Contact', email: 'team@example.org', teamSize: 3, advisor: null,
    approach: 'Test a simple bookkeeping process.', experience: null, availability: 'Next semester',
    milestoneAgreement: true, consentToContact: true,
  });
  const viewer = await signInAs('viewer');
  const inbox = await get(`/office/forms/applications?problem=${slug}&q=Example`, viewer);
  assert.equal(inbox.status, 200);
  const html = await inbox.text();
  assert.match(html, /Fictional &lt;Team&gt;/);
  assert.match(html, /Test a simple bookkeeping process/);
  assert.match(html, /not connected yet/);
  const empty = await (await get('/office/forms/applications?q=nonexistent-team', viewer)).text();
  assert.match(empty, /No applications to show/);
  assert.equal((await get('/office/forms/applications', await signInAs('field_worker'))).status, 403);
});

test('a public inquiry appears in the CRM with demo emails', async () => {
  const res = await post('/get-involved', {
    inquiryType: 'other', name: 'Test Person', email: 'test.person@example.org', country: 'Fiji',
    pillars: 'education', supportType: 'not-sure', message: 'Hello there', consent: 'yes',
  });
  assert.equal(res.status, 303);
  const inquiry = demo.listInquiries({ q: 'test.person' })[0];
  assert.ok(inquiry, 'in the CRM');
  const emails = demo.listEmails().filter((email) => email.relatedHref === `/office/supporters/${inquiry.id}`);
  assert.ok(emails.some((email) => email.kind === 'Acknowledgment' && email.to === 'test.person@example.org'));
  assert.ok(emails.some((email) => email.kind === 'Staff notification'));
  assert.ok(!emails.find((email) => email.kind === 'Acknowledgment').body.includes('Hello there'), 'acknowledgment never echoes the message');
});

test('staff filter, assign, follow up, note, edit and delete', async () => {
  const editor = await signInAs('editor'); // Daniel M., id 2
  const list = await (await get('/office/supporters?status=New&type=university', editor)).text();
  assert.match(list, /Tom Becker/);
  assert.ok(!list.includes('Rachel Hughes'));
  assert.match(await (await get('/office/supporters?followUp=due', editor)).text(), /Rachel Hughes/);

  await post('/office/supporters/103/update', { status: 'Contacted', assignedTo: '1', followUpOn: '2027-01-10', followUpNote: 'Send project brief' }, editor);
  const inquiry = demo.getInquiry(103);
  assert.equal(inquiry.status, 'Contacted');
  assert.equal(inquiry.assignee.name, 'Grace T.');
  assert.ok(inquiry.history.some((entry) => entry.summary === 'Assigned to Grace T.'));
  assert.ok(demo.listEmails().some((email) => email.to === 'grace.t@example.org' && email.kind === 'Staff notification'));

  assert.equal((await post('/office/supporters/103/notes', { note: '' }, editor)).status, 422);
  await post('/office/supporters/103/notes', { note: 'Called Tom.' }, editor);
  assert.ok(demo.getInquiry(103).notes.some((note) => note.body === 'Called Tom.'));

  assert.equal((await post('/office/supporters/103/contact', { name: '', email: 'bad' }, editor)).status, 422);
  assert.equal((await post('/office/supporters/103/delete-contact', {}, editor)).status, 403, 'editors cannot delete');
  await post('/office/supporters/103/delete-contact', {}, await signInAs('admin'));
  assert.equal(demo.getInquiry(103), null);
});

// ------------------------------------------------------ Stories and consent

test('stories keep every version; publishing checks consent', async () => {
  const editor = await signInAs('editor');
  let res = await post('/office/stories', { title: 'Named story', pillar: 'education', body: 'Text', personLabel: 'Ruth' }, editor);
  const id = res.headers.get('location').match(/stories\/(\d+)/)[1];
  res = await post(`/office/stories/${id}/publish`, {}, editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Link a consent record before naming a person/);

  // Ruth K.'s consent (id 2) covers the story but not her name.
  await post(`/office/stories/${id}`, { title: 'Named story', pillar: 'education', body: 'Text', personLabel: 'Ruth', consentId: '2' }, editor);
  assert.match(await (await post(`/office/stories/${id}/publish`, {}, editor)).text(), /doesn’t cover using their name/);

  await post(`/office/stories/${id}`, { title: 'Anonymous story', pillar: 'education', body: 'Text', consentId: '2', changeNote: 'Removed name' }, editor);
  res = await post(`/office/stories/${id}/publish`, {}, editor);
  assert.equal(res.status, 303);
  const story = demo.getStory(id);
  assert.equal(story.versions.length, 3);
  assert.equal(story.status.label, 'Published');

  await post(`/office/stories/${id}/restore/1`, {}, editor);
  assert.equal(demo.getStory(id).latest.changeNote, 'Restored from version 1');
  assert.equal(demo.getStory(id).status.label, 'Published · has unpublished changes');

  const preview = await (await get(`/office/stories/${id}/preview?version=1`, editor)).text();
  assert.match(preview, /Preview of “Named story” \(not published\)/);
  assert.match(preview, /id="preview-story"/);
});

test('withdrawing consent takes dependent stories off the site', async () => {
  const editor = await signInAs('editor');
  assert.equal(demo.getStory(4).isLive, true);
  await post('/office/consent/1/withdraw', { reason: 'Asked by phone' }, editor);
  assert.equal(demo.getStory(4).isLive, false);
  assert.equal(demo.getStory(4).status.label, 'Off the site: consent withdrawn');
  assert.match(demo.getStory(4).publishProblem, /withdrew consent/);
});

test('consent for a child needs a guardian; requests can be handled', async () => {
  const editor = await signInAs('editor');
  const res = await post('/office/consent', { subjectName: 'Child A', subjectIsChild: 'yes', givenBy: 'Parent', method: 'Signed form', covers: 'story', givenOn: '2026-11-01' }, editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /A child needs a parent or guardian’s consent/);

  const open = demo.listWithdrawalRequests().find((request) => request.status === 'open');
  await post(`/office/consent/requests/${open.id}`, { outcome: 'withdrawn', note: 'Photo removed' }, editor);
  assert.equal(demo.listWithdrawalRequests().find((r) => r.id === open.id).status, 'withdrawn');
  assert.ok(demo.listEmails().some((email) => email.to === open.email && email.kind === 'Withdrawal outcome'));
});

// --------------------------------------------------------- Staff, exports

test('admins manage staff, but never remove the last administrator', async () => {
  const admin = await signInAs('admin');
  let res = await post('/office/staff', { name: 'New Worker', email: 'new.worker@example.org', role: 'field_worker' }, admin);
  assert.match(await res.text(), /Choose at least one kind of work/);
  await post('/office/staff', { name: 'New Worker', email: 'new.worker@example.org', role: 'field_worker', assignedKinds: 'home_visit' }, admin);
  assert.equal(demo.staffByEmail('new.worker@example.org').active, true);
  const staffPage = await (await get('/office/staff', admin)).text();
  assert.doesNotMatch(staffPage, /two-step|recovery codes|reset-mfa/i);
  assert.equal((await post('/office/staff/4/reset-mfa', {}, admin)).status, 404);
  const staffCsv = await (await get('/office/exports/staff.csv', admin)).text();
  assert.doesNotMatch(staffCsv, /two-step/i);

  res = await post('/office/staff/1', { role: 'viewer' }, admin);
  assert.match(res.headers.get('location'), /done=last-admin/);
  assert.equal(demo.getStaff(1).role, 'admin');
});

test('CSV exports are admin-only, labelled demo, and safe from formula injection', async () => {
  const res = await get('/office/exports/supporters.csv', await signInAs('admin'));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  assert.match(res.headers.get('content-disposition'), /srca-DEMO-supporters-/);
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.deepEqual(bytes.subarray(0, 3), Buffer.from([0xef, 0xbb, 0xbf]));
  const csv = bytes.toString('utf8');
  assert.match(csv, /^\uFEFF?Received,Name,Email/);
  assert.match(csv, /Rachel Hughes/);
  assert.equal(toCsv([{ a: '=HYPERLINK("x")' }], [{ header: 'A', value: (r) => r.a }]).split('\r\n')[1], `"'=HYPERLINK(""x"")"`);
});

// ----------------------------------------------------------- Performance

test('staff pages stay light: under 100 KB gzip of HTML, CSS and JS on first load, no web fonts', async () => {
  const admin = await signInAs('admin');
  for (const path of ['/work', '/work/new', '/office', '/office/forms', '/office/forms/applications', '/office/supporters', '/office/checks']) {
    const html = await (await get(path, admin)).text();
    assert.ok(!html.includes('fonts.googleapis.com'), `${path} uses system fonts`);
    const assets = [...html.matchAll(/(?:href|src)="(\/(?:css|js|vendor)\/[^"]+\.(?:css|js)(?:\?[^"]*)?)"/g)].map((m) => m[1]);
    let total = gzipSync(html).length;
    for (const asset of new Set(assets)) total += gzipSync(await (await get(asset)).text()).length;
    // Imported JS modules (work app) are counted too.
    if (path.startsWith('/work')) for (const mod of ['/js/work/store.js', '/js/work/sync.js', '/js/work/ui.js']) total += gzipSync(await (await get(mod)).text()).length;
    assert.ok(total < 100 * 1024, `${path} is ${Math.round(total / 1024)} KB gzip`);
  }
});
