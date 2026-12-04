// Field worker workspace ("My work"), designed for phones.
//
// Records are made and kept on the phone first (IndexedDB, see
// public/js/work/), then stored in PostgreSQL when there is a connection.

const path = require('node:path');
const express = require('express');
const records = require('../data/work-records');
const options = require('../data/work-options');
const content = require('../data/content');
const staff = require('../data/staff');
const { loadStaff, requireStaff } = require('../lib/staff-session');
const { flashFromQuery } = require('../lib/staff-flash');
const { can } = require('../lib/permissions');

const router = express.Router();

// ------------------------------------------- Installable app (no sign-in)

// The service worker controls /work pages only (not the public site or the
// office). It holds no personal data, so it needs no sign-in, and browsers
// must re-check it on every visit so updates arrive.
router.get('/work/sw.js', (req, res) => {
  res.set({ 'Service-Worker-Allowed': '/work', 'Cache-Control': 'no-cache' });
  res.sendFile(path.join(__dirname, '..', 'public', 'js', 'work', 'sw.js'));
});

router.get('/work/manifest.webmanifest', (req, res) => {
  res.type('application/manifest+json').set('Cache-Control', 'no-cache').send(JSON.stringify({
    id: '/work',
    name: 'SR&C Field Work',
    short_name: 'SR&C Work',
    description: 'Record your field work for SR&C, even without internet.',
    start_url: '/work',
    scope: '/work',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: '#28533d',
    background_color: '#f8eedb',
    icons: [
      { src: '/img/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/img/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/img/app-icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }));
});

router.use('/work', loadStaff, flashFromQuery);

const page = (res, view, data) => res.render(`staff/work/${view}`, { staffMode: 'work', ...data });

/** Record types this worker is assigned to. */
const kindsFor = (user) => options.recordKinds.filter((kind) => user.assignedKinds.includes(kind.value));

/** Everything the phone app script needs, embedded as JSON in the page. */
async function appConfig(user) {
  const serverRecords = await records.recordsForWorker(user.id);
  const suggestions = (key) => [...new Set(serverRecords.map((record) => record.details[key]).filter((value) => typeof value === 'string' && value))].sort();
  return {
    workerId: user.id,
    workerName: user.name,
    kinds: kindsFor(user),
    kindLabels: Object.fromEntries(options.recordKinds.map((kind) => [kind.value, kind.label])),
    schools: suggestions('school'),
    students: suggestions('student'),
    communities: [...new Set(serverRecords.map((record) => record.community).filter(Boolean))].sort(),
    businesses: suggestions('business'),
    waterStages: options.waterStages,
    visitNeeds: options.visitNeeds,
    currencies: options.currencies,
    today: new Date().toISOString().slice(0, 10),
    serverRecords,
    serverTime: new Date().toISOString(),
  };
}

router.get('/work', requireStaff('work.use'), async (req, res) => {
  page(res, 'home', { pageTitle: 'My work', config: await appConfig(req.staffUser), pageScripts: ['/js/work/home.js'] });
});

router.get('/work/new', requireStaff('work.use'), async (req, res) => {
  const config = await appConfig(req.staffUser);
  page(res, 'record-form', { pageTitle: 'Add work record', config, kinds: config.kinds, pageScripts: ['/js/work/record-form.js'] });
});

router.get('/work/records', requireStaff('work.use'), async (req, res) => {
  page(res, 'records', { pageTitle: 'My records', config: await appConfig(req.staffUser), pageScripts: ['/js/work/records.js'] });
});

router.get('/work/records/:id', requireStaff('work.use'), async (req, res) => {
  page(res, 'record', { pageTitle: 'Record', recordId: req.params.id, config: await appConfig(req.staffUser), pageScripts: ['/js/work/record.js'] });
});

router.get('/work/help', requireStaff('work.use'), (req, res) => {
  page(res, 'help', { pageTitle: 'Help', contactDetails: content.contactDetails });
});

// ------------------------------------------------- Database sync API

/** API version of requireStaff: JSON errors instead of redirects. */
function requireWorkerApi(req, res, next) {
  if (!req.staffUser) return res.status(401).json({ error: 'signed-out', message: 'Sign in again to send your records.' });
  if (!can(req.staffUser, 'work.use')) return res.status(403).json({ error: 'forbidden' });
  next();
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Basic checks on a record sent from a phone. The phone checks the same
 * things first, so workers see these messages before sending.
 */
function recordProblems(user, body) {
  const problems = [];
  if (!UUID.test(body.id || '') || !UUID.test(body.revision || '')) problems.push('Record id or revision is missing.');
  if (!Number.isSafeInteger(body.baseVersion) || body.baseVersion < 0) problems.push('Invalid record version.');
  if (!kindsFor(user).some((kind) => kind.value === body.kind)) problems.push('This record type isn’t assigned to you.');
  if (!ISO_DATE.test(body.occurredOn || '')) problems.push('Enter the date.');
  else if (!Number.isFinite(Date.parse(body.occurredOn)) || new Date(body.occurredOn).toISOString().slice(0, 10) !== body.occurredOn) problems.push('Enter a valid date.');
  else if (body.occurredOn > new Date(Date.now() + 86400000).toISOString().slice(0, 10)) problems.push('This date is in the future. Check the date.');
  const details = body.details || {};
  if (typeof details !== 'object' || Array.isArray(details)) problems.push('Enter valid record details.');
  if (typeof body.community !== 'string' || body.community.length > 200) problems.push('Enter a community name of up to 200 characters.');
  if (body.location != null && (typeof body.location !== 'object' || !Number.isFinite(body.location.lat) || Math.abs(body.location.lat) > 90 || !Number.isFinite(body.location.lon) || Math.abs(body.location.lon) > 180 || (body.location.accuracy != null && (!Number.isFinite(body.location.accuracy) || body.location.accuracy < 0)))) problems.push('Enter a valid location.');
  if (!Array.isArray(body.photoIds) || body.photoIds.length > 3 || body.photoIds.some((id) => typeof id !== 'string' || !UUID.test(id)) || new Set(body.photoIds).size !== body.photoIds.length || body.photosExpected !== body.photoIds.length) problems.push('Choose up to three photos.');
  const present = (value) => typeof value === 'string' && value.trim().length > 0;
  // A number typed on the phone: a number, or digits as text (commas allowed).
  const amount = (value) => (typeof value === 'number' || present(value)) && Number.isFinite(Number(String(value).replace(/,/g, '')))
    ? Number(String(value).replace(/,/g, '')) : null;
  if (body.kind === 'school_payment') {
    if (!present(details.student) || !present(details.school)) problems.push('Enter the student and school.');
    if (!Number.isFinite(Number(details.amount)) || !(Number(details.amount) > 0)) problems.push('Enter the amount paid.');
    if (!options.currencies.includes(details.currency)) problems.push('Choose a valid currency.');
    if (!body.photosExpected) problems.push('Add a photo of the receipt.');
  }
  if (['home_visit', 'water_station'].includes(body.kind) && !present(details.household)) problems.push('Enter the family or household.');
  if (body.kind === 'water_station' && !options.waterStages.includes(details.stage)) problems.push('Choose a valid work stage.');
  if (body.kind === 'water_station' && !(/^\d{1,3}$/.test(String(details.peopleServed ?? '')) && Number(details.peopleServed) >= 1)) problems.push('Enter how many people will use the water station.');
  if (body.kind === 'business_update' && (!present(details.business) || !/^\d{1,4}$/.test(String(details.employees ?? '')))) problems.push('Enter the business and number of employees.');
  if (body.kind === 'business_update' && (amount(details.sales) === null || amount(details.sales) < 0)) problems.push('Enter this month’s sales (0 if there were none).');
  if (!body.location && !String(body.community || '').trim()) problems.push('We could not find your location. Add the community name.');
  if (JSON.stringify(details).length > 5000) problems.push('This record is too long.');
  return problems;
}

// Keep the old URLs as aliases so installed apps can finish sending queued work.
router.get(['/work/api/records', '/work/demo-api/records'], requireWorkerApi, async (req, res) => {
  await staff.recordPhoneContact(req.staffUser.id);
  res.set('Cache-Control', 'private, no-store');
  res.json({ records: await records.recordsForWorker(req.staffUser.id), deletedIds: await records.deletedIdsForWorker(req.staffUser.id), serverTime: new Date().toISOString(), storage: 'postgresql' });
});

router.post(['/work/api/records', '/work/demo-api/records'], express.json({ limit: '50kb' }), requireWorkerApi, async (req, res) => {
  await staff.recordPhoneContact(req.staffUser.id);
  const problems = recordProblems(req.staffUser, req.body || {});
  if (problems.length) return res.status(422).json({ error: 'invalid', problems });
  const outcome = await records.receiveRecordFromPhone(req.staffUser.id, req.body);
  const status = { created: 201, updated: 200, duplicate: 200, conflict: 409, forbidden: 403, invalid: 422, deleted: 410 }[outcome.result] || 500;
  res.status(status).json(outcome);
});

// Photos arrive as the compressed JPEG itself (no base64, so about a quarter
// less data), one request per photo, at a URL that includes the photo's own
// id: sending it again is a retry, never a second copy.
const MAX_PHOTO_BYTES = 1_200_000; // phones send about 150–900 KB
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jpegBody = express.raw({ type: 'image/jpeg', limit: MAX_PHOTO_BYTES });
const readJpeg = (req, res, next) =>
  jpegBody(req, res, (err) => (err ? res.status(err.status === 413 ? 413 : 400).json({ error: 'invalid-photo' }) : next()));

/** Who/what the photo shows, sent in a header as URL-encoded JSON. */
function photoInfo(header) {
  try {
    const info = JSON.parse(decodeURIComponent(header || '{}'));
    return info && typeof info === 'object' ? info : {};
  } catch {
    return {};
  }
}

router.put(['/work/api/records/:id/photos/:photoId', '/work/demo-api/records/:id/photos/:photoId'], requireWorkerApi, readJpeg, async (req, res) => {
  const bytes = Buffer.isBuffer(req.body) ? req.body : null;
  const isJpeg = bytes && bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!UUID.test(req.params.photoId) || !isJpeg) return res.status(422).json({ error: 'invalid-photo' });
  const info = photoInfo(req.get('X-Photo-Info'));
  const outcome = await records.receivePhotoFromPhone(req.staffUser.id, req.params.id, {
    id: req.params.photoId,
    kind: info.kind === 'receipt' ? 'receipt' : 'photo',
    bytes,
    showsPerson: info.showsPerson === true,
    subjectIsChild: info.subjectIsChild === true,
    consentGiven: info.consentGiven === true,
    consentBy: typeof info.consentBy === 'string' ? info.consentBy.slice(0, 120) : null,
  });
  const status = { created: 201, duplicate: 200, 'not-found': 404, forbidden: 403, invalid: 422 }[outcome.result] || 500;
  res.status(status).json(outcome);
});

module.exports = router;
