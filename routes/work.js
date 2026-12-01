// Field worker workspace ("My work"), designed for phones.
//
// Records are made and kept on the phone first (IndexedDB, see
// public/js/work/), then sent when there is a connection. The /work/demo-api
// endpoints stand in for the future backend API and keep records in the
// temporary demo state (data/office-demo.js), so the office prototype can
// check them.

const express = require('express');
const demo = require('../data/office-demo');
const mock = require('../data/mock/work-records');
const { loadStaff, requireStaff } = require('../lib/demo-session');
const { flashFromQuery } = require('../lib/staff-flash');
const { can } = require('../lib/permissions');

const router = express.Router();

router.use('/work', loadStaff, flashFromQuery);

const page = (res, view, data) => res.render(`staff/work/${view}`, { staffMode: 'work', ...data });

/** Record types this worker is assigned to. */
const kindsFor = (user) => mock.recordKinds.filter((kind) => user.assignedKinds.includes(kind.value));

/** Everything the phone app script needs, embedded as JSON in the page. */
function appConfig(user) {
  return {
    workerId: user.id,
    workerName: user.name,
    kinds: kindsFor(user),
    kindLabels: Object.fromEntries(mock.recordKinds.map((kind) => [kind.value, kind.label])),
    schools: mock.knownSchools,
    students: mock.knownStudents,
    communities: mock.knownCommunities,
    businesses: mock.knownBusinesses,
    waterStages: mock.waterStages,
    visitNeeds: mock.visitNeeds,
    currencies: mock.currencies,
    today: new Date().toISOString().slice(0, 10),
    // TODO: Load the worker's records from the backend API.
    serverRecords: demo.recordsForWorker(user.id),
    serverTime: new Date().toISOString(),
  };
}

router.get('/work', requireStaff('work.use'), (req, res) => {
  page(res, 'home', { pageTitle: 'My work', config: appConfig(req.staffUser), pageScripts: ['/js/work/home.js'] });
});

router.get('/work/new', requireStaff('work.use'), (req, res) => {
  const config = appConfig(req.staffUser);
  page(res, 'record-form', { pageTitle: 'Add work record', config, kinds: config.kinds, pageScripts: ['/js/work/record-form.js'] });
});

router.get('/work/records', requireStaff('work.use'), (req, res) => {
  page(res, 'records', { pageTitle: 'My records', config: appConfig(req.staffUser), pageScripts: ['/js/work/records.js'] });
});

router.get('/work/records/:id', requireStaff('work.use'), (req, res) => {
  page(res, 'record', { pageTitle: 'Record', recordId: req.params.id, config: appConfig(req.staffUser), pageScripts: ['/js/work/record.js'] });
});

router.get('/work/help', requireStaff('work.use'), (req, res) => {
  page(res, 'help', { pageTitle: 'Help' });
});

// ------------------------------------------------- Demo API (stand-in)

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
 * TODO: Full validation on the backend (types, lengths, allowed values).
 */
function recordProblems(user, body) {
  const problems = [];
  if (!kindsFor(user).some((kind) => kind.value === body.kind)) problems.push('This record type isn’t assigned to you.');
  if (!ISO_DATE.test(body.occurredOn || '')) problems.push('Enter the date.');
  else if (body.occurredOn > new Date(Date.now() + 86400000).toISOString().slice(0, 10)) problems.push('This date is in the future. Check the date.');
  const details = body.details || {};
  if (body.kind === 'school_payment' && !(Number(details.amount) > 0)) problems.push('Enter the amount paid.');
  if (!body.location && !String(body.community || '').trim()) problems.push('We could not find your location. Add the community name.');
  if (JSON.stringify(details).length > 5000) problems.push('This record is too long.');
  return problems;
}

router.get('/work/demo-api/records', requireWorkerApi, (req, res) => {
  // TODO: Load the worker's records from the backend API.
  res.json({ records: demo.recordsForWorker(req.staffUser.id), serverTime: new Date().toISOString() });
});

router.post('/work/demo-api/records', express.json({ limit: '50kb' }), requireWorkerApi, (req, res) => {
  const problems = recordProblems(req.staffUser, req.body || {});
  if (problems.length) return res.status(422).json({ error: 'invalid', problems });
  // TODO: Send records to the backend API.
  const outcome = demo.receiveRecordFromPhone(req.staffUser.id, req.body);
  const status = { created: 201, updated: 200, duplicate: 200, conflict: 409, forbidden: 403, invalid: 422 }[outcome.result] || 500;
  res.status(status).json(outcome);
});

const MAX_PHOTO_CHARS = 1_500_000; // about 1.1 MB once decoded; phones send about 150 KB

router.post('/work/demo-api/records/:id/photos', express.json({ limit: '2mb' }), requireWorkerApi, (req, res) => {
  const photo = req.body || {};
  if (typeof photo.id !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo.dataUrl || '') || photo.dataUrl.length > MAX_PHOTO_CHARS) {
    return res.status(422).json({ error: 'invalid-photo' });
  }
  // TODO: Upload evidence to private backend storage.
  const outcome = demo.receivePhotoFromPhone(req.staffUser.id, req.params.id, photo);
  const status = { created: 201, duplicate: 200, 'not-found': 404, forbidden: 403 }[outcome.result] || 500;
  res.status(status).json(outcome);
});

module.exports = router;
