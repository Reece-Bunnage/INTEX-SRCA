// Office workspace: checking field reports, messages (CRM), stories,
// photo permission and staff accounts. Admins download Messages as CSV.
//
// Staff accounts, messages and contacts, stories, consent, field records and
// private photos are in PostgreSQL. Only withdrawal requests remain in memory
// (data/office-demo.js). The site doesn't send email: staff send replies that
// are written for them (data/email-templates.js).
// Every route checks the signed-in user's role with requireStaff(permission).

const express = require('express');
const content = require('../data/content');
const demo = require('../data/office-demo');
const records = require('../data/work-records');
const supporters = require('../data/supporters');
const emailTemplates = require('../data/email-templates');
const stories = require('../data/stories');
const impact = require('../data/impact');
const staff = require('../data/staff');
const mfa = require('../data/mfa');
const audit = require('../data/audit');
const { auditFilters, exportDetails } = require('../lib/audit-filters');
const triage = require('../data/triage');
const { PILLAR_LABELS } = require('../data/inquiries');
const mock = require('../data/work-options');
const { loadStaff, requireStaff } = require('../lib/staff-session');
const { flashFromQuery } = require('../lib/staff-flash');
const { ROLES, can } = require('../lib/permissions');
const { toCsv } = require('../lib/csv');
const { pillarPageData } = require('./pages');
const projectBoard = require('../data/university-projects');
const universityReviews = require('../data/university-reviews');
const sitePhotos = require('../data/site-photos');
const staffForm = require('../lib/staff-form-token');
const photoDirectory = require('../lib/site-photo-access').directory;
const { createHash, timingSafeEqual } = require('node:crypto');
const { readCookie } = require('../lib/staff-session');
const { CATEGORIES, QUEUES, categoryFor, inQueue } = require('../lib/form-inbox');

const router = express.Router();
router.use('/office', loadStaff, flashFromQuery);

const text = (value, max = 2000) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const toList = (value) => (Array.isArray(value) ? value : value === undefined ? [] : [value]);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const hasErrors = (errors) => Object.keys(errors).length > 0;

const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const dateOnly = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const formatters = {
  when: (iso) => (iso ? dateTime.format(new Date(iso)) : '—'),
  day: (iso) => (iso ? dateOnly.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)) : '—'),
};

function page(res, view, data = {}) {
  res.status(data.status || 200).render(`staff/office/${view}`, {
    staffMode: 'office', errors: {}, values: {}, fmt: formatters, ...data,
  });
}

const done = (res, path, key) => res.redirect(303, `${path}${path.includes('?') ? '&' : '?'}done=${key}`);

// ------------------------------------------------------------- Audit log
router.get('/office/audit', requireStaff('audit.view'), async (req, res) => {
  res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  const { filters, errors } = auditFilters(req.query);
  const options = await audit.filterOptions();
  const result = Object.keys(errors).length ? { events: [], pagination: { total: 0, from: 0, to: 0, pages: 1 } }
    : await audit.eventsPage(filters, req.query.page);
  page(res, 'audit', { pageTitle: 'Audit log', status: Object.keys(errors).length ? 422 : 200,
    ...result, ...options, filters, errors,
    pageHref: (number) => `/office/audit?${new URLSearchParams({ ...filters, page: number })}` });
});

// ---------------------------------------------------------------- Home

/** Working days (Monday to Friday) between a date and now. */
function workingDaysSince(iso) {
  let days = 0;
  const day = new Date(iso);
  day.setUTCHours(0, 0, 0, 0);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  while (day < today) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) days += 1;
  }
  return days;
}

router.get('/office', requireStaff('office.use'), async (req, res) => {
  const [inquirySummary, storyList, newInquiries] = await Promise.all([
    supporters.summary(req.staffUser.id),
    stories.listStories(),
    supporters.listInquiries({ status: 'New' }),
  ]);
  page(res, 'dashboard', {
    pageTitle: 'Office',
    summary: {
      ...demo.officeSummary(),
      ...await records.summary(),
      ...inquirySummary,
      unpublishedChanges: storyList.filter((story) => story.status.tone === 'warning' || story.status.label === 'Draft').length,
      // Still "New" (no staff reply recorded) after more than 5 working days.
      waitingForReply: newInquiries.filter((inquiry) => workingDaysSince(inquiry.createdAt) > 5).length,
    },
  });
});

// ------------------------------------------------- Check reports

const visibleRecord = (user, record) => can(user, 'records.evidence') ? record :
  { ...record, title: record.kindLabel, details: {}, location: null, photos: [], openConflicts: [], history: [], reviewNote: null };

router.get('/office/evidence/:id', requireStaff('records.evidence'), async (req, res, next) => {
  const photo = await records.getEvidence(req.params.id);
  if (!photo?.jpeg_bytes) return next();
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  res.type('image/jpeg').send(photo.jpeg_bytes);
});

router.get('/office/evidence/:id/thumbnail', requireStaff('records.evidence'), async (req, res, next) => {
  const bytes = await records.getEvidenceThumbnail(req.params.id);
  if (!bytes) return res.sendStatus(404);
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  res.type('image/jpeg').send(bytes);
});

// Opening the page goes straight to the oldest report waiting, so staff check
// one at a time. When none are waiting it says "All done". Reports already
// checked are on one list (?view=checked) instead of tabs.
router.get('/office/checks', requireStaff('records.view'), async (req, res) => {
  if (req.query.view === 'checked') {
    const showEvidence = can(req.staffUser, 'records.evidence');
    const [result, waitingCount] = await Promise.all([
      records.checkedRecordsPage(req.query.page, showEvidence), records.waitingCount(),
    ]);
    return page(res, 'checks', {
      pageTitle: 'Reports you already checked',
      view: 'checked',
      sentBack: result.records.filter((record) => record.status === 'changes_requested'),
      approved: result.records.filter((record) => record.status === 'accepted'),
      pagination: result.pagination,
      pageHref: (number) => `/office/checks?view=checked&page=${number}`,
      waitingCount, showEvidence,
    });
  }
  const waiting = await records.waitingQueue();
  if (waiting.length) {
    const doneKey = typeof req.query.done === 'string' ? `?done=${encodeURIComponent(req.query.done)}` : '';
    return res.redirect(303, `/office/checks/${waiting[0].id}${doneKey}`);
  }
  return page(res, 'checks', { pageTitle: 'Check reports', view: 'all-done' });
});

