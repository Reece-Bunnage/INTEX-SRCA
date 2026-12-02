const express = require('express');
const pages = require('../data/site-pages');
const { loadStaff, requireStaff } = require('../lib/staff-session');
const { homePageData, aboutPageData, accountabilityPageData, pillarPageData } = require('./pages');
const { pillars } = require('../data/content');
const { types, groups } = require('../data/site-sections');

const router = express.Router();
router.use('/office/website', loadStaff, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});

async function editor(res, key, extra = {}) {
  const versions = await pages.history(key);
  const current = versions.at(-1);
  res.status(extra.status || 200).render('staff/office/site-page', {
    staffMode: 'office', pageTitle: `Edit ${pages.definition(key).title}`,
    key, config: pages.definition(key), versions: versions.reverse(),
    values: current.content, baseVersion: current.version,
    errors: {}, conflict: null, saved: false, photoOptions: pages.photoOptions(),
    sectionTypes: types, availableTypes: [...(groups[pages.definition(key).sectionGroup] || []), 'text-photo'], ...extra,
  });
}

router.get('/office/website', requireStaff('content.view'), async (req, res) => {
  res.render('staff/office/site-pages', { staffMode: 'office', pageTitle: 'Website', pages: await pages.list() });
});

router.get('/office/website/:key', requireStaff('content.view'), async (req, res, next) => {
  if (!pages.definition(req.params.key)) return next();
  await editor(res, req.params.key, { saved: req.query.saved === '1' });
});

router.post('/office/website/:key', requireStaff('content.edit'), async (req, res, next) => {
  const result = await pages.save(req.params.key, req.body, req.staffUser.id);
  if (result.status === 404) return next();
  if (result.status !== 200) return editor(res, req.params.key, { ...result, baseVersion: req.body.baseVersion });
  res.redirect(303, `/office/website/${req.params.key}?saved=1${req.body.sectionAction ? '#f-sections' : ''}`);
});

router.post('/office/website/:key/restore/:version', requireStaff('content.edit'), async (req, res, next) => {
  const previous = await pages.revision(req.params.key, req.params.version);
  if (!previous) return next();
  const result = await pages.save(req.params.key, {
    ...previous.content, baseVersion: req.body.baseVersion,
    changeNote: `Restored version ${previous.version}`,
  }, req.staffUser.id);
  if (result.status !== 200) return editor(res, req.params.key, { ...result, baseVersion: req.body.baseVersion });
  res.redirect(303, `/office/website/${req.params.key}?saved=1`);
});

router.get('/office/website/:key/preview', requireStaff('content.view'), async (req, res, next) => {
  const key = req.params.key;
  const config = pages.definition(key);
  if (!config) return next();
  const draft = req.query.version === undefined ? await pages.latest(key) : await pages.revision(key, req.query.version);
  if (!config || !draft) return next();
  const builders = { home: homePageData, about: aboutPageData, accountability: accountabilityPageData };
  const data = config.pillarSlug
    ? await pillarPageData(pillars.find((pillar) => pillar.slug === config.pillarSlug), draft.content)
    : builders[key](draft.content);
  res.render(`pages/${config.view || key}`, {
    ...data,
    previewBanner: {
      text: `Draft preview: ${config.title}, version ${draft.version}. Not published.`,
      backHref: `/office/website/${key}`, pagePreview: true,
    },
  });
});

module.exports = router;
