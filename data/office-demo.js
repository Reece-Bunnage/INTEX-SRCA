/**
 * TEMPORARY IN-MEMORY STATE for the parts of the office that have no
 * database tables yet: field work records and their photos, the email outbox
 * (nothing is sent), withdrawal requests and site photo withdrawals.
 *
 * Staff accounts, the forms inbox and contacts, stories, consent and the
 * website editor are in PostgreSQL (data/staff.js, data/supporters.js,
 * data/stories.js, data/site-pages.js).
 *
 * Everything here is lost when the server restarts. Field records start with
 * FICTIONAL examples from data/mock/, credited to fictional workers by name.
 */

const content = require('./content');
const staff = require('./staff');
const mockStaff = require('./mock/staff');
const mockRecords = require('./mock/work-records');
const mockContent = require('./mock/content');

const clone = (value) => structuredClone(value);
const now = () => new Date().toISOString();

const mockNames = Object.fromEntries(mockStaff.staff.map((person) => [person.id, person.name]));

let state;

function resetDemo() {
  state = {
    // Example records name their fictional worker and checker instead of
    // pointing at a real staff account.
    records: clone(mockRecords.workRecords).map((record) => ({
      conflicts: [], ...record,
      workerId: null, demoWorkerName: mockNames[record.workerId] || null,
      reviewedBy: null, demoReviewerName: record.reviewedBy ? mockNames[record.reviewedBy] : null,
    })),
    withdrawalRequests: clone(mockContent.withdrawalRequests),
    emails: clone(mockContent.emails),
    activity: [],
    photoWithdrawals: {},
    nextId: 1000,
    startedAt: now(),
  };
}
resetDemo();

const nextId = () => state.nextId++;
const getStaff = (id) => (id ? staff.cachedStaff(id) : null);

// Built-in lookups, used by views to show familiar names instead of ids.
const optionLabel = (options, value) => options.find((option) => option.value === value)?.label || value || '—';
const pillarLabel = (slug) => optionLabel(content.pillarInterests, slug);
const kindLabel = (kind) => optionLabel(mockRecords.recordKinds, kind);

// ------------------------------------------------------------- Activity

/**
 * A plain-language history line ("Daniel M. assigned this to Grace T.").
 * TODO: Write these to the backend's audit log, with the signed-in user,
 * time and IP address recorded by the server.
 */
function logActivity(userId, entityType, entityId, summary) {
  state.activity.unshift({ id: nextId(), userId, entityType, entityId: String(entityId), summary, createdAt: now() });
}

const activityFor = (entityType, entityId) =>
  state.activity.filter((entry) => entry.entityType === entityType && entry.entityId === String(entityId)).map(withAuthor);

const recentActivity = (limit = 8) => state.activity.slice(0, limit).map(withAuthor);

function withAuthor(entry) {
  return { ...entry, authorName: getStaff(entry.userId)?.name || 'System' };
}

// --------------------------------------------------------------- Emails

/**
 * Records an email the system WOULD send. Nothing is sent.
 * TODO: Connect email acknowledgments and staff notifications. The backend
 * should queue the message, send it through the mail provider (for example
 * Amazon SES), retry failures and record delivery status here.
 */
function queueEmail({ to, subject, body, kind, relatedLabel, relatedHref }) {
  const email = { id: nextId(), to, subject, body, kind, relatedLabel, relatedHref, createdAt: now() };
  state.emails.unshift(email);
  return email;
}

const listEmails = () => state.emails.map((email) => ({ ...email }));

// ---------------------------------------------------------- Work records

const RECORD_STATUS = {
  submitted: { label: 'Waiting for a check', tone: 'info' },
  accepted: { label: 'Accepted', tone: 'success' },
  changes_requested: { label: 'Needs a change', tone: 'warning' },
};