async function renderCheck(req, res, record, extra = {}) {
  const queue = await records.waitingQueue();
  const position = queue.findIndex((item) => item.id === record.id);
  page(res, 'check', {
    pageTitle: visibleRecord(req.staffUser, record).title,
    record: visibleRecord(req.staffUser, record),
    queuePosition: position >= 0 ? {
      index: position + 1,
      total: queue.length,
      prevId: position > 0 ? queue[position - 1].id : null,
      nextId: position < queue.length - 1 ? queue[position + 1].id : null,
    } : null,
    showEvidence: can(req.staffUser, 'records.evidence'),
    canReview: can(req.staffUser, 'records.review'),
    canDelete: can(req.staffUser, 'records.delete') && ['accepted', 'changes_requested'].includes(record.status),
    ...extra,
  });
}

router.get('/office/checks/:id', requireStaff('records.view'), async (req, res, next) => {
  const record = await records.getRecord(req.params.id);
  if (!record) return next();
  await renderCheck(req, res, record);
});

/** After a decision, go to the next report waiting, so staff check one at a time. */
async function nextInQueue(currentId) {
  const next = (await records.waitingQueue()).find((item) => item.id !== currentId);
  return next ? `/office/checks/${next.id}` : '/office/checks';
}

router.post('/office/checks/:id/accept', requireStaff('records.review'), async (req, res, next) => {
  const record = await records.getRecord(req.params.id);
  if (!record) return next();
  if (!await records.acceptRecord(req.staffUser.id, req.params.id)) return renderCheck(req, res, record, { status: 422,
    errors: { record: 'Receive all expected photos and resolve conflicts before accepting this record.' } });
  done(res, await nextInQueue(req.params.id), 'accepted');
});

router.post('/office/checks/:id/request-change', requireStaff('records.review'), async (req, res, next) => {
  const record = await records.getRecord(req.params.id);
  if (!record) return next();
  const note = text(req.body.note, 1000);
  if (!note) {
    return renderCheck(req, res, record, { status: 422, errors: { note: 'Write what the worker needs to change, in plain words.' }, values: { note } });
  }
  await records.requestChange(req.staffUser.id, record.id, note);
  done(res, await nextInQueue(record.id), 'change-requested');
});

router.post('/office/checks/:id/correct', requireStaff('records.review'), async (req, res, next) => {
  const record = await records.getRecord(req.params.id);
  if (!record) return next();
  const editable = Object.keys(record.details).filter((key) => typeof record.details[key] !== 'object');
  const changes = {};
  for (const key of editable) if (req.body[`d_${key}`] !== undefined) changes[key] = text(req.body[`d_${key}`], 500);
  await records.correctRecord(req.staffUser.id, record.id, changes);
  done(res, `/office/checks/${record.id}`, 'corrected');
});

router.post('/office/checks/:id/conflicts/:conflictId', requireStaff('records.review'), async (req, res, next) => {
  const choice = req.body.choice === 'used_phone' ? 'used_phone' : 'kept_office';
  if (!await records.resolveConflict(req.staffUser.id, req.params.id, req.params.conflictId, choice)) return next();
  done(res, `/office/checks/${req.params.id}`, 'conflict-resolved');
});

// Only reports already checked; ones waiting for a check are approved or sent back first.
router.post('/office/checks/:id/delete', requireStaff('records.delete'), async (req, res, next) => {
  const record = await records.getRecord(req.params.id);
  if (!record) return next();
  if (!await records.deleteRecord(req.staffUser.id, record.id)) return renderCheck(req, res, record, { status: 422,
    errors: { record: 'Only reports that were already checked can be deleted.' } });
  done(res, '/office/checks?view=checked', 'record-deleted');
});

// ------------------------------------------------------------ Supporters

const STATUSES = ['New', 'Contacted', 'In conversation', 'Partner/Donor', 'Closed'];

router.get(['/office/forms', '/office/supporters'], requireStaff('supporters.view'), async (req, res) => {
  const filters = {
    status: STATUSES.includes(req.query.status) ? req.query.status : '',
    type: content.inquiryTypes.some((t) => t.value === req.query.type) ? req.query.type : '',
    assigned: text(req.query.assigned, 10),
    followUp: req.query.followUp === 'due' ? 'due' : '',
    q: text(req.query.q, 100),
    category: CATEGORIES.some((item) => item.value === req.query.category) ? req.query.category : '',
    queue: QUEUES.some((item) => item.value === req.query.queue) ? req.query.queue : '',
    pillar: content.pillars.some((item) => item.slug === req.query.pillar) ? req.query.pillar : '',
    support: content.supportTypes.some((item) => item.value === req.query.support) ? req.query.support : '',
  };
  const all = await supporters.listInquiries();
  const inCategory = (item) => !filters.category || categoryFor(item) === filters.category;
  const candidates = (await supporters.listInquiries({ ...filters, userId: req.staffUser.id })).filter(inCategory);
  const applications = await projectBoard.listApplications();
  const inboxUrl = (changes) => {
    const query = new URLSearchParams(Object.entries({ ...filters, ...changes }).filter(([, value]) => value));
    return `/office/forms${query.size ? `?${query}` : ''}`;
  };
  page(res, 'supporters', {
    pageTitle: 'Forms',
    filters,
    inquiries: candidates.filter((item) => inQueue(item, filters.queue, req.staffUser.id))
      .filter((item) => !filters.pillar || item.pillars.includes(filters.pillar))
      .filter((item) => !filters.support || item.supportType === filters.support),
    categories: CATEGORIES.map((item) => ({ ...item, count: all.filter((inquiry) => !item.value || categoryFor(inquiry) === item.value).length })),
    queues: QUEUES.map((item) => ({ ...item, count: all.filter(inCategory).filter((inquiry) => inQueue(inquiry, item.value, req.staffUser.id)).length })),
    inboxUrl,
    applicationCount: applications.length,
    pillars: content.pillars,
    supportTypes: content.supportTypes,
    statuses: STATUSES,
    inquiryTypes: content.inquiryTypes,
    staff: await staff.reviewers(),
  });
});

