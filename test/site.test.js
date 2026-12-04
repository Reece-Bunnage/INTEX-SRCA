const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { resetDatabase, closeDatabase, query } = require('./helpers/db');
const app = require('../app');
const supporters = require('../data/supporters');
const impact = require('../data/impact');
const { photos } = require('../data/photos');
const projectBoard = require('../data/university-projects');

let server;
let baseUrl;

before(async () => {
  await resetDatabase();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  await closeDatabase();
});

/** The inquiry saved most recently, as the office sees it. */
async function latestInquiry() {
  const [{ id }] = await query('SELECT max(inquiry_id)::int AS id FROM inquiry');
  return supporters.getInquiry(id);
}

const get = (path) => fetch(baseUrl + path, { redirect: 'manual' });
const html = async (path) => (await get(path)).text();
// Sends arrays as repeated fields (pillars=a&pillars=b), like a real form.
const post = (path, fields) => {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) {
    for (const item of [].concat(value)) body.append(key, item);
  }
  return fetch(baseUrl + path, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
};

// A complete, valid inquiry; tests override fields as needed.
const validInquiry = (overrides = {}) => ({
  inquiryType: 'donor',
  name: 'Alex Example',
  email: 'alex@example.org',
  country: 'United States',
  region: 'Utah',
  pillars: 'education',
  supportType: 'financial',
  givingRange: '100-499',
  message: 'I would like to support school fees.',
  consent: 'yes',
  ...overrides,
});

// ------------------------------------------------------------------ Pages

