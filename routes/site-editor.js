const express = require('express');
const pages = require('../data/site-pages');
const { loadStaff, requireStaff } = require('../lib/staff-session');
const { homePageData, aboutPageData, accountabilityPageData, pillarPageData, ourWorkPageData, solomonIslandsPageData } = require('./pages');
const { pillars } = require('../data/content');
const { types, groups } = require('../data/site-sections');
const { validSlug, validPeriod } = require('../data/site-content-types');

const router = express.Router();

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-11" as "November 2026". */
const monthName = (period) => `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
router.use('/office/website', loadStaff, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});

async function editor(res, key, extra = {}) {
  const versions = await pages.history(key);
  const current = versions.at(-1);
  const config = pages.definition(key);
  const publication = await pages.publication(key);
  res.status(extra.status || 200).render('staff/office/site-page', {
    staffMode: 'office', pageTitle: `Edit ${pages.definition(key).title}`,
    key, config, versions: versions.reverse(), publication,
    values: current?.content || config.defaults, baseVersion: current?.version || 0,
    formAction: editPath(key), isNew: !current,
    errors: {}, conflict: null, saved: false, photoOptions: pages.photoOptions(), openSection: null, sectionDone: null, unsavedSections: false,
    sectionTypes: types, availableTypes: [...(groups[pages.definition(key).sectionGroup] || []), 'text-photo'], ...extra,
  });
}

function editPath(key) {
  const config = pages.definition(key);
  return config?.kind ? `/office/website/${config.kind === 'business' ? 'businesses' : 'results'}/${config.id}` : `/office/website/${key}`;
}
const paths = (suffix = '') => [`/office/website/:key${suffix}`, `/office/website/businesses/:managedId${suffix}`, `/office/website/results/:managedId${suffix}`];
/**
 * Which section to open after a section button, and what happened to it:
 * the added section, or the one moved; nothing for a removal.
 */
function sectionFocus(body, sections) {
  const action = typeof body.sectionAction === 'string' ? body.sectionAction : '';
  const verb = action.slice(0, action.indexOf(':'));
  const target = action.slice(action.indexOf(':') + 1);
  let id = null;
  if (verb === 'add') {
    let before = [];
    try { before = JSON.parse(body.sections || '[]').map((section) => section.id); } catch { before = []; }
    id = sections.map((section) => section.id).find((sid) => !before.includes(sid)) || null;
  } else if (verb === 'up' || verb === 'down') id = target;
  return { openSection: id, sectionDone: ['add', 'up', 'down', 'remove'].includes(verb) ? verb : null };
}
const keyFor = (req) => req.params.managedId
  ? `${req.path.includes('/businesses/') ? 'business' : 'results'}:${req.params.managedId}` : req.params.key;

// These collection routes precede the page-key route below.
for (const [collection, kind] of [['businesses', 'business'], ['results', 'results']]) {
  router.get(`/office/website/${collection}`, requireStaff('content.view'), async (req, res) => {
    res.render('staff/office/site-managed-list', { staffMode: 'office', pageTitle: kind === 'business' ? 'Business profiles' : 'Results reports',
      kind, collection, items: await pages.managedList(kind), editPath });
  });
  router.get(`/office/website/${collection}/new`, requireStaff('content.edit'), async (req, res) => {
    const id = kind === 'business' ? 'draft' : new Date().toISOString().slice(0, 7);
    await editor(res, `${kind}:${id}`, { isNew: true, baseVersion: 0, values: { ...pages.baseline(`${kind}:${id}`), ...(kind === 'business' ? { slug: '' } : {}) },
      formAction: `/office/website/${collection}` });
  });
  router.post(`/office/website/${collection}`, requireStaff('content.edit'), async (req, res) => {
    const id = kind === 'business' ? req.body.slug : req.body.period;
    const field = kind === 'business' ? 'slug' : 'period';
    const refuse = (message) => {
      const fallback = `${kind}:${kind === 'business' ? 'draft' : new Date().toISOString().slice(0, 7)}`;
      return editor(res, fallback, { status: 422, isNew: true, baseVersion: 0, values: { ...pages.baseline(fallback), ...req.body },
        errors: { [field]: message }, formAction: `/office/website/${collection}` });
    };
    if (!(kind === 'business' ? validSlug(id) : validPeriod(id))) return refuse('Choose a valid unique identifier.');
    const key = `${kind}:${id}`;
    // A month or identifier that is already in use (including the built-in
    // November 2026 results) is a duplicate, not a save conflict: say so.
    if ((await pages.history(key)).length) {
      return refuse(kind === 'business'
        ? `A business profile with the identifier “${id}” already exists. Open it from Business profiles to edit it, or choose a different identifier.`
        : `A results report for ${monthName(id)} already exists. Open it from Results reports to edit it, or choose a different month.`);
    }
    const result = await pages.save(key, { ...req.body, baseVersion: 0 }, req.staffUser.id);
    if (result.status !== 200) return editor(res, key, { ...result, values: result.values,
      baseVersion: 0, isNew: true, formAction: `/office/website/${collection}` });
    res.redirect(303, `${editPath(key)}?saved=1`);
  });
}

router.get('/office/website', requireStaff('content.view'), async (req, res) => {
  res.render('staff/office/site-pages', { staffMode: 'office', pageTitle: 'Website', pages: await pages.list() });
});

router.get(paths(), requireStaff('content.view'), async (req, res, next) => {
  const key = keyFor(req);
  if (!pages.definition(key) || !(await pages.latest(key))) return next();
  await editor(res, key, { saved: req.query.saved === '1', publicationDone: req.query.publicationDone });
});

router.post(paths(), requireStaff('content.edit'), async (req, res, next) => {
  const key = keyFor(req);
  // Section buttons (add, move, remove) change the form on screen only.
  // Nothing is saved until Save draft, so each version is one real save.
  if (req.body.sectionAction) {
    const checked = pages.validate(key, req.body);
    if (!checked) return next();
    const failed = Object.keys(checked.errors).length > 0;
    return editor(res, key, { status: failed ? 422 : 200, values: checked.values, errors: checked.errors,
      baseVersion: req.body.baseVersion, unsavedSections: !failed, ...(failed ? {} : sectionFocus(req.body, checked.values.sections)) });
  }
  const result = await pages.save(key, req.body, req.staffUser.id);
  if (result.status === 404) return next();
  if (result.status !== 200) return editor(res, key, { ...result, baseVersion: req.body.baseVersion });
  res.redirect(303, `${editPath(key)}?saved=1`);
});

router.post(paths('/restore/:version'), requireStaff('content.edit'), async (req, res, next) => {
  const key = keyFor(req);
  const previous = await pages.revision(key, req.params.version);
  if (!previous) return next();
  const result = await pages.save(key, {
    ...previous.content, baseVersion: req.body.baseVersion,
    changeNote: `Restored version ${previous.version}`,
  }, req.staffUser.id);
  if (result.status !== 200) return editor(res, key, { ...result, baseVersion: req.body.baseVersion });
  res.redirect(303, `${editPath(key)}?saved=1`);
});

for (const action of ['publish', 'unpublish']) {
  router.post(paths(`/${action}`), requireStaff('content.publish'), async (req, res, next) => {
    const key = keyFor(req);
    const result = await pages.setPublication(key, req.body, req.staffUser.id, action === 'publish');
    if (result.status === 404) return next();
    if (result.status !== 200) return editor(res, key, result);
    res.redirect(303, `${editPath(key)}?publicationDone=${action}`);
  });
}

router.get(paths('/preview'), requireStaff('content.view'), async (req, res, next) => {
  const key = keyFor(req);
  const config = pages.definition(key);
  if (!config) return next();
  const draft = req.query.version === undefined ? await pages.latest(key) : await pages.revision(key, req.query.version);
  if (!config || !draft) return next();
  const builders = { home: homePageData, about: aboutPageData, accountability: accountabilityPageData, 'solomon-islands': solomonIslandsPageData };
  let data;
  if (config.kind) {
    const snapshot = await pages.publicSnapshot('home');
    // A results preview shows the draft report plus approved field entries after its month.
    if (config.kind === 'results') {
      snapshot.report = draft.content;
      snapshot.fieldResults = await require('../data/field-results').publicFieldResults(draft.content);
    }
    else snapshot.businesses = [...snapshot.businesses.filter((item) => item.slug !== config.id), {
      ...draft.content, kind: 'business', pillar: 'job-creation',
      coords: { lat: draft.content.latitude, lon: draft.content.longitude },
      image: '/img/scene-market.svg', imageAlt: 'Illustration of a small market stall.',
    }];
    data = config.kind === 'results' ? await homePageData(undefined, snapshot) : await ourWorkPageData(snapshot);
  } else data = config.pillarSlug
    ? await pillarPageData(pillars.find((pillar) => pillar.slug === config.pillarSlug), draft.content)
    : await builders[key](draft.content);
  res.render(`pages/${config.view || key}`, {
    ...data,
    previewBanner: {
      text: `Draft preview: ${config.title}, version ${draft.version}. Not published.`,
      backHref: editPath(key), pagePreview: true,
    },
  });
});

module.exports = router;