/** "School payment — Lily P. (Year 4), Hillside Primary School" */
function recordTitle(record) {
  const d = record.details || {};
  const subject = {
    school_payment: [d.student, d.school],
    water_station: [d.household, record.community],
    home_visit: [d.household, record.community],
    business_update: [d.business],
  }[record.kind] || [];
  const detail = subject.filter(Boolean).join(', ');
  return detail ? `${kindLabel(record.kind)} — ${detail}` : kindLabel(record.kind);
}

function describeRecord(record) {
  return {
    ...record,
    title: recordTitle(record),
    kindLabel: kindLabel(record.kind),
    statusLabel: RECORD_STATUS[record.status].label,
    statusTone: RECORD_STATUS[record.status].tone,
    worker: getStaff(record.workerId) || (record.demoWorkerName ? { name: record.demoWorkerName, lastPhoneContact: null } : null),
    reviewer: getStaff(record.reviewedBy) || (record.demoReviewerName ? { name: record.demoReviewerName } : null),
    photosReceived: record.photos.length,
    openConflicts: record.conflicts.filter((conflict) => !conflict.resolvedAt),
    history: activityFor('record', record.id),
  };
}

// TODO: Load work records from the backend API.
function listRecords({ status, workerId } = {}) {
  return state.records
    .filter((record) => !status || record.status === status)
    .filter((record) => !workerId || record.workerId === Number(workerId))
    .map(describeRecord)
    .sort((a, b) => (status === 'submitted' ? a.sentAt.localeCompare(b.sentAt) : b.updatedAt.localeCompare(a.updatedAt)));
}

const getRecord = (id) => {
  const record = state.records.find((item) => item.id === id);
  return record ? describeRecord(record) : null;
};

/** The copy of a record a phone is allowed to see (its own records only). */
function phoneCopy(record) {
  const { id, kind, details, occurredOn, community, location, status, version, reviewNote, photos, photosExpected, sentAt, updatedAt } = record;
  return {
    id, kind, details, occurredOn, community, location, status, version, reviewNote, photosExpected, sentAt, updatedAt,
    title: recordTitle(record),
    photoIds: photos.map((photo) => photo.id),
    hasOpenConflict: record.conflicts.some((conflict) => !conflict.resolvedAt),
  };
}