// ---------------------------------------------------------------- Messages
// A simple inbox: three big buttons (Needs a reply / My messages / All),
// the client's required filters under "More filters", and one message per
// page. The older Contacts and Inquiries pages stay for full histories.

const MESSAGE_VIEWS = [
  { value: 'reply', label: 'Needs a reply', icon: 'inbox' },
  { value: 'mine', label: 'My messages', icon: 'user' },
  { value: 'all', label: 'All messages', icon: 'people' },
];
const WAIT_LIMIT = 5; // working days before a message is flagged

/** The inbox list for the chosen button and filters (shared by the page and its download). */
async function findMessages(req) {
  const view = MESSAGE_VIEWS.some((item) => item.value === req.query.view) ? req.query.view : 'reply';
  const filters = {
    type: content.inquiryTypes.some((t) => t.value === req.query.type) ? req.query.type : '',
    status: STATUSES.includes(req.query.status) ? req.query.status : '',
    pillar: content.pillars.some((item) => item.slug === req.query.pillar) ? req.query.pillar : '',
    assigned: /^(none|\d{1,9})$/.test(req.query.assigned || '') ? req.query.assigned : '',
    followUp: req.query.followUp === 'due' ? 'due' : '',
    triage: ['spam', 'high', 'unreviewed'].includes(req.query.triage) ? req.query.triage : '',
    q: text(req.query.q, 100),
  };
  const all = await supporters.listInquiries();
  const inView = (item) => view === 'reply' ? item.status === 'New'
    : view === 'mine' ? item.assignedTo === req.staffUser.id && item.status !== 'Closed' : true;
  const found = (await supporters.listInquiries({ ...filters, userId: req.staffUser.id }))
    .filter(inView)
    .filter((item) => !filters.pillar || item.pillars.includes(filters.pillar));
  const triaged = await triage.forInquiries(found.map((item) => item.id));
  const triageMatches = (item) => {
    const found = triaged.get(item.id);
    if (!filters.triage) return true;
    if (!found || found.status !== 'done') return false;
    return filters.triage === 'spam' ? found.spam : filters.triage === 'high' ? found.value === 'high' : !found.reviewed;
  };
  const listed = found.filter(triageMatches)
    .map((item) => ({ ...item, triage: triaged.get(item.id) || null, waitingDays: item.status === 'New' ? workingDaysSince(item.createdAt) : 0 }))
    // Waiting for a reply first (longest wait at the top), then newest.
    .sort((a, b) => (b.status === 'New') - (a.status === 'New')
      || (a.status === 'New' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));
  const url = (changes, path = '/office/messages') => {
    const query = new URLSearchParams(Object.entries({ view, ...filters, ...changes }).filter(([key, value]) => value && !(key === 'view' && value === 'reply')));
    return `${path}${query.size ? `?${query}` : ''}`;
  };
  return { view, filters, all, listed, url };
}

// Admins download exactly what the inbox is showing (the client's CSV requirement).
const MESSAGE_CSV_COLUMNS = [
  ['Received', (r) => r.createdAt], ['Name', (r) => r.contact?.name], ['Email', (r) => r.contact?.email], ['Phone', (r) => r.contact?.phone],
  ['Organization', (r) => r.contact?.organization], ['Country', (r) => r.contact?.country], ['Inquiry type', (r) => r.inquiryTypeLabel],
  ['Support type', (r) => r.supportTypeLabel], ['Pillars', (r) => r.pillarLabels], ['Giving range', (r) => r.givingRangeLabel],
  ['Status', (r) => r.status], ['Assigned to', (r) => r.assignee?.name], ['Follow-up', (r) => r.followUpOn], ['Newsletter', (r) => (r.contact?.newsletter ? 'Yes' : 'No')],
  ['Source page', (r) => r.sourcePage], ['Message', (r) => r.message],
];

router.get('/office/messages/download.csv', requireStaff('exports.csv'), async (req, res) => {
  const { listed, view, filters } = await findMessages(req);
  const csv = toCsv(listed, MESSAGE_CSV_COLUMNS.map(([header, value]) => ({ header, value })));
  // Persist before sending: a logging failure prevents an unrecorded export.
  // This records CSV issuance, not proof that the browser saved the file.
  await audit.log(null, req.staffUser.id, 'export', 0, 'exported',
    `Issued Messages CSV containing ${listed.length} records`, exportDetails(view, filters, listed));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="srca-messages-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.set('Cache-Control', 'no-store');
  res.send(csv);
});

router.get('/office/messages', requireStaff('supporters.view'), async (req, res) => {
  const { view, filters, all, listed, url } = await findMessages(req);
  page(res, 'messages', {
    pageTitle: 'Messages',
    view,
    views: MESSAGE_VIEWS.map((item) => ({ ...item, count: item.value === 'reply' ? all.filter((i) => i.status === 'New').length : null })),
    filters,
    filtersUsed: Object.values(filters).some(Boolean),
    messages: listed,
    url,
    waitLimit: WAIT_LIMIT,
    inquiryTypes: content.inquiryTypes,
    statuses: STATUSES,
    pillars: content.pillars,
    staff: await staff.reviewers(),
  });
});

/** The email to send this person, written and signed by the signed-in staff member. */
function replyEmailFor(inquiry, staffName) {
  const contact = inquiry.contact;
  if (!contact.email) return null;
  const person = { ...inquiry, name: contact.name, organization: contact.organization };
  const { subject, body } = inquiry.status === 'New' ? emailTemplates.thankYou(person) : emailTemplates.followUp(person);
  return emailTemplates.composeLinks({ to: contact.email, subject, body }, staffName);
}

