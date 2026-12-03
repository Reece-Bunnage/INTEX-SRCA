// Donor updates: drafts built from approved field entries and published
// stories for a period (data/donor-updates.js). Every figure links to the
// entries it was calculated from.

const express = require('express');
const updates = require('../data/donor-updates');
const { loadStaff, requireStaff } = require('../lib/staff-session');
const { flashFromQuery } = require('../lib/staff-flash');
const { can } = require('../lib/permissions');

const router = express.Router();
router.use('/office/updates', loadStaff, flashFromQuery);

const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const dateOnly = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmt = {
  when: (iso) => (iso ? dateTime.format(new Date(iso)) : '—'),
  day: (iso) => (iso ? dateOnly.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)) : '—'),
};
const page = (res, view, data = {}) =>
  res.status(data.status || 200).render(`staff/office/${view}`, { staffMode: 'office', errors: {}, values: {}, fmt, ...data });
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** Quick choices for the period: this month so far, last month, the last three months. */
function presets(now = new Date()) {
  const day = (date) => date.toISOString().slice(0, 10);
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return [
    { label: 'This month so far', start: day(new Date(Date.UTC(y, m, 1))), end: day(now) },
    { label: 'Last month', start: day(new Date(Date.UTC(y, m - 1, 1))), end: day(new Date(Date.UTC(y, m, 0))) },
    { label: 'Last three months', start: day(new Date(Date.UTC(y, m - 3, 1))), end: day(new Date(Date.UTC(y, m, 0))) },
  ];
}

/** Where the public site lives, for story links in the copy-and-paste text. */
const siteUrl = (req) => process.env.PUBLIC_SITE_URL || `${req.secure || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http'}://${req.get('host')}`;

async function renderList(req, res, extra = {}) {
  const choices = presets();
  page(res, 'updates', {
    pageTitle: 'Donor updates',
    list: await updates.listUpdates(),
    presets: choices,
    values: { start: text(req.query.start, 10) || choices[0].start, end: text(req.query.end, 10) || choices[0].end, title: '' },
    canEdit: can(req.staffUser, 'content.edit'),
    ...extra,
  });
}

router.get('/office/updates', requireStaff('content.view'), (req, res) => renderList(req, res));

router.post('/office/updates', requireStaff('content.edit'), async (req, res) => {
  const values = { start: text(req.body.start, 10), end: text(req.body.end, 10), title: text(req.body.title, 150) };
  const period = updates.checkPeriod(values.start, values.end);
  if (period.error) return renderList(req, res, { status: 422, values, errors: { start: period.error } });
  const id = await updates.createUpdate(req.staffUser.id, { start: period.start, end: period.end, title: values.title });
  res.redirect(303, `/office/updates/${id}?done=update-created`);
});

async function renderUpdate(req, res, update, extra = {}) {
  const body = extra.values ? extra.values.body : update.body;
  page(res, 'update', {
    pageTitle: update.title,
    update,
    html: updates.toHtml({ ...update, body }),
    plainText: updates.toText(update, siteUrl(req)),
    untraced: updates.untracedNumbers(body),
    values: { title: update.title, body: update.body },
    canEdit: can(req.staffUser, 'content.edit'),
    canDelete: can(req.staffUser, 'content.delete'),
    aiEnabled: updates.aiConfigured(),
    ...extra,
  });
}

router.get('/office/updates/:id', requireStaff('content.view'), async (req, res, next) => {
  const update = await updates.getUpdate(req.params.id);
  if (!update) return next();
  renderUpdate(req, res, update);
});

router.post('/office/updates/:id', requireStaff('content.edit'), async (req, res, next) => {
  const update = await updates.getUpdate(req.params.id);
  if (!update) return next();
  const values = { title: text(req.body.title, 150), body: typeof req.body.body === 'string' ? req.body.body.replace(/\r\n/g, '\n').slice(0, 20000) : '' };
  const errors = {};
  if (!values.title) errors.title = 'Enter a title.';
  if (!values.body.trim()) errors.body = 'Enter the text of the update.';
  else {
    const problem = updates.tokenProblems(values.body, update);
    if (problem) errors.body = problem;
  }
  // Wording from Gemini is checked again when it is saved.
  const fromAi = req.body.source === 'ai';
  if (fromAi && !errors.body) {
    const problems = updates.aiProblems(values.body, update);
    if (problems.length) errors.body = problems.join(' ');
  }
  if (Object.keys(errors).length) return renderUpdate(req, res, update, { status: 422, values, errors });
  const model = text(req.body.model, 60).replace(/[^\w.-]/g, '');
  await updates.saveUpdate(req.staffUser.id, update.id, values,
    fromAi ? `Used wording suggested by Google Gemini (${model || 'unknown model'})` : 'Edited the donor update');
  res.redirect(303, `/office/updates/${update.id}?done=${fromAi ? 'update-ai-used' : 'update-saved'}`);
});

// Better wording from Gemini: shown next to the current text; nothing is
// saved unless staff choose to use it.
router.post('/office/updates/:id/ai', requireStaff('content.edit'), async (req, res, next) => {
  const update = await updates.getUpdate(req.params.id);
  if (!update || !updates.aiConfigured()) return next();
  const result = await updates.suggestWording(update);
  if (result.error) return renderUpdate(req, res, update, { aiError: result });
  renderUpdate(req, res, update, { aiSuggestion: { ...result, html: updates.toHtml({ ...update, body: result.body }) } });
});

router.post('/office/updates/:id/delete', requireStaff('content.delete'), async (req, res, next) => {
  if (!await updates.deleteUpdate(req.staffUser.id, req.params.id)) return next();
  res.redirect(303, '/office/updates?done=update-deleted');
});

// The field entries behind one figure. Names are shown only to staff who may
// see personal details, like the reports themselves.
router.get('/office/updates/:id/figures/:key', requireStaff('content.view'), async (req, res, next) => {
  const result = await updates.figureSources(req.params.id, req.params.key);
  if (!result) return next();
  const showNames = can(req.staffUser, 'records.evidence');
  page(res, 'update-sources', {
    pageTitle: result.figure.label,
    ...result,
    entries: result.entries.map((entry) => (showNames ? entry : { ...entry, title: entry.kindLabel })),
    canOpenReports: can(req.staffUser, 'records.view'),
  });
});

module.exports = router;