test('fingerprinted CSS and JS are cached for a year; other files are re-checked; images for a day', async () => {
  const page = await html('/');
  const links = [...page.matchAll(/(?:href|src)="(\/(?:css|js|vendor)\/[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  assert.ok(links.length >= 4);
  for (const link of links) {
    assert.match(link, /\?v=[\w-]{10}$/, `${link} carries the fingerprint`);
    assert.equal((await get(link)).headers.get('cache-control'), 'public, max-age=31536000, immutable', link);
  }
  assert.equal((await get('/js/work/store.js')).headers.get('cache-control'), 'public, max-age=0', 'imported modules are re-checked');
  assert.equal((await get('/css/site.css?v=old-version')).headers.get('cache-control'), 'public, max-age=0', 'an old fingerprint is not kept');
  assert.equal((await get('/img/favicon.svg')).headers.get('cache-control'), 'public, max-age=86400');
});

test('every public page renders with the shared header and grouped menu', async () => {
  const pages = [
    '/', '/about', '/our-work', '/our-work/education', '/our-work/basic-needs', '/our-work/job-creation',
    '/get-involved', '/get-involved?type=donor&support=financial', '/get-involved/universities',
    '/get-involved?type=business&support=partnership', '/university-projects',
    '/accountability', '/contact', '/privacy',
  ];
  for (const path of pages) {
    const res = await get(path);
    assert.equal(res.status, 200, path);
    const page = await res.text();
    assert.match(page, /class="btn btn-primary site-header__donate"[^>]*>Get Involved</, `${path} header button`);
    assert.ok(!page.includes('Donate / Get Involved'), `${path} uses the new name`);
    assert.ok(page.includes('>About SR&amp;C<') && page.includes('>Accountability<'), `${path} grouped menu`);
    assert.ok(page.includes('href="/privacy"'), `${path} links the privacy policy`);
  }
});

test('the menu and footer mark the current page', async () => {
  const page = await html('/our-work/education');
  assert.match(page, /href="\/our-work"[^>]*aria-current="page"/);
});

test('home shows the interactive map, headline results and the About SR&C group', async () => {
  const page = await html('/');
  assert.ok(page.includes('data-impact-map'), 'interactive map');
  for (const place of impact.getPlaces()) {
    assert.ok(page.includes(`data-place="${place.slug}"`), `marker for ${place.slug}`);
  }
  assert.ok(page.includes('As of 30 November 2026'), 'as-of date of SR&C’s November 2026 totals: the end of that month');
  assert.ok(page.includes('From SR&amp;C’s approved program reports'), 'source of the results');
  const strip = page.slice(page.indexOf('class="results-strip"'), page.indexOf('results-strip__meta'));
  assert.ok(!strip.includes('Demo data'), 'real results are not labelled as demo');
  for (const href of ['/about', '/our-work/education']) {
    assert.ok(page.includes(`href="${href}"`), `home links to ${href}`);
  }
  assert.ok(!page.includes('Find the path that fits you.'), 'Get Involved panel removed from home');
  assert.ok(page.includes('From sad &amp; sunken<br>to <span class="story__script">happy home</span>'), 'real success story');
  assert.ok(page.includes('home-repair-before-640.jpg') && page.includes('home-repair-after-640.jpg'), 'before and after photos');
  assert.ok(!page.includes('Demo story'), 'home story is not fictional');
  assert.ok(page.includes('Our mission:'), 'mission');
});

// ------------------------------------------------- Results and photos

test('headline results have no historical fallback without approved field entries', () => {
  const results = impact.getHeadlineResults();
  assert.deepEqual(results.stats.map((stat) => stat.value), [0, 0, 0]);
  assert.equal(results.asOf, null);
  assert.match(results.stats[1].note, /serving 0 people/);
  const businesses = impact.getBusinesses();
  assert.equal(businesses.reduce((sum, b) => sum + b.employees, 0), 0, 'pilots have not opened: no business reports yet');
  assert.deepEqual(impact.toMapPosition({ lat: -9.43, lon: 159.95 }), { x: 59.9, y: 62.6 }, 'Honiara on the map');
});

test('map markers near the same spot are spread so none overlap', () => {
  const places = impact.getPlaces();
  for (const [i, a] of places.entries()) {
    for (const b of places.slice(i + 1)) {
      const gap = Math.hypot((a.position.x - b.position.x) * 7.6, (a.position.y - b.position.y) * 5);
      assert.ok(gap >= 44, `${a.slug} and ${b.slug} are ${gap.toFixed(0)} map units apart`);
    }
  }
  assert.ok(places.every((place) => !place.isDemo), 'all places are real');
});

test('business profiles show employees, start date and progress toward self-sustaining', async () => {
  const page = await html('/our-work');
  assert.ok(page.includes('id="our-businesses"'), 'businesses section on Our Work');
  assert.ok(page.includes('id="business-cafe-shave-ice"'));
  assert.ok(page.includes('Not yet open'), 'start date shows the pilot has not opened');
  assert.match(page, /aria-valuenow="0"/, 'self-sustaining progress');
});

test('SR&C’s real business pilots are not labelled as demo data', async () => {
  const pilot = impact.getPlaces().find((place) => place.slug === 'cafe-shave-ice');
  assert.equal(pilot.isDemo, false);
  assert.equal(pilot.result, 'Not yet open · planned 6-month pilot', 'status instead of 0 employees');

  const home = await html('/');
  const mapData = JSON.parse(home.match(/data-map-places>([\s\S]*?)<\/script>/)[1]);
  assert.equal(mapData.find((place) => place.slug === 'cafe-shave-ice')?.isDemo, false, 'no demo tag on the pilot');
  assert.equal((await get('/impact')).headers.get('location'), '/#impact-map', 'old Impact Map address goes to the home map');
  assert.ok(home.includes('/our-work/education'), 'home keeps the three pillar cards');
  assert.ok(!home.includes('class="link-tile"'), 'About / Our businesses / Impact map boxes removed from home');
});

test('photo slots show their photo, or a labelled placeholder when empty', async () => {
  const { slots } = require('../data/photos');
  assert.ok((await html('/')).includes('/img/photos/village-waterfront-640.jpg'), 'hero photo');

  const original = slots['home-hero'].photo;
  slots['home-hero'].photo = null;
  try {
    const home = await html('/');
    assert.ok(home.includes('Photo to be added'), 'hero placeholder');
    assert.ok(home.includes('a community scene'), 'placeholder says what fits');
  } finally {
    slots['home-hero'].photo = original;
  }
});

test('About and Accountability use SRCA’s own documents', async () => {
  const about = await html('/about');
  for (const text of ['Corey and Janis Lindley', 'Our values', 'Three pillars of support',
    'Faith in action', 'The Church of Jesus Christ of Latter-day Saints', 'founders-wash-station', 'office-team']) {
    assert.ok(about.includes(text), `About shows: ${text}`);
  }
  for (const removed of ['Key milestones to be added', 'Committee members to be added']) {
    assert.ok(!about.includes(removed), `no placeholder: ${removed}`);
  }
  const accountability = await html('/accountability');
  assert.ok(accountability.includes('monthly reports submitted to donors and authorities'));
  assert.ok(accountability.includes('CT 134 of 2026'), 'legal status');
  assert.ok(accountability.includes('Funded mainly by Orchard Charities'), 'funding from the BYU presentation');
  assert.ok(accountability.includes('How SR&amp;C is run') && accountability.includes('Relief Society sisters'));
  assert.ok(accountability.includes('What comes next'));
  assert.ok(!accountability.includes('Demo data'), 'no demo spending chart');
  for (const drafted of ['ai-mockup', 'How results are checked', 'Trust deed', 'Conflict of interest policy', 'Annual reports', 'donate a phone']) {
    assert.ok(!accountability.includes(drafted), `AI-drafted content removed: ${drafted}`);
  }
});

test('photos appear only while their consent is approved', async () => {
  assert.ok((await html('/about')).includes('/img/photos/office-team-640.jpg'), 'approved photo shown');

  await query("UPDATE site_photo SET withdrawn_at = now() WHERE photo_key = 'office-team'");
  try {
    const page = await html('/about');
    assert.ok(!page.includes('office-team'), 'withdrawn photo removed');
    assert.ok(page.includes('Photo to be added'), 'replaced by a placeholder');
  } finally {
    await query("UPDATE site_photo SET withdrawn_at = NULL WHERE photo_key = 'office-team'");
  }
});

test('a photo showing children appears only with guardian consent', async () => {
  await query("UPDATE site_photo SET includes_children = true, guardian_consent = false WHERE photo_key = 'office-team'");
  try {
    assert.ok(!(await html('/about')).includes('office-team'), 'hidden without guardian consent');
    await query("UPDATE site_photo SET guardian_consent = true WHERE photo_key = 'office-team'");
    assert.ok((await html('/about')).includes('office-team'), 'shown with guardian consent');
  } finally {
    await query("UPDATE site_photo SET includes_children = false, guardian_consent = false WHERE photo_key = 'office-team'");
  }
});

test('every published photo file is registered, and any showing children has guardian consent', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..', 'public', 'img', 'photos');
  for (const file of fs.readdirSync(dir)) {
    const name = file.replace(/-\d+\.jpg$/, '');
    assert.ok(photos[name], `${file} is in the photo register`);
    if (photos[name].includesChildren) {
      assert.equal(photos[name].consent.guardianConsent, true, `${file} shows children: guardian consent recorded`);
    }
  }
});

test('pillar pages show approved pillar photos, including ones shared with another pillar', async () => {
  const basicNeeds = await html('/our-work/basic-needs');
  assert.ok(basicNeeds.includes('/img/photos/home-repair-before-640.jpg'), 'before photo');
  assert.ok(basicNeeds.includes('/img/photos/home-repair-after-1280.jpg 960w'), 'real width in srcset');

  const education = await html('/our-work/education');
  assert.ok(education.includes('/img/photos/children-boat-beach-640.jpg'), 'education gallery photo');
  assert.ok(education.includes('/img/photos/classroom-blocks-640.jpg'), 'header uses the Our Work card photo');
  assert.equal((education.match(/>Photo to be added</g) || []).length, 0, 'no empty photo slots');
});

// ------------------------------------------------------------ Inquiries

test('legacy donor and business pages redirect to the current prefilled inquiry form', async () => {
  for (const [slug, type, support] of [['donors', 'donor', 'financial'], ['businesses', 'business', 'partnership']]) {
    const res = await get(`/get-involved/${slug}`);
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('location'), `/get-involved?type=${type}&support=${support}#inquiry`);
    const page = await html(res.headers.get('location'));
    assert.match(page, /action="\/get-involved"/);
    assert.ok(page.includes(`<option value="${type}" selected>`), 'inquiry type pre-selected in the dropdown');
    assert.ok(page.includes(`<option value="${support}" selected>`));
    assert.match(page, /id="inquiry"/);
    assert.match(page, /data-show-when="inquiryType:university" hidden disabled/, 'university fields hidden');
    if (type === 'donor') assert.match(page, /data-show-when="supportType:financial"\s*>/, 'giving range shown when offering funds');
    const equipment = await get(`/get-involved/${slug}?support=equipment`);
    assert.equal(equipment.headers.get('location'), `/get-involved?type=${type}&support=equipment#inquiry`);
    const invalidSupport = await get(`/get-involved/${slug}?support=invalid`);
    assert.equal(invalidSupport.headers.get('location'), res.headers.get('location'));

    const invalidPost = await post(`/get-involved/${slug}`, { inquiryType: type, name: 'Kept Name' });
    assert.equal(invalidPost.status, 422);
    const errorsPage = await invalidPost.text();
    assert.match(errorsPage, /action="\/get-involved"/);
    assert.match(errorsPage, /id="f-name"[^>]*value="Kept Name"/);
    const saved = await post(`/get-involved/${slug}`, validInquiry({ inquiryType: type, supportType: support, organization: 'Example Company', role: 'Owner' }));
    assert.equal(saved.status, 303, 'previously opened forms can still submit');
    assert.equal((await latestInquiry()).sourcePage, `/get-involved/${slug}`);
  }
});

