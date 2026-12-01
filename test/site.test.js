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
    '/impact': 'Our businesses',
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

test('home page offers separate paths for donors, universities and businesses', async () => {
  const html = await (await get('/')).text();
  for (const slug of ['donors', 'universities', 'businesses']) {
    assert.ok(html.includes(`href="/get-involved/${slug}"`), `home links to ${slug} path`);
  }
});

test('each path ends at the inquiry form with the inquiry type filled in', async () => {
  const expected = {
    donors: { supportType: 'financial', partnershipType: null, heading: 'Give where it makes a practical difference.' },
    universities: { supportType: 'partnership', partnershipType: 'university', heading: 'Bring your skills and research' },
    businesses: { supportType: 'partnership', partnershipType: 'business', heading: 'Partner with SRCA to create lasting work.' },
  };
  for (const [slug, want] of Object.entries(expected)) {
    const res = await get(`/get-involved/${slug}`);
    assert.equal(res.status, 200, slug);
    const html = await res.text();
    assert.ok(html.includes(want.heading), `${slug} heading`);
    assert.match(html, new RegExp(`action="/get-involved/${slug}"`), `${slug} form posts to its own path`);
    assert.match(html, new RegExp(`name="supportType" value="${want.supportType}"`), `${slug} support type`);
    assert.match(html, new RegExp(`data-support-fields="${want.supportType}"\\s*>`), `${slug} fields visible`);
    if (want.partnershipType) {
      assert.match(html, new RegExp(`value="${want.partnershipType}" selected`), `${slug} partnership type`);
    }
    assert.match(html, /aria-current="page"/, `${slug} marks Donate / Get Involved as current`);
  }
});

test('path form errors re-render on the same path, and the path decides the type', async () => {
  const res = await post('/get-involved/universities', { supportType: 'equipment', name: 'Sam' });
  assert.equal(res.status, 422);
  const html = await res.text();
  assert.ok(html.includes('Bring your skills and research'), 'stays on the universities page');
  assert.ok(html.includes('id="error-summary"'));
  assert.match(html, /name="supportType" value="partnership"/, 'tampered supportType is ignored');
});

test('valid path inquiry is stored with its type and source', async () => {
  const res = await post('/get-involved/universities', {
    supportType: 'financial', // ignored: the path sets partnership
    partnershipType: 'university',
    name: 'Dr. Example',
    email: 'faculty@example.edu',
    organization: 'Example University',
    message: 'Our students could run a skills workshop.',
    consent: 'yes',
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/get-involved/thank-you?type=partnership');

  const saved = (await inquiries.listInquiries()).at(-1);
  assert.equal(saved.inquiryType, 'partnership');
  assert.equal(saved.partnershipType, 'university');
  assert.equal(saved.source, 'get-involved/universities');
  assert.equal(saved.organization, 'Example University');
});

test('unknown get-involved paths return 404', async () => {
  assert.equal((await get('/get-involved/robots')).status, 404);
  assert.equal((await post('/get-involved/robots', { name: 'x' })).status, 404);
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

test('impact page has Our work and Our businesses with profile fields', async () => {
  const html = await (await get('/impact')).text();
  assert.ok(html.includes('Our work'));
  for (const slug of ['education', 'basic-needs', 'job-creation']) {
    assert.ok(html.includes(`href="/impact/${slug}"`), `links to ${slug} page`);
  }
  for (const field of ['What it does', 'People employed', 'Start date', 'Progress toward self-sustaining']) {
    assert.ok(html.includes(field), `business field: ${field}`);
  }
});

test('each pillar has its own page with all five sections', async () => {
  for (const slug of ['education', 'basic-needs', 'job-creation']) {
    const res = await get(`/impact/${slug}`);
    assert.equal(res.status, 200, slug);
    const html = await res.text();
    for (const section of ['Goals', 'Projects', 'Photos', 'Success stories', 'Results']) {
      assert.ok(html.includes(`>${section}</h2>`), `${slug}: ${section}`);
    }
    assert.match(html, /href="\/impact" aria-current="page"/, `${slug}: menu marks Our Impact`);
  }
  assert.equal((await get('/impact/not-a-pillar')).status, 404);
});

test('contact page shows SRCA contact details as links', async () => {
  const html = await (await get('/contact')).text();
  assert.ok(html.includes('href="mailto:solomonriseandcare@gmail.com"'));
  assert.ok(html.includes('href="tel:+6777150132"'));
  assert.ok(html.includes('Kukum Highway, Honiara'));
});
