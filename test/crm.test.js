const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { resetDatabase, closeDatabase, sessionCookie } = require('./helpers/db');
const app = require('../app');
const demo = require('../data/office-demo');
const supporters = require('../data/supporters');
const { journey } = require('../lib/crm');
let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await closeDatabase();
});
beforeEach(async () => {
  await resetDatabase({ office: true });
  demo.resetDemo();
});
const request = async (path, role = 'editor', fields) => fetch(base + path, {
  redirect: 'manual', method: fields ? 'POST' : 'GET',
  headers: { ...(role ? { cookie: await sessionCookie(role) } : {}), ...(fields ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
  ...(fields ? { body: new URLSearchParams(fields) } : {}),
});
const getInquiry = (id) => supporters.getInquiry(id);
const stageOf = async (id) => journey(await getInquiry(id));
const step = async (id, extra = {}) => {
  const inquiry = await getInquiry(id);
  return { inquiryId: id, stage: journey(inquiry).stage, baseVersion: journey(inquiry).version, assignedTo: inquiry.assignedTo || '', followUpOn: inquiry.followUpOn || '', followUpNote: inquiry.followUpNote || '', stageNote: '', ...extra };
};

test('contact hub lists each contact once and opens the full record with associated inquiries', async () => {
  const list = await request('/office/contacts');
  assert.equal(list.status, 200);
  const html = await list.text();
  assert.equal([...html.matchAll(/href="\/office\/contacts\/1"/g)].length, 1);
  assert.match(html, /All contacts/);
  assert.match(html, /2 active/);
  const record = await request('/office/contacts/1?inquiry=101');
  assert.equal(record.status, 200);
  assert.equal(record.headers.get('cache-control'), 'no-store');
  const text = await record.text();
  assert.match(text, /Inquiry tracker/);
  assert.match(text, /Inquiry #101/);
  assert.match(text, /Inquiry #108/);
  assert.match(text, /aria-current="step"/);
  assert.match(text, /Contact activity/);
  assert.match(await (await request('/office/contacts/1?inquiry=108&tab=inquiries')).text(), /Following up: could I receive/);
  assert.equal((await request('/office/contacts/1?inquiry=102')).status, 404);
  assert.equal((await request('/office/contacts/999')).status, 404);
});

test('CRM permissions gate records and writes while viewers get a read-only timeline', async () => {
  for (const path of ['/office/contacts', '/office/contacts/1']) {
    assert.equal((await request(path, null)).status, 303);
    assert.equal((await request(path, 'field_worker')).status, 403);
    assert.equal((await request(path, 'viewer')).status, 200);
  }
  const viewer = await (await request('/office/contacts/1', 'viewer')).text();
  assert.doesNotMatch(viewer, /Save next step|Add note|Edit contact details/);
  assert.equal((await request('/office/contacts/1/journey', 'viewer', await step(101))).status, 403);
  assert.equal((await request('/office/contacts/1/notes', 'viewer', {inquiryId:101,note:'No'})).status, 403);
  assert.equal((await request('/office/contacts/1/journey', 'editor', await step(102))).status, 404);
  assert.equal((await request('/office/contacts/1/notes', 'editor', {inquiryId:102,note:'Wrong contact'})).status, 404);
});

test('each inquiry advances independently; donation completion needs evidence and does not send payments or mail', async () => {
  const beforeEmails = demo.listEmails().length;
  assert.equal((await request('/office/contacts/1/journey', 'editor', await step(101, {stage:'agreed'}))).status, 303);
  assert.equal((await getInquiry(101)).status, 'Partner/Donor');
  assert.equal((await stageOf(101)).stage, 'agreed');
  assert.equal((await stageOf(108)).stage, 'received');
  assert.equal((await request('/office/contacts/1/journey', 'editor', await step(101, {stage:'completed'}))).status, 422);
  assert.equal((await stageOf(101)).stage, 'agreed');
  assert.equal((await request('/office/contacts/1/journey', 'editor', await step(101, {stage:'completed',stageNote:'Receipt confirmed by staff; thank-you due.'}))).status, 303);
  assert.equal((await stageOf(101)).label, 'Donation received');
  assert.ok((await getInquiry(101)).history.some((item) => item.summary.includes('Receipt confirmed')));
  assert.equal(demo.listEmails().length, beforeEmails, 'unchanged owner does not queue anything; completion sends nothing');
  const due = await (await request('/office/forms?queue=due')).text();
  assert.doesNotMatch(due, /Open inquiry #101/);
  assert.match(due, /Open inquiry #108/);
  assert.match(await (await request('/office/contacts?queue=completed')).text(), /Rachel Hughes/);
  assert.equal((await request('/office/contacts/1/journey', 'editor', await step(101, {stage:'responded'}))).status, 422);
  assert.equal((await request('/office/contacts/1/journey', 'editor', await step(101, {stage:'responded',stageNote:'Corrected an accidental completion.'}))).status, 303);
  assert.equal((await stageOf(101)).stage, 'responded');
  assert.equal((await getInquiry(101)).journeyEvents.length, 3, 'each stage change is kept');
});

test('stage labels fit equipment, university and volunteer inquiries; legacy status never proves completion', async () => {
  assert.equal((await stageOf(107)).stage, 'agreed');
  for (const [id, contactId, label] of [[104,4,'Equipment received'],[103,3,'Collaboration completed'],[106,6,'Support delivered'],[105,5,'Inquiry resolved']]) {
    const page = await request(`/office/contacts/${contactId}?inquiry=${id}`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), new RegExp(label));
    assert.equal((await request(`/office/contacts/${contactId}/journey`, 'editor', await step(id, {stage:'completed',stageNote:'Confirmed by the program team.'}))).status, 303);
    assert.equal((await stageOf(id)).label, label);
  }
  assert.equal((await request('/office/contacts/1/journey', 'editor', await step(108, {stage:'closed',stageNote:'Contact decided not to proceed.'}))).status, 303);
  assert.equal((await stageOf(108)).stage, 'closed');
  assert.ok((await getInquiry(108)).closedAt, 'closing records when');
  assert.match(await (await request('/office/contacts/1?inquiry=108')).text(), /Closing does not record a donation/);
});

test('stale forms and invalid owner, date, stage and notes leave records unchanged', async () => {
  const stale = await step(101, {stage:'responded',stageNote:'Spoke by phone.'});
  await supporters.updateInquiry(2,101,{followUpNote:'Changed by another editor'});
  assert.equal((await request('/office/contacts/1/journey', 'editor', stale)).status, 409);
  assert.equal((await getInquiry(101)).followUpNote, 'Changed by another editor');
  for (const extra of [{stage:'invalid'}, {assignedTo:'NaN'}, {followUpOn:'2026-02-31'}, {stageNote:'x'.repeat(2001)}, {followUpNote:'x'.repeat(301)}]) {
    assert.equal((await request('/office/contacts/1/journey','editor',await step(101,extra))).status,422);
    assert.equal((await stageOf(101)).stage,'discussion');
  }
  assert.equal((await request('/office/contacts/1/journey','editor',await step(101,{baseVersion:''}))).status,409);
});

test('contact timeline deduplicates notes, escapes input, filters activity and reflects contact edits', async () => {
  assert.equal((await request('/office/contacts/1/notes','editor',{inquiryId:108,note:'<script>staff-only</script>'})).status,303);
  let page = await (await request('/office/contacts/1?activity=note')).text();
  assert.equal([...page.matchAll(/&lt;script&gt;staff-only&lt;\/script&gt;/g)].length,1);
  assert.doesNotMatch(page,/<script>staff-only/);
  assert.equal([...page.matchAll(/Spoke by email\. Rachel prefers/g)].length,1);
  assert.equal((await request('/office/contacts/1/notes','editor',{inquiryId:101,note:''})).status,422);
  const edited = await request('/office/supporters/101/contact','editor',{name:'Rachel Updated',email:'rachel.hughes@example.org',phone:'5551234',crm:'1'});
  assert.match(edited.headers.get('location'),/^\/office\/contacts\/1\?inquiry=101/);
  page=await (await request('/office/contacts/1')).text();
  assert.match(page,/Rachel Updated/);
  const publicForm = await request('/get-involved', null, { inquiryType:'donor', name:'Someone Else', email:'RACHEL.HUGHES@example.org', country:'Fiji', pillars:'education', supportType:'financial', givingRange:'discuss', message:'Another inquiry', consent:'yes' });
  assert.equal(publicForm.status, 303);
  const rachel = (await supporters.listContacts()).filter((contact)=>contact.email.toLowerCase()==='rachel.hughes@example.org');
  assert.equal(rachel.length,1,'the same email (any letter case) is the same contact');
  assert.equal(rachel[0].name,'Rachel Updated','the public form never renames a contact');
  assert.match(await (await request('/office/contacts/1?tab=inquiries')).text(),/Another inquiry/);
});

test('contact filters combine type and stage on the same inquiry and pages meet the staff size budget', async () => {
  const filtered = await (await request('/office/contacts?type=donor&stage=discussion')).text();
  assert.match(filtered,/Rachel Hughes/);
  assert.doesNotMatch(filtered,/Tom Becker/);
  const empty=await (await request('/office/contacts?q=does-not-exist')).text();
  assert.match(empty,/No contacts match/);
  const assets = ['/css/tokens.css','/css/staff.css','/js/site.js','/js/staff/prototype-bar.js','/js/staff/office.js'];
  let assetWeight=0;
  for (const asset of assets) assetWeight+=gzipSync(await (await request(asset)).text()).length;
  for (const path of ['/office/contacts','/office/contacts/1']) {
    const response=await request(path);
    assert.equal(response.status,200);
    const html=await response.text();
    assert.ok(gzipSync(html).length+assetWeight<100*1024,path);
    assert.doesNotMatch(html,/fonts.googleapis/);
  }
});