test('university inquiry page retains its form and university fields', async () => {
  const res = await get('/get-involved/universities');
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /action="\/get-involved\/universities"/);
  assert.match(page, /<option value="university" selected>/);
  assert.match(page, /data-show-when="inquiryType:university"\s*>/, 'university fields shown');
  assert.match(page, /id="f-program"/);
  assert.match(page, /data-show-when="supportType:financial" hidden disabled/, 'giving range hidden for a partnership');
});

test('other ways in pre-fill the general form from the link', async () => {
  const page = await html('/get-involved?type=funder&support=financial');
  assert.match(page, /<option value="funder" selected>/);
  assert.match(page, /<option value="financial" selected>/);
});

test('the inquiry form requires the spec’s fields and keeps what was typed', async () => {
  const res = await post('/get-involved', { name: 'Sam', email: 'not-an-email' });
  assert.equal(res.status, 422);
  const page = await res.text();
  for (const message of [
    'Choose who you’re getting in touch as.',
    'Enter an email address like name@example.com.',
    'Choose your country.',
    'Choose at least one area, or “Not sure yet”.',
    'Choose the kind of support you have in mind.',
    'Write a short message so we know how to help.',
    'Tick this box so we have permission to reply to you.',
  ]) {
    assert.ok(page.includes(message), message);
  }
  assert.match(page, /id="f-name"[^>]*value="Sam"/);
  assert.match(page, /id="f-phone"/, 'optional phone field');
  assert.match(page, /id="f-role"/, 'role field');
});

