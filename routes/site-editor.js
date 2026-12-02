const express = require('express');
const pages = require('../data/site-pages');
const { loadStaff, requireStaff } = require('../lib/demo-session');
const { homePageData, aboutPageData } = require('./pages');

const router = express.Router();
router.use('/office/website', loadStaff, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});

function editor(res, key, extra = {}) {
  const current = pages.latest(key);
  res.status(extra.status || 200).render('staff/office/site-page', {
    staffMode: 'office', pageTitle: `Edit ${pages.definition(key).title}`,
    key, config: pages.definition(key), versions: pages.history(key).reverse(),
    values: current.content, baseVersion: current.version,
    errors: {}, conflict: null, saved: false, photoOptions: pages.photoOptions(), ...extra,
  });
}

router.get('/office/website', requireStaff('content.view'), (req, res) => {
  res.render('staff/office/site-pages', { staffMode: 'office', pageTitle: 'Website', pages: pages.list() });
});

router.get('/office/website/:key', requireStaff('content.view'), (req, res, next) => {
  if (!pages.definition(req.params.key)) return next();
  editor(res, req.params.key, { saved: req.query.saved === '1' });
});

router.post('/office/website/:key', requireStaff('content.edit'), (req, res, next) => {
  const result = pages.save(req.params.key, req.body, req.staffUser.name);
  if (result.status === 404) return next();
  if (result.status !== 200) return editor(res, req.params.key, { ...result, baseVersion: req.body.baseVersion });
  res.redirect(303, `/office/website/${req.params.key}?saved=1`);
});

router.post('/office/website/:key/restore/:version', requireStaff('content.edit'), (req, res, next) => {
  const previous = pages.revision(req.params.key, req.params.version);
  if (!previous) return next();
  const result = pages.save(req.params.key, {
    ...previous.content, baseVersion: req.body.baseVersion,
    changeNote: `Restored version ${previous.version}`,
  }, req.staffUser.name);
  if (result.status !== 200) return editor(res, req.params.key, { ...result, baseVersion: req.body.baseVersion });
  res.redirect(303, `/office/website/${req.params.key}?saved=1`);
});

router.get('/office/website/:key/preview', requireStaff('content.view'), (req, res, next) => {
  const key = req.params.key;
  const config = pages.definition(key);
  const draft = req.query.version === undefined ? pages.latest(key) : pages.revision(key, req.query.version);
  if (!config || !draft) return next();
  const build = key === 'home' ? homePageData : aboutPageData;
  res.render(`pages/${key}`, {
    ...build(draft.content),
    previewBanner: {
      text: `Draft preview: ${config.title}, version ${draft.version}. Not published.`,
      backHref: `/office/website/${key}`, pagePreview: true,
    },
  });
});

module.exports = router;