/** The worker's own records. The route records that their phone made contact. */
function recordsForWorker(workerId) {
  return state.records.filter((record) => record.workerId === Number(workerId)).map(phoneCopy);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Receives a record sent from a phone. The phone makes the record's id, so
 * sending the same record twice never creates a duplicate. `baseVersion` is
 * the version the phone started editing from: if the office changed the
 * record since then, both copies are kept and the office decides.
 *
 * TODO: Send records to the backend API. The server must check the record
 * belongs to the signed-in worker, validate every field, and do this
 * create / update / conflict check inside a database transaction.
 */
function receiveRecordFromPhone(workerId, payload) {
  if (!UUID.test(payload.id || '')) return { result: 'invalid', message: 'Record id is missing.' };
  const fields = {
    kind: payload.kind,
    details: payload.details || {},
    occurredOn: payload.occurredOn,
    community: payload.community || null,
    location: payload.location || null,
    photosExpected: Number(payload.photosExpected) || 0,
  };
  const existing = state.records.find((record) => record.id === payload.id);

  if (!existing) {
    const record = { id: payload.id, workerId: Number(workerId), ...fields, status: 'submitted', version: 1, clientRevision: payload.revision, reviewNote: null, photos: [], conflicts: [], sentAt: now(), updatedAt: now() };
    state.records.push(record);
    logActivity(workerId, 'record', record.id, 'Sent from phone');
    return { result: 'created', record: phoneCopy(record) };
  }
  if (existing.workerId !== Number(workerId)) return { result: 'forbidden' };
  if (payload.revision && existing.clientRevision === payload.revision) {
    return { result: 'duplicate', record: phoneCopy(existing) }; // a retry of a save we already have
  }
  if (Number(payload.baseVersion) !== existing.version) {
    existing.conflicts.push({
      id: nextId(),
      baseVersion: Number(payload.baseVersion),
      serverVersion: existing.version,
      officeCopy: { details: clone(existing.details), occurredOn: existing.occurredOn, community: existing.community },
      phoneCopy: { details: clone(fields.details), occurredOn: fields.occurredOn, community: fields.community },
      createdAt: now(),
    });
    existing.clientRevision = payload.revision;
    logActivity(workerId, 'record', existing.id, 'Phone sent changes to an older version. Both copies kept for the office.');
    return { result: 'conflict', record: phoneCopy(existing) };
  }
  Object.assign(existing, fields, { version: existing.version + 1, clientRevision: payload.revision, status: 'submitted', reviewNote: null, sentAt: now(), updatedAt: now() });
  // Photos the worker removed or retook on the phone are dropped.
  if (Array.isArray(payload.photoIds)) existing.photos = existing.photos.filter((item) => payload.photoIds.includes(item.id));
  logActivity(workerId, 'record', existing.id, 'Changed on the phone and sent again');
  return { result: 'updated', record: phoneCopy(existing) };
}

/**
 * Receives one compressed photo for a record. Retries with the same photo id
 * are ignored.
 * TODO: Upload evidence to private backend storage (for example Amazon S3
 * with no public access), strip location metadata, and serve it only to
 * staff with permission to see evidence.
 */
function receivePhotoFromPhone(workerId, recordId, photo) {
  const record = state.records.find((item) => item.id === recordId);
  if (!record) return { result: 'not-found' };
  if (record.workerId !== Number(workerId)) return { result: 'forbidden' };
  if (record.photos.some((item) => item.id === photo.id)) return { result: 'duplicate' };
  record.photos.push({
    id: photo.id,
    kind: photo.kind === 'receipt' ? 'receipt' : 'photo',
    src: photo.dataUrl,
    showsPerson: Boolean(photo.showsPerson),
    subjectIsChild: Boolean(photo.subjectIsChild),
    consentGiven: Boolean(photo.consentGiven),
    consentBy: photo.consentBy || null,
    uploaded: true,
  });
  return { result: 'created' };
}

// TODO: Save review decisions through the backend; notify the worker's phone.
function acceptRecord(actorId, id) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return null;
  Object.assign(record, { status: 'accepted', reviewNote: null, reviewedBy: actorId, reviewedAt: now(), updatedAt: now() });
  logActivity(actorId, 'record', id, 'Accepted the record');
  return record;
}

function requestChange(actorId, id, note) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return null;
  Object.assign(record, { status: 'changes_requested', reviewNote: note, reviewedBy: actorId, reviewedAt: now(), updatedAt: now() });
  logActivity(actorId, 'record', id, `Asked for a change: “${note}”`);
  return record;
}

/** Office correction of a record's details (makes a new version). */
function correctRecord(actorId, id, details) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return null;
  record.details = { ...record.details, ...details };
  record.version += 1;
  record.updatedAt = now();
  logActivity(actorId, 'record', id, `Office corrected the details (now version ${record.version})`);
  return record;
}

function resolveConflict(actorId, recordId, conflictId, choice) {
  const record = state.records.find((item) => item.id === recordId);
  const conflict = record?.conflicts.find((item) => item.id === Number(conflictId));
  if (!conflict || conflict.resolvedAt) return null;
  if (choice === 'used_phone') {
    Object.assign(record, conflict.phoneCopy);
    record.version += 1;
    record.status = 'submitted';
  }
  Object.assign(conflict, { resolution: choice, resolvedBy: actorId, resolvedAt: now() });
  record.updatedAt = now();
  logActivity(actorId, 'record', recordId, choice === 'used_phone' ? 'Kept the phone’s copy' : 'Kept the office copy');
  return record;
}

// ---------------------------------------------------- Withdrawal requests

/**
 * Requests to take a story or photo off the site. Staff log them from emails
 * or calls; the examples are fictional.
 * TODO: Keep withdrawal requests in the database.
 */