test('country and state are saved together, and organization and role are required for organizations', async () => {
  await post('/get-involved', validInquiry({ phone: '+1 801 555 0100' }));
  const saved = await latestInquiry();
  assert.equal(saved.contact.country, 'Utah, United States');
  assert.equal(saved.contact.phone, '+1 801 555 0100');

  const funder = await (await post('/get-involved', validInquiry({ inquiryType: 'funder' }))).text();
  assert.ok(funder.includes('Enter your organization’s name.') && funder.includes('Enter your role at the organization.'));
  const badCountry = await (await post('/get-involved', validInquiry({ country: 'Atlantis' }))).text();
  assert.ok(badCountry.includes('Choose your country from the list.'));
});

test('conditional fields follow inquiry identity and the chosen way to help', async () => {
  const university = await (await post('/get-involved', validInquiry({ inquiryType: 'university' }))).text();
  assert.ok(university.includes('Enter your university.'));
  assert.ok(university.includes('Enter your program or department.'));

  const business = await (await post('/get-involved', validInquiry({ inquiryType: 'business' }))).text();
  assert.ok(business.includes('Enter your organization’s name.'));

  const equipment = await (await post('/get-involved', validInquiry({ supportType: 'equipment' }))).text();
  assert.ok(equipment.includes('Describe the phone or equipment you would like to donate.'));

  for (const inquiryType of ['donor', 'funder', 'university', 'business', 'volunteer', 'other']) {
    const noRange = await (await post('/get-involved', validInquiry({ inquiryType, organization: 'Org', role: 'Director', university: 'Example University', program: 'Engineering', givingRange: '' }))).text();
    assert.ok(noRange.includes('Choose a giving range, or “Prefer to discuss”.'), `${inquiryType}: giving range required`);
  }
  const volunteer = await post('/get-involved', validInquiry({ inquiryType: 'volunteer', supportType: 'skills', givingRange: '' }));
  assert.equal(volunteer.status, 303, 'no giving range needed for volunteers');
});