async function renderMessage(req, res, inquiry, extra = {}) {
  page(res, 'message', {
    replyEmail: replyEmailFor(inquiry, req.staffUser.name),
    pageTitle: inquiry.contact.name,
    pageScripts: ['/js/copy-email.js'],
    inquiry,
    waitingDays: inquiry.status === 'New' ? workingDaysSince(inquiry.createdAt) : 0,
    waitLimit: WAIT_LIMIT,
    statuses: STATUSES,
    staff: await staff.reviewers(),
    canEdit: can(req.staffUser, 'supporters.edit'),
    canDelete: can(req.staffUser, 'supporters.delete'),
    triage: triage.isConfigured() ? await triage.getTriage(inquiry.id) : null,
    triageEnabled: triage.isConfigured(),
    triageChoices: { types: content.inquiryTypes, pillars: triage.PILLARS.map((slug) => ({ value: slug, label: PILLAR_LABELS[slug] })), values: triage.VALUES.map((value) => ({ value, label: triage.VALUE_LABELS[value] })) },
    ...extra,
  });
}

router.get('/office/messages/:id', requireStaff('supporters.view'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  renderMessage(req, res, inquiry);
});

// Triage: run (or retry) the suggestions now, then review them.
router.post('/office/messages/:id/triage', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry || !triage.isConfigured()) return next();
  const result = await triage.runTriage(inquiry.id);
  res.redirect(303, `/office/messages/${inquiry.id}?done=${result && result.status === 'done' ? 'triage-run' : 'triage-failed'}#triage`);
});

router.post('/office/messages/:id/triage/review', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  const reviewers = await staff.reviewers();
  const owner = /^\d{1,9}$/.test(req.body.triageOwner || '') ? Number(req.body.triageOwner) : null;
  const choices = {
    type: triage.TYPES.includes(req.body.triageType) ? req.body.triageType : null,
    pillars: toList(req.body.triagePillars).filter((slug) => triage.PILLARS.includes(slug)),
    value: triage.VALUES.includes(req.body.triageValue) ? req.body.triageValue : null,
    spam: req.body.triageSpam === 'yes' ? true : req.body.triageSpam === 'no' ? false : null,
    owner,
  };
  const errors = {};
  if (!choices.type) errors.triageType = 'Choose the type of person.';
  if (!choices.value) errors.triageValue = 'Choose the likely value.';
  if (choices.spam === null) errors.triageSpam = 'Choose whether it is spam.';
  if (owner && !reviewers.some((person) => person.id === owner)) errors.triageOwner = 'Choose someone from the list.';
  if (hasErrors(errors)) return renderMessage(req, res, inquiry, { status: 422, triageErrors: errors, triageValues: choices });
  if (!await triage.reviewTriage(req.staffUser.id, inquiry.id, choices)) return next();
  res.redirect(303, `/office/messages/${inquiry.id}?done=triage-reviewed#triage`);
});

// How often the suggestions were right, from staff's reviews.
router.get('/office/triage', requireStaff('supporters.view'), async (req, res) => {
  page(res, 'triage', { pageTitle: 'Triage accuracy', accuracy: await triage.accuracy(), triageEnabled: triage.isConfigured() });
});

router.post('/office/messages/:id/replied', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  // Whoever replies looks after the message, unless someone already does,
  // so it shows under their "My messages".
  if (inquiry.status === 'New') {
    await supporters.updateInquiry(req.staffUser.id, inquiry.id, {
      status: 'Contacted', ...(inquiry.assignedTo ? {} : { assignedTo: req.staffUser.id }),
    });
  }
  done(res, `/office/messages/${inquiry.id}`, 'replied');
});

router.post('/office/messages/:id/update', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  const values = {
    status: text(req.body.status, 30), assignedTo: text(req.body.assignedTo, 10),
    followUpOn: text(req.body.followUpOn, 10), followUpNote: text(req.body.followUpNote, 300),
  };
  const errors = {};
  if (!STATUSES.includes(values.status)) errors.status = 'Choose where this message is at.';
  const assignedTo = values.assignedTo ? Number(values.assignedTo) : null;
  if (assignedTo && !(await staff.reviewers()).some((person) => person.id === assignedTo)) errors.assignedTo = 'Choose someone from the list.';
  if (values.followUpOn && (!ISO_DATE.test(values.followUpOn) || !Number.isFinite(Date.parse(`${values.followUpOn}T00:00:00Z`)))) errors.followUpOn = 'Choose a date.';
  if (hasErrors(errors)) return renderMessage(req, res, inquiry, { status: 422, errors, values });
  await supporters.updateInquiry(req.staffUser.id, inquiry.id, { status: values.status, assignedTo, followUpOn: values.followUpOn || null, followUpNote: values.followUpNote });
  done(res, `/office/messages/${inquiry.id}`, 'inquiry-updated');
});

router.post('/office/messages/:id/notes', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  const body = text(req.body.note, 2000);
  if (!body) return renderMessage(req, res, inquiry, { status: 422, errors: { note: 'Write the note before saving it.' }, openNote: true });
  await supporters.addNote(req.staffUser.id, inquiry.id, body);
  done(res, `/office/messages/${inquiry.id}#notes`, 'note-added');
});

// A session-bound form token protects review writes from cross-site requests.
const reviewToken = (req) => createHash('sha256').update(`university-review:${readCookie(req, 'srca_session')}`).digest('hex');
function validReviewToken(req) {
  const token = req.body.formToken;
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
    && timingSafeEqual(Buffer.from(token), Buffer.from(reviewToken(req)));
}
async function universityPage(req, res, review = null, extra = {}) {
  res.set('Cache-Control', 'private, no-store');
  page(res, 'university', {
    pageTitle: 'University projects',
    challenge: projectBoard.challenge,
    pageScripts: ['/js/staff/rubric.js'],
    ...await universityReviews.list(req.query.page), review,
    values: review || {}, formToken: reviewToken(req), saved: req.query.done === 'review-saved',
    ...extra,
  });
}
router.get('/office/university', requireStaff('university.view'), async (req, res) => {
  await universityPage(req, res);
});
router.get('/office/university/reviews/:id', requireStaff('university.view'), async (req, res, next) => {
  const review = await universityReviews.get(req.params.id);
  if (!review) return next();
  await universityPage(req, res, review);
});
async function saveUniversityReview(req, res, next) {
  if (!validReviewToken(req)) return res.status(403).send('Reload the review page and try saving again.');
  const review = req.params.id ? await universityReviews.get(req.params.id) : null;
  if (req.params.id && !review) return next();
  const { values, errors } = universityReviews.validate(req.body);
  if (review && !values.version) errors.form = 'Reload the saved review before making changes.';
  if (hasErrors(errors)) return universityPage(req, res, review, { values, errors, status: 422 });
  const id = await universityReviews.save(review?.id, values, req.staffUser.id);
  if (!id) return universityPage(req, res, review, { values, errors: { form: 'Another admin saved this review. Your edits are shown below. Reopen the latest saved review before updating it.' }, status: 409 });
  done(res, `/office/university/reviews/${id}`, 'review-saved');
}
router.post('/office/university', requireStaff('university.view'), saveUniversityReview);
router.post('/office/university/reviews/:id', requireStaff('university.view'), saveUniversityReview);

