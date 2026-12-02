const express = require('express');
const supporters = require('../data/supporters');
const staff = require('../data/staff');
const content = require('../data/content');
const { loadStaff, requireStaff } = require('../lib/staff-session');
const { flashFromQuery } = require('../lib/staff-flash');
const { can } = require('../lib/permissions');
const { STAGES, journey, contactRows, profile } = require('../lib/crm');

const router = express.Router();
const trim = (value) => typeof value === 'string' ? value.trim() : '';
const when = (iso) => iso ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Denver' }).format(new Date(iso)) : 'Not recorded';
const day = (iso) => iso ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: iso.length > 10 ? 'America/Denver' : 'UTC' }).format(new Date(iso.length > 10 ? iso : `${iso}T12:00:00Z`)) : 'Not scheduled';
router.use('/office/contacts', loadStaff, flashFromQuery, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/office/contacts', requireStaff('supporters.view'), async (req, res) => {
  const queues = ['all', 'mine', 'due', 'active', 'completed'];
  const filters = {
    q: trim(req.query.q).slice(0, 100), queue: queues.includes(req.query.queue) ? req.query.queue : 'all',
    type: content.inquiryTypes.some((type) => type.value === req.query.type) ? req.query.type : '',
    stage: STAGES.some((stage) => stage.value === req.query.stage) ? req.query.stage : '',
  };
  const inquiries = await supporters.listInquiries();
  const all = contactRows(await supporters.listContacts(), await Promise.all(inquiries.map((item) => supporters.getInquiry(item.id))));
  const matchesQueue = (row, queue) => queue === 'mine' ? row.inquiries.some((item) => item.assignedTo === req.staffUser.id && !item.journey.terminal)
    : queue === 'due' ? row.dueCount > 0 : queue === 'active' ? row.activeCount > 0 : queue === 'completed' ? row.completedCount > 0 : true;
  const rows = all.filter((row) => matchesQueue(row, filters.queue))
    .filter((row) => !filters.q || [row.name, row.email, row.phone, row.organization].join(' ').toLowerCase().includes(filters.q.toLowerCase()))
    .filter((row) => (!filters.type && !filters.stage) || row.inquiries.some((item) => (!filters.type || item.inquiryType === filters.type) && (!filters.stage || item.journey.stage === filters.stage)));
  const url = (changes) => `/office/contacts?${new URLSearchParams(Object.entries({ ...filters, ...changes }).filter(([, value]) => value))}`;
  res.render('staff/office/crm-contacts', {
    staffMode: 'office', pageTitle: 'Contacts', rows, filters, url, when, day,
    inquiryTypes: content.inquiryTypes, stages: STAGES,
    queues: queues.map((key) => ({ key, label: {all:'All contacts',mine:'My contacts',due:'Follow-up due',active:'Active relationships',completed:'Support completed'}[key], count: all.filter((row) => matchesQueue(row, key)).length })),
    summary: { contacts: all.length, inquiries: all.reduce((n, row) => n + row.inquiries.length, 0), due: all.filter((row) => row.dueCount).length, completed: all.filter((row) => row.completedCount).length },
  });
});

async function renderProfile(req, res, data, extra = {}) {
  const tab = req.query.tab === 'inquiries' ? 'inquiries' : 'activity';
  const activity = ['all', 'inquiry', 'note', 'update', 'email'].includes(req.query.activity) ? req.query.activity : 'all';
  res.status(extra.status || 200).render('staff/office/crm-contact', {
    staffMode: 'office', pageTitle: data.contact.name, ...data,
    tab, activity, when, day, staff: await staff.reviewers(), errors: {},
    values: data.selected ? {
      stage: data.journey.stage, baseVersion: data.journey.version,
      assignedTo: data.selected.assignedTo || '', followUpOn: data.selected.followUpOn || '', followUpNote: data.selected.followUpNote || '', stageNote: '', note: '',
    } : {},
    ...extra,
  });
}

const loadProfile = (req, selectedId) => profile(supporters, req.params.id, selectedId, can(req.staffUser, 'emails.view'));
router.get('/office/contacts/:id', requireStaff('supporters.view'), async (req, res, next) => {
  const data = await loadProfile(req, req.query.inquiry);
  if (!data) return next();
  renderProfile(req, res, data);
});

router.post('/office/contacts/:id/journey', requireStaff('supporters.edit'), async (req, res, next) => {
  if (!req.body.inquiryId) return next();
  const data = await loadProfile(req, req.body.inquiryId);
  if (!data || !data.selected) return next();
  const values = {
    stage: trim(req.body.stage), assignedTo: trim(req.body.assignedTo), followUpOn: trim(req.body.followUpOn),
    followUpNote: trim(req.body.followUpNote), stageNote: trim(req.body.stageNote), baseVersion: trim(req.body.baseVersion), note: '',
  };
  const errors = {};
  if (!STAGES.some((stage) => stage.value === values.stage)) errors.stage = 'Choose a stage from the list.';
  if (values.assignedTo && !(await staff.reviewers()).some((person) => String(person.id) === values.assignedTo)) errors.assignedTo = 'Choose an owner from the list.';
  const date = values.followUpOn;
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0,10) !== date)) errors.followUpOn = 'Enter a valid follow-up date.';
  if (values.followUpNote.length > 300) errors.followUpNote = 'Use 300 characters or fewer.';
  if (values.stageNote.length > 2000) errors.stageNote = 'Use 2,000 characters or fewer.';
  if (Object.keys(errors).length) return renderProfile(req, res, data, { status: 422, values, errors });
  const result = await supporters.recordInquiryJourney(req.staffUser.id, data.selected.id, {
    stage: values.stage, note: values.stageNote, baseVersion: values.baseVersion,
    assignedTo: values.assignedTo ? Number(values.assignedTo) : null, followUpOn: date || null, followUpNote: values.followUpNote,
  });
  if (result.error) {
    if (result.error === 'conflict') return renderProfile(req, res, data, { status: 409, values, errors: { baseVersion: 'Someone updated this inquiry. Copy your edits, then reload this contact before saving.' } });
    return renderProfile(req, res, data, { status: 422, values, errors: { stageNote: 'Add a note when recording completion, closing an inquiry, or moving it to an earlier stage.' } });
  }
  res.redirect(303, `/office/contacts/${data.contact.id}?inquiry=${data.selected.id}&done=journey-updated`);
});

router.post('/office/contacts/:id/notes', requireStaff('supporters.edit'), async (req, res, next) => {
  if (!req.body.inquiryId) return next();
  const data = await loadProfile(req, req.body.inquiryId);
  if (!data || !data.selected) return next();
  const note = trim(req.body.note);
  if (!note || note.length > 2000) return renderProfile(req, res, data, {status:422, errors:{note:'Enter a staff note of 1–2,000 characters.'}, values: { stage: data.journey.stage, baseVersion: data.journey.version, assignedTo: data.selected.assignedTo || '', followUpOn: data.selected.followUpOn || '', followUpNote: data.selected.followUpNote || '', stageNote: '', note }});
  await supporters.addNote(req.staffUser.id, data.selected.id, note);
  res.redirect(303, `/office/contacts/${data.contact.id}?inquiry=${data.selected.id}&done=note-added#crm-activity`);
});

module.exports = router;
