const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const inquiries = require('../data/inquiries');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const get = (path) => fetch(baseUrl + path, { redirect: 'manual' });
const post = (path, fields) =>
  fetch(baseUrl + path, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });

test('all five public pages render with shared navigation', async () => {
  const pages = {
    '/': 'Support education, clean water, and opportunities to earn.',
    '/get-involved': 'There’s more than one way to help.',
    '/about': 'Built around people. Rooted in care.',
    '/impact': 'See where support becomes progress.',
    '/contact': 'Let’s talk about what’s possible.',
  };
  for (const [path, heading] of Object.entries(pages)) {
    const res = await get(path);
    assert.equal(res.status, 200, path);
    const html = await res.text();
    assert.ok(html.includes(heading), `${path} heading`);
    assert.ok(html.includes('Donate / Get Involved'), `${path} donate button`);
    assert.ok(html.includes('id="site-menu"'), `${path} menu`);
    assert.match(html, /aria-current="page"/, `${path} marks current page`);
  }
});

test('choosing a support option opens the form with it pre-selected', async () => {
  const closed = await (await get('/get-involved')).text();
  assert.match(closed, /id="inquiry"[^>]*hidden/);

  const open = await (await get('/get-involved?type=equipment')).text();
  assert.doesNotMatch(open, /id="inquiry"[^>]*hidden/);
  assert.match(open, /name="supportType" value="equipment"/);
  assert.match(open, /data-support-fields="equipment"\s*>/, 'equipment fields visible');
  assert.match(open, /data-support-fields="financial" hidden disabled/, 'financial fields hidden');
});

test('get-involved form shows errors and keeps values', async () => {
  const res = await post('/get-involved', { supportType: 'equipment', name: 'Sam', email: 'not-an-email' });
  assert.equal(res.status, 422);
  const html = await res.text();
  assert.ok(html.includes('id="error-summary"'));
  assert.ok(html.includes('Enter an email address like name@example.com.'));
  assert.ok(html.includes('Describe the phone or equipment you would like to donate.'));
  assert.ok(html.includes('Tick this box so we have permission to reply to you.'));
  assert.match(html, /id="f-name"[^>]*value="Sam"/);
});

test('valid get-involved inquiry is stored and redirects to confirmation', async () => {
  const before = (await inquiries.listInquiries()).length;
  const res = await post('/get-involved', {
    supportType: 'financial',
    name: 'Alex Example',
    email: 'alex@example.org',
    givingRange: '100-499',
    interests: 'education',
    equipmentDescription: 'should be dropped',
    message: 'I would like to support school fees.',
    consent: 'yes',
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/get-involved/thank-you?type=financial');

  const all = await inquiries.listInquiries();
  assert.equal(all.length, before + 1);
  const saved = all.at(-1);
  assert.equal(saved.inquiryType, 'financial');
  assert.equal(saved.status, 'New');
  assert.equal(saved.equipmentDescription, null, 'fields for other options are not stored');
  assert.deepEqual(saved.interests, ['education']);

  const thanks = await (await get('/get-involved/thank-you?type=financial')).text();
  assert.ok(thanks.includes('Thank you for reaching out.'));
});

test('contact form validates and confirms', async () => {
  const bad = await post('/contact', { inquiryType: 'general' });
  assert.equal(bad.status, 422);
  const badHtml = await bad.text();
  assert.ok(badHtml.includes('Enter your name.'));

  const good = await post('/contact', {
    inquiryType: 'media',
    name: 'Jo',
    email: 'jo@example.org',
    message: 'Hello!',
    consent: 'yes',
  });
  assert.equal(good.status, 303);
  assert.equal(good.headers.get('location'), '/contact/thank-you');
});

test('user input is escaped when re-rendered', async () => {
  const res = await post('/contact', { inquiryType: 'general', name: '<script>alert(1)</script>' });
  const html = await res.text();
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('unknown pages return a friendly 404', async () => {
  const res = await get('/nope');
  assert.equal(res.status, 404);
  assert.ok((await res.text()).includes('We couldn’t find that page.'));
});

test('/donate redirects to /get-involved', async () => {
  const res = await get('/donate');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/get-involved');
});