router.get('/office/forms/applications', requireStaff('supporters.view'), async (req, res) => {
  // TODO: Load project applications and review decisions from the backend API.
  const applications = await projectBoard.listApplications();
  const q = text(req.query.q, 100);
  const problem = projectBoard.findProblem(text(req.query.problem, 100));
  page(res, 'applications', {
    pageTitle: 'Project applications', q, problem: problem?.slug || '',
    problems: projectBoard.listProblems(),
    applications: applications.filter((item) => !problem || item.problem === problem.slug)
      .filter((item) => !q || [item.teamName, item.university, item.contactName, item.email].join(' ').toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((item) => ({ ...item, projectTitle: projectBoard.findProblem(item.problem)?.title || item.problem })),
  });
});

function contactFields(body) {
  const values = {
    name: text(body.name, 150), email: text(body.email, 254), phone: text(body.phone, 40),
    organization: text(body.organization, 150), role: text(body.role, 100), country: text(body.country, 100),
    newsletter: body.newsletter === 'yes',
  };
  const errors = {};
  if (!values.name) errors.name = 'Enter the person or organization’s name.';
  // The contact table requires an email address, and each one is used once.
  if (!values.email) errors.email = 'Enter their email address.';
  else if (!EMAIL.test(values.email)) errors.email = 'Enter an email address like name@example.com.';
  return { values, errors };
}

router.get('/office/supporters/new', requireStaff('supporters.edit'), (req, res) => {
  page(res, 'contact-form', { pageTitle: 'Add a contact', mode: 'new', inquiryTypes: content.inquiryTypes, values: { inquiryType: 'donor' } });
});

const EMAIL_TAKEN = 'Another contact already has this email address. Search for them in Contacts.';

router.post('/office/supporters', requireStaff('supporters.edit'), async (req, res) => {
  const { values, errors } = contactFields(req.body);
  values.inquiryType = text(req.body.inquiryType, 30);
  values.message = text(req.body.message, 2000);
  const again = (extraErrors) => page(res, 'contact-form', { status: 422, pageTitle: 'Add a contact', mode: 'new', inquiryTypes: content.inquiryTypes, values, errors: { ...errors, ...extraErrors } });
  if (hasErrors(errors)) return again();
  const result = await supporters.createContact(req.staffUser.id, values);
  if (result.error === 'email-taken') return again({ email: EMAIL_TAKEN });
  done(res, `/office/messages/${result.inquiry.id}`, 'contact-added');
});

async function renderInquiry(req, res, inquiry, extra = {}) {
  page(res, 'supporter', {
    pageTitle: inquiry.contact.name,
    inquiry,
    statuses: STATUSES,
    staff: await staff.reviewers(),
    canEdit: can(req.staffUser, 'supporters.edit'),
    canDelete: can(req.staffUser, 'supporters.delete'),
    ...extra,
  });
}

router.get('/office/supporters/:id', requireStaff('supporters.view'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  renderInquiry(req, res, inquiry);
});

router.post('/office/supporters/:id/update', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  const errors = {};
  const status = STATUSES.includes(req.body.status) ? req.body.status : inquiry.status;
  const assignedTo = req.body.assignedTo ? Number(req.body.assignedTo) : null;
  if (assignedTo && !(await staff.reviewers()).some((person) => person.id === assignedTo)) errors.assignedTo = 'Choose someone from the list.';
  const followUpOn = text(req.body.followUpOn, 10);
  if (followUpOn && !ISO_DATE.test(followUpOn)) errors.followUpOn = 'Enter the follow-up date.';
  if (hasErrors(errors)) return renderInquiry(req, res, inquiry, { status: 422, errors });
  await supporters.updateInquiry(req.staffUser.id, inquiry.id, { status, assignedTo, followUpOn: followUpOn || null, followUpNote: text(req.body.followUpNote, 300) });
  done(res, `/office/supporters/${inquiry.id}`, 'inquiry-updated');
});

router.post('/office/supporters/:id/notes', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  const body = text(req.body.note, 2000);
  if (!body) return renderInquiry(req, res, inquiry, { status: 422, errors: { note: 'Write the note before adding it.' } });
  await supporters.addNote(req.staffUser.id, inquiry.id, body);
  done(res, `/office/supporters/${inquiry.id}#notes`, 'note-added');
});

router.get('/office/supporters/:id/contact', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  page(res, 'contact-form', { pageTitle: `Edit ${inquiry.contact.name}`, mode: 'edit', inquiry, values: inquiry.contact, returnToContact: req.query.crm === '1' });
});

router.post('/office/supporters/:id/contact', requireStaff('supporters.edit'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  const { values, errors } = contactFields(req.body);
  const again = (extraErrors) => page(res, 'contact-form', { status: 422, pageTitle: `Edit ${inquiry.contact.name}`, mode: 'edit', inquiry, values, errors: { ...errors, ...extraErrors }, returnToContact: req.body.crm === '1' });
  if (hasErrors(errors)) return again();
  const result = await supporters.updateContact(req.staffUser.id, inquiry.contactId, values, inquiry.id);
  if (result.error === 'email-taken') return again({ email: EMAIL_TAKEN });
  if (result.error) return next();
  done(res, req.body.crm === '1' ? `/office/contacts/${inquiry.contactId}?inquiry=${inquiry.id}` : `/office/messages/${inquiry.id}`, 'contact-updated');
});

