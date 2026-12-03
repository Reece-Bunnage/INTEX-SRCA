// Replies staff send themselves: a message page's "Email … in Gmail" and "Use
// your email app" buttons open an email that's already written for that
// person and signed by the staff member. The site never sends email.

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { resetDatabase, closeDatabase, sessionCookie, query } = require('./helpers/db');
const app = require('../app');
const demo = require('../data/office-demo');
const templates = require('../data/email-templates');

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
beforeEach(async () => {
  await resetDatabase({ stories: false });
  demo.resetDemo();
});

const get = async (path, role) => fetch(baseUrl + path, { redirect: 'manual', headers: role ? { cookie: await sessionCookie(role) } : {} });
const post = async (path, fields, role) => fetch(baseUrl + path, {
  method: 'POST', redirect: 'manual',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(role ? { cookie: await sessionCookie(role) } : {}) },
  body: new URLSearchParams(fields),
});
async function submit(extra = {}) {
  const fields = {
    inquiryType: 'donor', name: 'Alex Morgan', email: 'alex.morgan@example.net', country: 'Fiji', pillars: ['education', 'basic-needs'],
    supportType: 'financial', givingRange: '100-499', message: 'I would like to help with school fees.', consent: 'yes', ...extra,
  };
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) for (const item of [].concat(value)) body.append(key, item);
  await fetch(`${baseUrl}/get-involved`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  return (await query('SELECT max(inquiry_id)::int AS id FROM inquiry'))[0].id;
}
const decode = (html) => html.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&#34;|&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const gmailLink = (html) => new URL(decode(html).match(/href="(https:\/\/mail\.google\.com\/mail\/\?[^"]+)"/)[1]);

test('a new message opens a thank-you written for that person, signed by whoever replies', async () => {
  const id = await submit();
  const page = await (await get(`/office/messages/${id}`, 'editor')).text();
  assert.match(page, />\s*Email Alex<\/a>/, 'one Email button, which opens Gmail');
  assert.match(page, /Don’t use Gmail\? <a href="mailto:/, 'the email app is a small link under it');
  assert.match(page, /Read the email first/);

  const gmail = gmailLink(page);
  assert.equal(gmail.searchParams.get('view'), 'cm');
  assert.equal(gmail.searchParams.get('to'), 'alex.morgan@example.net');
  assert.equal(gmail.searchParams.get('su'), 'Thank you for contacting Solomon Rise & Care');
  const body = gmail.searchParams.get('body');
  assert.match(body, /^Hello Alex,\n\nThank you for getting in touch with Solomon Rise & Care Association \(SR&C\), and for your interest in education and basic human needs\./);
  assert.match(body, /Thank you for wanting to give \(\$100–\$499\)\./);
  assert.match(body, /With thanks,\nDaniel M\.\nSolomon Rise & Care Association\nsolomonriseandcare@gmail\.com · \+677 715 0132/);

  const mailto = decode(page).match(/href="(mailto:[^"]+)"/)[1];
  assert.match(mailto, /^mailto:alex\.morgan%40example\.net\?subject=Thank%20you%20for%20contacting/);
  assert.match(decodeURIComponent(mailto.split('&body=')[1]), /Hello Alex,\r\n\r\nThank you/);
});

test('after "I replied", the buttons open a short follow-up instead', async () => {
  const id = await submit();
  await post(`/office/messages/${id}/replied`, {}, 'editor');
  const page = await (await get(`/office/messages/${id}`, 'admin')).text();
  const gmail = gmailLink(page);
  assert.equal(gmail.searchParams.get('su'), 'Your message to Solomon Rise & Care');
  assert.match(gmail.searchParams.get('body'), /^Hello Alex,\n\nWith thanks,\nGrace T\./);
});

test('an organization is greeted by its name', async () => {
  const id = await submit({ inquiryType: 'funder', name: 'Pacific Futures Foundation', organization: 'Pacific Futures Foundation', role: 'Grants', supportType: 'proposal' });
  const body = gmailLink(await (await get(`/office/messages/${id}`, 'editor')).text()).searchParams.get('body');
  assert.match(body, /^Hello Pacific Futures Foundation,/);
  assert.match(body, /considering SR&C for funding/);
});

test('the thank-you fits what the person offered', () => {
  const base = { name: 'Sam Lee', pillars: [] };
  const cases = [
    [{ supportType: 'equipment', equipmentDescription: 'Two laptops.' }, /Thank you for offering two laptops\. We'll let you know/],
    [{ supportType: 'equipment', equipmentDescription: 'HP printers' }, /Thank you for offering HP printers\./],
    [{ supportType: 'equipment' }, /offering phones or equipment/],
    [{ supportType: 'skills' }, /time and expertise/],
    [{ supportType: 'partnership', inquiryType: 'university', university: 'Example State University' }, /working with SR&C through Example State University/],
    [{ supportType: 'partnership', inquiryType: 'business' }, /what a partnership could look like/],
    [{ supportType: 'proposal' }, /considering SR&C for funding/],
    [{ supportType: 'not-sure' }, /different ways people help SR&C/],
    [{ supportType: 'financial', givingRange: 'discuss' }, /Thank you for wanting to give\. /],
  ];
  for (const [extra, expected] of cases) assert.match(templates.thankYou({ ...base, ...extra }).body, expected, extra.supportType);
  assert.match(templates.thankYou({ ...base, supportType: 'skills', pillars: ['not-sure'] }).body, /Association \(SR&C\)\. We received/, 'no interest line for "not sure"');
});

test('a handled withdrawal request has its reply ready to send', async () => {
  const [open] = (await demo.listWithdrawalRequests()).filter((request) => request.status === 'open');
  let page = await (await get('/office/consent', 'editor')).text();
  assert.doesNotMatch(page, new RegExp(`Email ${open.name.split(' ')[0]}</a>`), 'not before it’s handled');
  await post(`/office/consent/requests/${open.id}`, { outcome: 'withdrawn', note: '' }, 'editor');
  page = await (await get('/office/consent', 'editor')).text();
  const gmail = [...decode(page).matchAll(/href="(https:\/\/mail\.google\.com\/mail\/\?[^"]+)"/g)].map((m) => new URL(m[1]))
    .find((url) => url.searchParams.get('to') === open.email);
  assert.ok(gmail, 'an email to the person');
  assert.equal(gmail.searchParams.get('su'), 'Your request to Solomon Rise & Care');
  assert.match(gmail.searchParams.get('body'), /We have removed "A photo of the work crew/);
});

test('there is no Emails tab any more', async () => {
  assert.equal((await get('/office/emails', 'admin')).status, 404);
  const home = await (await get('/office', 'admin')).text();
  assert.doesNotMatch(home, /href="\/office\/emails"/);
  assert.equal((await query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_name = 'email_outbox'"))[0].n, 0, 'no email table needed');
});