async function listWithdrawalRequests() {
  const stories = require('./stories');
  const requests = await Promise.all(state.withdrawalRequests.map(async (request) => ({
    ...request,
    story: request.storyId ? await stories.getStory(request.storyId) : null,
    handledByName: getStaff(request.handledBy)?.name || request.handledByName || null,
  })));
  return requests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Confirms or declines a withdrawal request. Confirming takes the story off
 * the site and withdraws the consent its latest version links; declining
 * puts a paused story back.
 */
async function handleWithdrawalRequest(actorId, id, outcome, note) {
  const stories = require('./stories');
  const request = state.withdrawalRequests.find((item) => item.id === Number(id));
  if (!request || request.status !== 'open') return null;
  const story = request.storyId ? await stories.getStory(request.storyId) : null;
  if (story && outcome === 'withdrawn') {
    await stories.setHidden(actorId, story.id, 'withdrawal');
    if (story.latest.consentId) await stories.withdrawConsent(actorId, story.latest.consentId, `Public withdrawal request from ${request.name}`);
  } else if (story) {
    await stories.setHidden(actorId, story.id, null);
  }
  Object.assign(request, { status: outcome, outcomeNote: note || null, handledBy: actorId, handledAt: now() });
  logActivity(actorId, 'withdrawal', id, outcome === 'withdrawn' ? `Confirmed ${request.name}’s withdrawal request` : `Declined ${request.name}’s withdrawal request`);
  queueEmail({
    to: request.email,
    subject: 'Your request to SR&C',
    body: outcome === 'withdrawn'
      ? `Hello ${request.name},\n\nWe have removed the item you asked about from our website.\n\nSR&C team`
      : `Hello ${request.name},\n\nWe looked into your request. ${note || 'A member of our team will be in touch.'}\n\nSR&C team`,
    kind: 'Withdrawal outcome',
    relatedLabel: `Withdrawal request from ${request.name}`,
    relatedHref: '/office/consent#requests',
  });
  return request;
}

/**
 * The site's built-in photos (data/photos.js), for withdrawing one from the
 * public site.
 * TODO: Withdraw through the backend; the public site's photo register must
 * check the withdrawal list before showing or serving a photo. In this
 * prototype the public site keeps showing it.
 */
function listSitePhotos() {
  const { photos } = require('./photos');
  return Object.values(photos).map((photo) => ({
    key: photo.name,
    src: `/img/photos/${photo.name}-640.jpg`,
    alt: photo.alt,
    caption: photo.caption,
    consent: photo.consent,
    withdrawal: state.photoWithdrawals[photo.name] || null,
  }));
}

function withdrawSitePhoto(actorId, key, reason) {
  state.photoWithdrawals[key] = { reason, withdrawnBy: getStaff(actorId)?.name, withdrawnAt: now() };
  logActivity(actorId, 'photo', key, `Withdrew site photo “${key}”`);
}

// ------------------------------------------------------------- Dashboard

/** The office home page counts kept in memory (field records and requests). */
function officeSummary() {
  return {
    toCheck: state.records.filter((record) => record.status === 'submitted').length,
    needingChanges: state.records.filter((record) => record.status === 'changes_requested').length,
    openConflicts: state.records.reduce((total, record) => total + record.conflicts.filter((conflict) => !conflict.resolvedAt).length, 0),
    openWithdrawals: state.withdrawalRequests.filter((request) => request.status === 'open').length,
  };
}

const demoStartedAt = () => state.startedAt;

module.exports = {
  resetDemo,
  demoStartedAt,
  kindLabel,
  pillarLabel,
  recentActivity,
  // email
  listEmails, queueEmail,
  // records
  RECORD_STATUS, listRecords, getRecord, recordsForWorker, receiveRecordFromPhone, receivePhotoFromPhone, acceptRecord, requestChange, correctRecord, resolveConflict,
  // withdrawal requests and site photos
  listWithdrawalRequests, handleWithdrawalRequest, listSitePhotos, withdrawSitePhoto,
  officeSummary,
};