router.post('/office/supporters/:id/delete-contact', requireStaff('supporters.delete'), async (req, res, next) => {
  const inquiry = await supporters.getInquiry(req.params.id);
  if (!inquiry) return next();
  await supporters.deleteContact(req.staffUser.id, inquiry.contactId);
  done(res, '/office/messages', 'contact-deleted');
});

// --------------------------------------------------------------- Stories

const PILLARS = content.pillars.map((pillar) => ({ value: pillar.slug, label: pillar.title }));

async function storyFields(body) {
  const values = {
    title: text(body.title, 150), pillar: text(body.pillar, 30), body: text(body.body, 3000),
    personLabel: text(body.personLabel, 80), consentId: body.consentId ? Number(body.consentId) : null, changeNote: text(body.changeNote, 200),
    // Only sent when the photo picker is on the form; '' means "no photo".
    photoKey: body.photoKey === undefined ? undefined : text(body.photoKey, 80) || null,
  };
  const errors = {};
  if (!values.title) errors.title = 'Enter a headline.';
  if (!PILLARS.some((pillar) => pillar.value === values.pillar)) errors.pillar = 'Choose a pillar.';
  if (!values.body) errors.body = 'Write the story.';
  if (values.consentId && !(await stories.getConsent(values.consentId))) errors.consentId = 'Choose a consent record from the list.';
  if (values.photoKey && !stories.photoLibrary().some((photo) => photo.key === values.photoKey)) errors.photoKey = 'Choose a photo from the list.';
  return { values, errors };
}

const storyFormData = async () => ({
  pillars: PILLARS, consents: await stories.listConsents(), photoLibrary: stories.photoLibrary(),
  methods: METHODS, consentValues: { method: 'Signed form', givenOn: new Date().toISOString().slice(0, 10), covers: { story: true } }, consentErrors: {},
});

router.get('/office/stories', requireStaff('content.view'), async (req, res) => {
  page(res, 'stories', { pageTitle: 'Stories', stories: await stories.listStories() });
});

router.get('/office/stories/new', requireStaff('content.edit'), async (req, res) => {
  page(res, 'story-form', { pageTitle: 'New story', story: null, ...(await storyFormData()), values: { pillar: 'education' } });
});

router.post('/office/stories', requireStaff('content.edit'), async (req, res) => {
  const { values, errors } = await storyFields(req.body);
  if (hasErrors(errors)) return page(res, 'story-form', { status: 422, pageTitle: 'New story', story: null, ...(await storyFormData()), values, errors });
  const storyId = await stories.saveStoryDraft(req.staffUser.id, null, values);
  done(res, `/office/stories/${storyId}`, 'draft-saved');
});

router.get('/office/stories/:id', requireStaff('content.view'), async (req, res, next) => {
  const story = await stories.getStory(req.params.id);
  if (!story) return next();
  page(res, 'story', { pageTitle: story.latest.title, story, ...(await storyFormData()), values: story.latest, error: req.query.error });
});

router.post('/office/stories/:id', requireStaff('content.edit'), async (req, res, next) => {
  const story = await stories.getStory(req.params.id);
  if (!story) return next();
  const { values, errors } = await storyFields(req.body);
  if (hasErrors(errors)) return page(res, 'story', { status: 422, pageTitle: story.latest.title, story, ...(await storyFormData()), values, errors });
  await stories.saveStoryDraft(req.staffUser.id, story.id, values);
  done(res, `/office/stories/${story.id}`, 'draft-saved');
});

router.post('/office/stories/:id/publish', requireStaff('content.publish'), async (req, res, next) => {
  const story = await stories.getStory(req.params.id);
  if (!story) return next();
  const result = await stories.publishStory(req.staffUser.id, story.id);
  if (result.error) return page(res, 'story', { status: 422, pageTitle: story.latest.title, story, ...(await storyFormData()), values: story.latest, publishError: result.error });
  done(res, `/office/stories/${story.id}`, 'published');
});

router.post('/office/stories/:id/unpublish', requireStaff('content.publish'), async (req, res, next) => {
  if (!(await stories.unpublishStory(req.staffUser.id, req.params.id))) return next();
  done(res, `/office/stories/${req.params.id}`, 'unpublished');
});

router.post('/office/stories/:id/restore/:versionNo', requireStaff('content.edit'), async (req, res, next) => {
  if (!(await stories.restoreStoryVersion(req.staffUser.id, req.params.id, req.params.versionNo))) return next();
  done(res, `/office/stories/${req.params.id}`, 'restored');
});

router.post('/office/stories/:id/consent', requireStaff('consent.edit'), async (req, res, next) => {
  const story = await stories.getStory(req.params.id);
  if (!story) return next();
  // The short form on a story asks only who, under 18 (and the guardian), and
  // what we can use. Permission comes from the person, or a child's guardian.
  const isChild = req.body.subjectIsChild === 'yes';
  const { values, errors } = consentFields({
    ...req.body,
    givenBy: text(req.body.givenBy, 120) || (isChild ? text(req.body.guardianName, 120) : text(req.body.subjectName, 120)) || '',
    method: req.body.method || 'Signed form',
    givenOn: text(req.body.givenOn, 10) || new Date().toISOString().slice(0, 10),
  });
  if (isChild && !text(req.body.guardianName, 120)) delete errors.givenBy; // the guardian message already explains it
  if (hasErrors(errors)) {
    return page(res, 'story', { status: 422, pageTitle: story.latest.title, story, ...(await storyFormData()), values: story.latest,
      consentValues: values, consentErrors: errors, openConsent: true });
  }
  await stories.addConsentToStory(req.staffUser.id, story.id, { ...values, guardianName: values.subjectIsChild ? values.guardianName : null });
  done(res, `/office/stories/${story.id}`, 'consent-linked');
});

router.post('/office/stories/:id/delete', requireStaff('content.delete'), async (req, res, next) => {
  if (!(await stories.deleteStory(req.staffUser.id, req.params.id))) return next();
  done(res, '/office/stories', 'story-deleted');
});