test('required inquiry fields are marked required', async () => {
  const page = await html('/get-involved');
  for (const id of ['f-inquiryType', 'f-supportType', 'f-givingRange', 'f-name', 'f-email', 'f-country', 'f-message', 'f-consent']) {
    assert.match(page, new RegExp(`id="${id}"[^>]*\\brequired\\b`), `${id} is required`);
  }
  for (const id of ['f-phone', 'f-region']) {
    assert.doesNotMatch(page, new RegExp(`id="${id}"[^>]*\\brequired\\b`), `${id} is optional`);
  }
  assert.match(page, /id="f-organization"[^>]*data-required-when="inquiryType:funder,business,university"/);
});

test('a valid path inquiry is stored with its fields and source page', async () => {
  const res = await post('/get-involved/universities', validInquiry({
    inquiryType: 'university',
    university: 'Example University',
    organization: 'Example University',
    role: 'Student team lead',
    program: 'Information Systems',
    supportType: 'partnership',
    pillars: ['education', 'job-creation'],
    sourcePage: '/somewhere-else', // ignored: the route decides the source
  }));
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/get-involved/thank-you?support=partnership');

  const saved = await latestInquiry();
  assert.equal(saved.sourcePage, '/get-involved/universities');
  assert.equal(saved.inquiryType, 'university');
  assert.equal(saved.university, 'Example University');
  assert.equal(saved.givingRange, null, 'no giving range for a partnership');
  assert.deepEqual(saved.pillars, ['education', 'job-creation']);
  assert.equal(saved.status, 'New');
});

test('Contact shows only contact details, no form', async () => {
  const page = await html('/contact');
  assert.ok(page.includes('Contact details'));
  assert.ok(!page.includes('data-inquiry-form'), 'no inquiry form');
  assert.equal((await post('/contact', validInquiry())).status, 404, 'the page no longer accepts form posts');
});

test('user input is escaped when re-rendered', async () => {
  const page = await (await post('/get-involved', { name: '<script>alert(1)</script>' })).text();
  assert.ok(!page.includes('<script>alert(1)</script>'));
  assert.ok(page.includes('&lt;script&gt;'));
});

