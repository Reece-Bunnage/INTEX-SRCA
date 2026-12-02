// University Projects: the "Anyone, Anywhere" challenge (SR&C BYU presentation,
// November 2026). Teams email their pitch as a PDF, so the page has no form.
// The older demo problem pages were removed; their addresses forward here.

const express = require('express');
const projectBoard = require('../data/university-projects');

const router = express.Router();
const PATH = '/university-projects';

router.get(PATH, (req, res) => {
  res.render('pages/university-projects', {
    pageTitle: 'University Projects',
    pageDescription: projectBoard.challenge.summary,
    pageScripts: ['/js/copy-email.js'],
    challenge: projectBoard.challenge,
  });
});

// Old addresses: the challenge's own page, its old confirmation page, and the
// removed demo problems.
router.get(`${PATH}/:slug`, (req, res, next) => {
  const { slug } = req.params;
  if (slug === projectBoard.challenge.slug || slug === 'submitted' || projectBoard.findProblem(slug)) {
    return res.redirect(301, PATH);
  }
  next();
});

module.exports = router;