/** The real public pillar page, with this draft added, behind a preview banner. */
router.get('/office/stories/:id/preview', requireStaff('content.view'), async (req, res, next) => {
  const story = await stories.getStory(req.params.id);
  if (!story) return next();
  const draft = stories.previewStory(story, req.query.version);
  const pillar = content.pillars.find((item) => item.slug === draft.pillar);
  const data = await pillarPageData(pillar);
  res.set('X-Robots-Tag', 'noindex');
  res.render('pages/our-work-pillar', {
    ...data,
    stories: [impact.fillFigures({ ...draft, isPreview: true }, data.results), ...data.stories.filter((item) => item.slug !== story.slug)],
    previewBanner: {
      text: `Preview of “${draft.title}” (not published). This is how it would appear on the ${pillar.title} page.`,
      backHref: `/office/stories/${story.id}`,
    },
  });
});

// --------------------------------------------------------------- Consent

const METHODS = ['Signed form', 'Verbal, witnessed', 'Online form', 'Other'];

// Photo permission: every website photo in a grid, with who said yes, when,
// and a parent or guardian's yes for children. One page per photo to edit
// its details or take it off the site.
const PHOTO_FILTERS = ['all', 'children', 'removed'];

router.get('/office/consent', requireStaff('consent.view'), async (req, res) => {
  const filter = PHOTO_FILTERS.includes(req.query.show) ? req.query.show : 'all';
  const photos = await sitePhotos.list();
  page(res, 'consent', {
    pageTitle: 'Photo permission',
    filter,
    counts: { all: photos.length, children: photos.filter((p) => p.children).length, removed: photos.filter((p) => p.withdrawal).length },
    photos: photos.filter((p) => filter === 'children' ? p.children : filter === 'removed' ? p.withdrawal : true),
  });
});

function renderPhoto(req, res, photo, extra = {}) {
  page(res, 'photo', {
    pageTitle: photo.caption,
    photo,
    canEdit: can(req.staffUser, 'consent.edit'),
    formToken: staffForm.token(req),
    values: { version: photo.version, caption: photo.caption, alt: photo.alt, notes: photo.notes, confirmedBy: photo.consent.confirmedBy, confirmedOn: photo.consent.confirmedOn, children: photo.children, guardianConsent: Boolean(photo.consent.guardianConsent), guardianName: photo.consent.guardianName || '' },
    ...extra,
  });
}
const findSitePhoto = key => sitePhotos.get(key);

router.get('/office/consent/photos/:key', requireStaff('consent.view'), async (req, res, next) => {
  const photo = await findSitePhoto(req.params.key);
  if (!photo) return next();
  renderPhoto(req, res, photo);
});

router.get('/office/consent/photos/:key/image/:size', requireStaff('consent.view'), async (req, res, next) => {
  const photo = await findSitePhoto(req.params.key);
  if (!photo || !['640', '1280'].includes(req.params.size)) return next();
  res.set('Cache-Control', 'private, no-store');
  res.sendFile(`${photo.key}-${req.params.size}.jpg`, { root: photoDirectory, cacheControl: false });
});

const photoVersion = req => /^[1-9]\d*$/.test(String(req.body.version)) && Number(req.body.version) < 2147483647 ? Number(req.body.version) : 0;
function photoFormGuard(req, res, next) {
  if (!staffForm.valid(req)) return res.status(403).send('Reload the photo page and try again.');
  next();
}
function photoResult(req, res, photo, result) {
  if (result === 'saved') return false;
  renderPhoto(req, res, photo, { status: result === 'conflict' ? 409 : 422, openEdit: true,
    errors: { version: result === 'conflict' ? 'Someone changed this photo. Reload its page before saving again.' : 'Record valid photo permission, including a guardian’s yes for children, before restoring it.' } });
  return true;
}
router.post('/office/consent/photos/:key', requireStaff('consent.edit'), photoFormGuard, async (req, res, next) => {
  const photo = await findSitePhoto(req.params.key);
  if (!photo) return next();
  const values = {
    version: photoVersion(req), alt: text(req.body.alt, 500), notes: text(req.body.notes, 1000),
    caption: text(req.body.caption, 150), confirmedBy: text(req.body.confirmedBy, 150), confirmedOn: text(req.body.confirmedOn, 10),
    children: req.body.children === 'yes', guardianConsent: req.body.guardianConsent === 'yes', guardianName: text(req.body.guardianName, 120),
  };
  const errors = {};
  if (!values.caption) errors.caption = 'Write a short description of the photo.';
  if (!values.alt) errors.alt = 'Describe the image for someone who cannot see it.';
  if (!values.confirmedBy) errors.confirmedBy = 'Write who said yes to using this photo.';
  if (!ISO_DATE.test(values.confirmedOn) || Number.isNaN(Date.parse(values.confirmedOn)) || new Date(values.confirmedOn).toISOString().slice(0, 10) !== values.confirmedOn) errors.confirmedOn = 'Choose a valid date they said yes.';
  else if (values.confirmedOn > new Date().toISOString().slice(0, 10)) errors.confirmedOn = 'This date is in the future. Check the date.';
  if (values.children && values.guardianConsent && !values.guardianName) errors.guardianName = 'Write the parent or guardian’s name.';
  if (hasErrors(errors)) return renderPhoto(req, res, photo, { status: 422, values, errors, openEdit: true });
  const result = await sitePhotos.change(req.staffUser.id, photo.key, values.version, 'edited', values);
  if (result !== 'saved') return renderPhoto(req, res, photo, { status: 409, values, openEdit: true, errors: { version: 'Someone changed this photo. Your edits are shown below. Reload the photo page before saving again.' } });
  done(res, `/office/consent/photos/${photo.key}`, 'photo-saved');
});