// ------------------------------------------------- University Project Board

test('old project board addresses forward to the challenge', async () => {
  for (const path of ['/university-projects/water-station-repair-reports', '/university-projects/anyone-anywhere-challenge',
    '/university-projects/submitted']) {
    const res = await get(path);
    assert.equal(res.status, 301, path);
    assert.equal(res.headers.get('location'), '/university-projects');
  }
});

// ------------------------------------------------------------- Routing

test('unknown pages and slugs return a friendly 404', async () => {
  for (const path of ['/nope', '/our-work/robots', '/get-involved/robots', '/university-projects/robots']) {
    const res = await get(path);
    assert.equal(res.status, 404, path);
  }
  assert.equal((await post('/get-involved/robots', { name: 'x' })).status, 404);
});

test('/donate redirects to /get-involved', async () => {
  const res = await get('/donate');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/get-involved');
});

// Our Work holds the pillars and the business profiles on one page.
test('Our Work links each pillar, and business profiles use the brief’s fields', async () => {
  const work = await html('/our-work');
  for (const slug of ['education', 'basic-needs', 'job-creation']) {
    assert.ok(work.includes(`href="/our-work/${slug}"`), `links to ${slug} page`);
  }
  const businesses = work;
  for (const field of ['What it does', 'People employed', 'Start date', 'Progress toward self-sustaining']) {
    assert.ok(businesses.includes(field), `business field: ${field}`);
  }
});

test('pillar pages show real success stories, not fictional ones', async () => {
  const titles = {
    education: '977 children in school this year.',
    'basic-needs': 'Safe water and sanitation at 105 homes.',
    'job-creation': 'A job first, then a business.',
  };
  for (const [slug, title] of Object.entries(titles)) {
    const page = await html(`/our-work/${slug}`);
    assert.ok(page.includes(title), `${slug}: real story`);
    assert.ok(!page.includes('Demo stories'), `${slug}: no fictional stories`);
    assert.ok(page.includes('From SR&amp;C’s Company Profile'), `${slug}: story source shown`);
  }
});

