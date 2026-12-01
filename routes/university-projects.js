// University Project Board: open problems for student teams, and applications.
// Scoring, approval, milestone funding and progress reports live in the admin
// site (later).

const express = require('express');
const content = require('../data/content');
const projectBoard = require('../data/university-projects');
const { LIMITS, validateProjectApplication, toApplicationRecord } = require('../lib/validation');

const router = express.Router();

const pillarTitle = (slug) => content.pillars.find((pillar) => pillar.slug === slug)?.title || '';
const withPillar = (problem) => ({ ...problem, pillarTitle: pillarTitle(problem.pillar) });
const formatDate = (iso) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
const formatUsd = (amount) => `US$${amount.toLocaleString('en-US')}`;

const forView = (problem) => ({
  ...withPillar(problem),
  applyByLabel: formatDate(problem.applyBy),
  fundingLabel: formatUsd(problem.funding),
  milestones: problem.milestones.map((milestone) => ({
    ...milestone,
    amountLabel: formatUsd(Math.round((problem.funding * milestone.release) / 100)),
  })),
});

router.get('/university-projects', (req, res) => {
  res.render('pages/university-projects', {
    pageTitle: 'University Projects',
    pageDescription: 'Open problems for university student teams, with funding released at milestones.',
    problems: projectBoard.listProblems().map(forView),
  });
});

function renderProblem(res, problem, { values = {}, errors = {}, status = 200 } = {}) {
  res.status(status).render('pages/university-project', {
    pageTitle: problem.title,
    pageDescription: problem.summary,
    problem: forView(problem),
    limits: LIMITS,
    values,
    errors,
  });
}

router.get('/university-projects/:slug', (req, res, next) => {
  const problem = projectBoard.findProblem(req.params.slug);
  if (!problem) return next();
  renderProblem(res, problem);
});

router.post('/university-projects/:slug', async (req, res, next) => {
  const problem = projectBoard.findProblem(req.params.slug);
  if (!problem) return next();

  const { values, errors } = validateProjectApplication(req.body);
  if (Object.keys(errors).length) return renderProblem(res, problem, { values, errors, status: 422 });

  await projectBoard.createApplication(toApplicationRecord(values, problem.slug));
  res.redirect(303, `/university-projects/${problem.slug}/applied`);
});

router.get('/university-projects/:slug/applied', (req, res, next) => {
  const problem = projectBoard.findProblem(req.params.slug);
  if (!problem) return next();
  res.render('pages/application-received', { pageTitle: 'Application received', problem: forView(problem) });
});

module.exports = router;