/** Checks the "record consent" form (Photo permission page and story page). */
function consentFields(body) {
  const values = {
    subjectName: text(body.subjectName, 120),
    subjectIsChild: body.subjectIsChild === 'yes',
    guardianName: text(body.guardianName, 120),
    givenBy: text(body.givenBy, 120),
    method: METHODS.includes(body.method) ? body.method : '',
    covers: { photo: toList(body.covers).includes('photo'), story: toList(body.covers).includes('story'), name: toList(body.covers).includes('name') },
    givenOn: text(body.givenOn, 10),
    notes: text(body.notes, 500),
  };
  const errors = {};
  if (!values.subjectName) errors.subjectName = 'Enter the name of the person the photo or story is about.';
  if (values.subjectIsChild && !values.guardianName) errors.guardianName = 'A child needs a parent or guardian’s consent. Enter their name.';
  if (!values.givenBy) errors.givenBy = 'Enter who gave consent.';
  if (!values.method) errors.method = 'Choose how consent was given.';
  if (!values.covers.photo && !values.covers.story && !values.covers.name) errors.covers = 'Tick at least one thing the consent covers.';
  if (!ISO_DATE.test(values.givenOn)) errors.givenOn = 'Enter the date consent was given.';
  else if (values.givenOn > new Date().toISOString().slice(0, 10)) errors.givenOn = 'This date is in the future. Check the date.';
  return { values, errors };
}

router.post('/office/consent/:id/withdraw', requireStaff('consent.edit'), async (req, res, next) => {
  // The public site checks consent on every request, so linked stories leave it at once.
  if (!(await stories.withdrawConsent(req.staffUser.id, req.params.id, text(req.body.reason, 300)))) return next();
  // Sent from a story's Permission box: go back to that story.
  const storyId = /^\d{1,9}$/.test(req.body.storyId || '') ? req.body.storyId : null;
  done(res, storyId ? `/office/stories/${storyId}` : '/office/stories', 'consent-withdrawn');
});

router.post('/office/consent/photos/:key/withdraw', requireStaff('consent.edit'), photoFormGuard, async (req, res, next) => {
  const photo = await findSitePhoto(req.params.key);
  if (!photo) return next();
  if (photoResult(req, res, photo, await sitePhotos.change(req.staffUser.id, photo.key, photoVersion(req), 'withdrawn', { reason: text(req.body.reason, 300) }))) return;
  done(res, `/office/consent/photos/${req.params.key}`, 'photo-withdrawn');
});

router.post('/office/consent/photos/:key/restore', requireStaff('consent.edit'), photoFormGuard, async (req, res, next) => {
  const photo = await findSitePhoto(req.params.key);
  if (!photo) return next();
  if (photoResult(req, res, photo, await sitePhotos.change(req.staffUser.id, photo.key, photoVersion(req), 'restored'))) return;
  done(res, `/office/consent/photos/${req.params.key}`, 'photo-restored');
});

// ----------------------------------------------------------------- Staff

const ROLE_OPTIONS = Object.entries(ROLES).map(([value, role]) => ({ value, label: role.label }));

async function renderStaff(req, res, extra = {}) {
  page(res, 'staff', {
    pageTitle: 'Staff accounts',
    people: await staff.listStaff(),
    roleOptions: ROLE_OPTIONS,
    recordKinds: mock.recordKinds,
    minPassword: staff.MIN_PASSWORD,
    values: { role: 'field_worker', assignedKinds: [] },
    ...extra,
  });
}

router.get('/office/staff', requireStaff('staff.manage'), (req, res) => renderStaff(req, res));

router.post('/office/staff', requireStaff('staff.manage'), async (req, res) => {
  const values = {
    name: text(req.body.name, 100), email: text(req.body.email, 254), title: text(req.body.title, 100),
    role: ROLES[req.body.role] ? req.body.role : '',
    assignedKinds: toList(req.body.assignedKinds).filter((kind) => mock.recordKinds.some((k) => k.value === kind)),
  };
  const errors = {};
  if (!values.name) errors.name = 'Enter their name.';
  if (!EMAIL.test(values.email)) errors.email = 'Enter an email address like name@example.com.';
  else if (await staff.staffByEmail(values.email)) errors.email = 'Someone already has an account with this email.';
  if (!values.role) errors.role = 'Choose a role.';
  if (values.role === 'field_worker' && !values.assignedKinds.length) errors.assignedKinds = 'Choose at least one kind of work for a field worker.';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const passwordProblem = staff.passwordProblem(password);
  if (passwordProblem) errors.password = passwordProblem;
  if (hasErrors(errors)) return renderStaff(req, res, { status: 422, values, errors, openForm: true });
  await staff.addStaff(req.staffUser.id, { ...values, password });
  done(res, '/office/staff', 'staff-added');
});

router.post('/office/staff/:id', requireStaff('staff.manage'), async (req, res, next) => {
  const person = await staff.getStaff(req.params.id);
  if (!person) return next();
  const changes = {};
  if (ROLES[req.body.role]) changes.role = req.body.role;
  if (req.body.active === 'yes' || req.body.active === 'no') changes.active = req.body.active === 'yes';
  if (req.body.updateKinds === 'yes') changes.assignedKinds = toList(req.body.assignedKinds).filter((kind) => mock.recordKinds.some((k) => k.value === kind));
  const result = await staff.updateStaff(req.staffUser.id, person.id, changes);
  if (result.error === 'last-admin') return done(res, '/office/staff', 'last-admin');
  done(res, '/office/staff', 'staff-updated');
});

// An administrator sets a new password and tells the person. It signs them
// out everywhere.
router.post('/office/staff/:id/password', requireStaff('staff.manage'), async (req, res, next) => {
  const person = await staff.getStaff(req.params.id);
  if (!person) return next();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const problem = staff.passwordProblem(password);
  if (problem) return renderStaff(req, res, { status: 422, passwordErrors: { [person.id]: problem } });
  await staff.setPassword(req.staffUser.id, person.id, password);
  done(res, '/office/staff', person.id === req.staffUser.id ? 'own-password-set' : 'password-set');
});

// Two-step sign-in: on, off, or reset (they set up their app again).
router.post('/office/staff/:id/mfa', requireStaff('staff.manage'), async (req, res, next) => {
  const action = ['on', 'off', 'reset'].includes(req.body.mfa) ? req.body.mfa : null;
  if (!action) return next();
  if (!await mfa.setMfa(req.staffUser.id, req.params.id, action)) return next();
  done(res, '/office/staff', `mfa-${action}`);
});

module.exports = router;