test('figures in page copy and stories are filled in, never shown as placeholders', async () => {
  for (const path of ['/', '/about', '/our-work', '/accountability', '/our-work/education', '/our-work/basic-needs', '/our-work/job-creation']) {
    assert.doesNotMatch(await html(path), /\{\{/, `${path}: no {{placeholder}} left`);
  }
  assert.ok((await html('/our-work/basic-needs')).includes('together they give 450 people safe water'), 'story quotes the results');
});

test('each pillar has its own page with all five sections', async () => {
  for (const slug of ['education', 'basic-needs', 'job-creation']) {
    const res = await get(`/our-work/${slug}`);
    assert.equal(res.status, 200, slug);
    const page = await res.text();
    for (const section of ['Goals', 'Projects', 'Photos', 'Success stories', 'Results']) {
      assert.match(page, new RegExp(`>${section}</h2>`), `${slug}: ${section}`);
    }
    assert.match(page, /href="\/our-work" aria-current="page"/, `${slug}: menu marks Our Work`);
    assert.ok(page.includes('From the SR&amp;C Company Profile'), `${slug}: goals credited to the Company Profile`);
  }
  const education = await html('/our-work/education');
  assert.ok(education.includes('Tuition assistance'), 'Company Profile programs shown');
  // Abby's /impact/<pillar> links keep working.
  const moved = await get('/impact/education');
  assert.equal(moved.status, 301);
  assert.equal(moved.headers.get('location'), '/our-work/education');
  assert.equal((await get('/impact/not-a-pillar')).status, 404);
});

test('contact page shows SRCA contact details as links', async () => {
  const html = await (await get('/contact')).text();
  assert.ok(html.includes('href="mailto:solomonriseandcare@gmail.com"'));
  assert.ok(html.includes('href="tel:+6777150132"'));
  assert.ok(html.includes('Kukum Highway, Honiara'));
});

test('old Our Businesses address forwards to the section on Our Work', async () => {
  const res = await get('/our-businesses');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/our-work#our-businesses');
  const menu = await html('/');
  assert.ok(!menu.includes('>Our Businesses<'), 'no separate menu item');
});

test('privacy policy matches the site and marks what SR&C must review', async () => {
  const page = await html('/privacy');
  for (const fact of ['CT 134 of 2026', 'Google Fonts', 'OpenStreetMap', 'staff sign-in area uses cookies', 'does not take payments']) {
    assert.ok(page.includes(fact), `states: ${fact}`);
  }
  assert.ok(!page.includes('your country'), 'no fields the form no longer has');
  assert.ok((page.match(/class="placeholder-chip review-chip"/g) || []).length >= 7, 'review items marked');
});

test('Accountability explains that US volunteers, including the founders, are not paid', async () => {
  const page = await html('/accountability');
  assert.ok(page.includes('Who is paid'));
  assert.ok(page.includes('volunteer their time and are not paid'));
  assert.ok(page.includes('paid staff are its 110 local employees in the Solomon Islands'));
});

test('Basic human needs uses the wheelchair photo as its main picture', async () => {
  const page = await html('/our-work/basic-needs');
  const header = page.slice(page.indexOf('class="story__art'), page.indexOf('</figure>', page.indexOf('class="story__art')));
  assert.ok(header.includes('wheelchair-support-640.jpg'), 'main picture');
  assert.ok(page.includes('home-repair-after-640.jpg'), 'blue house stays in the gallery and story');
});

test('University Projects is the Anyone, Anywhere challenge, submitted by email', async () => {
  const page = await html('/university-projects');
  for (const text of ['right where they are', 'cheap phone with spotty data and power', 'Why it works there',
    'mail.google.com/mail/?view=cm', 'data-copy="solomonriseandcare@gmail.com"', 'as a PDF', 'Your pitch is reviewed', 'Progress reports at each milestone',
    'next stage of funding is released', 'More university projects are on the way']) {
    assert.ok(page.includes(text), `shows: ${text}`);
  }
  for (const gone of ['Use my email app', '<form', 'Orchard Charities', 'Winners announced', 'Prizes', 'Utah Jazz', 'Open problems']) {
    assert.ok(!page.includes(gone), `removed: ${gone}`);
  }
  assert.equal((await post('/university-projects', { teamName: 'Team A' })).status, 404, 'no form posts');
});

test('photo consent is stated once in the footer, not under each photo', async () => {
  for (const path of ['/', '/about', '/our-work', '/our-work/basic-needs']) {
    const page = await html(path);
    assert.ok(page.includes('All photos on this site are shared with consent.'), `${path}: footer note`);
    assert.ok(!page.includes('Shared with consent.'), `${path}: no per-photo note`);
  }
});

test('Contact links to the inquiry form, and Accountability credits Orchard Charities', async () => {
  const contact = await html('/contact');
  assert.ok(contact.includes('href="/get-involved#inquiry"'), 'Send a message link');
  const accountability = await html('/accountability');
  assert.ok(accountability.includes('Funded mainly by Orchard Charities'));
});

test('About describes the same three pillars as the rest of the site', async () => {
  const about = await html('/about');
  assert.ok(about.includes('Three pillars of support') && !about.includes('Four areas of support'));
  for (const pillar of ['Education', 'Basic human needs', 'Job creation']) assert.ok(about.includes(`>${pillar}</h3>`), pillar);
  const projects = await html('/university-projects');
  const visible = projects.slice(projects.indexOf('<main'), projects.indexOf('</main>'));
  assert.equal((visible.match(/Pitch a social impact startup/g) || []).length, 1, 'pitch summary appears once on the page');
});
