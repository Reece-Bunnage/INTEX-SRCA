const express = require('express');
const content = require('../data/content');
const inquiries = require('../data/inquiries');
const {
  LIMITS,
  validateSupportInquiry,
  toSupportInquiryRecord,
  validateContactInquiry,
  toContactInquiryRecord,
} = require('../lib/validation');

const router = express.Router();

const findSupportOption = (slug) =>
  content.supportOptions.find((option) => option.slug === slug) || null;

const findAudiencePath = (slug) =>
  content.audiencePaths.find((path) => path.slug === slug) || null;

// Starting values for an empty inquiry form.
const defaultSupportValues = (supportType = '', partnershipType = '') => ({
  supportType,
  partnershipType,
  givingRange: 'discuss',
  wantsInstructions: true,
  interests: [],
});

// Lists every version of the inquiry form needs.
const supportFormOptions = () => ({
  givingRanges: content.givingRanges,
  interestAreas: content.interestAreas,
  partnershipTypes: content.partnershipTypes,
  limits: LIMITS,
});

const hasErrors = (errors) => Object.keys(errors).length > 0;

// ---------------------------------------------------------------- Home

router.get('/', (req, res) => {
  res.render('pages/home', {
    audiencePaths: content.audiencePaths,
    focusAreas: content.focusAreas,
    impactStats: content.impactStats,
    reportingPeriod: content.reportingPeriod,
    stories: content.stories,
  });
});

// ---------------------------------------------------- Donate / Get Involved

function renderGetInvolved(res, { selected, values, errors = {}, status = 200 }) {
  res.status(status).render('pages/get-involved', {
    pageTitle: 'Donate / Get Involved',
    pageDescription:
      'Support SRCA with a financial gift, a phone or equipment donation, or your expertise. Start with a short inquiry.',
    pageScripts: ['/js/get-involved.js'],
    supportOptions: content.supportOptions,
    audiencePaths: content.audiencePaths,
    ...supportFormOptions(),
    formAction: '/get-involved',
    selected,
    values,
    errors,
  });
}

router.get('/donate', (req, res) => res.redirect(301, '/get-involved'));

router.get('/get-involved', (req, res) => {
  const selected = findSupportOption(req.query.type);
  renderGetInvolved(res, {
    selected,
    values: defaultSupportValues(selected ? selected.slug : ''),
  });
});

router.post('/get-involved', async (req, res) => {
  const { values, errors } = validateSupportInquiry(req.body);

  if (hasErrors(errors)) {
    return renderGetInvolved(res, {
      selected: findSupportOption(values.supportType),
      values,
      errors,
      status: 422,
    });
  }

  await inquiries.createInquiry(toSupportInquiryRecord(values));
  res.redirect(303, `/get-involved/thank-you?type=${encodeURIComponent(values.supportType)}`);
});

router.get('/get-involved/thank-you', (req, res) => {
  res.render('pages/thank-you', {
    pageTitle: 'Inquiry received',
    option: findSupportOption(req.query.type),
  });
});

// ------------------------- Audience paths: donors, universities, businesses
// Each path ends at the same inquiry form, with the inquiry type filled in.

function renderAudiencePath(res, { audiencePath, values, errors = {}, status = 200 }) {
  res.status(status).render('pages/get-involved-path', {
    pageTitle: audiencePath.label,
    pageDescription: audiencePath.lead,
    audiencePath,
    ...supportFormOptions(),
    formAction: `/get-involved/${audiencePath.slug}`,
    selected: findSupportOption(audiencePath.supportType),
    values,
    errors,
  });
}

router.get('/get-involved/:audience', (req, res, next) => {
  const audiencePath = findAudiencePath(req.params.audience);
  if (!audiencePath) return next();
  renderAudiencePath(res, {
    audiencePath,
    values: defaultSupportValues(audiencePath.supportType, audiencePath.partnershipType),
  });
});

router.post('/get-involved/:audience', async (req, res, next) => {
  const audiencePath = findAudiencePath(req.params.audience);
  if (!audiencePath) return next();

  // The path decides the support option; ignore whatever the form posted.
  const { values, errors } = validateSupportInquiry({ ...req.body, supportType: audiencePath.supportType });

  if (hasErrors(errors)) {
    return renderAudiencePath(res, { audiencePath, values, errors, status: 422 });
  }

  await inquiries.createInquiry({
    ...toSupportInquiryRecord(values),
    source: `get-involved/${audiencePath.slug}`,
  });
  res.redirect(303, `/get-involved/thank-you?type=${encodeURIComponent(audiencePath.supportType)}`);
});

// --------------------------------------------------------------- About

router.get('/about', (req, res) => {
  res.render('pages/about', {
    pageTitle: 'About Us',
    pageDescription:
      'Who SRCA is, why it exists, and how it works with communities in the Solomon Islands.',
    focusAreas: content.focusAreas,
  });
});

// ---------------------------------------------------------- Our Impact

router.get('/impact', (req, res) => {
  res.render('pages/impact', {
    pageTitle: 'Our Impact',
    pageDescription:
      'SRCA’s work in education, basic human needs and job creation, and the businesses it supports.',
    pillars: content.pillars,
    businesses: content.businesses,
  });
});

// Our work: one page per pillar.
router.get('/impact/:pillar', (req, res, next) => {
  const pillar = content.pillars.find((p) => p.slug === req.params.pillar);
  if (!pillar) return next();
  res.render('pages/impact-pillar', {
    pageTitle: `${pillar.title} · Our Impact`,
    pageDescription: `SRCA’s ${pillar.title.toLowerCase()} work: goals, projects, photos, success stories and results.`,
    pillar,
  });
});

// ------------------------------------------------------------- Contact

function renderContact(res, { values, errors = {}, status = 200 }) {
  res.status(status).render('pages/contact', {
    pageTitle: 'Contact Us',
    pageDescription: 'Get in touch with the SRCA team about our work, a donation, or a partnership.',
    contactDetails: content.contactDetails,
    contactInquiryTypes: content.contactInquiryTypes,
    limits: LIMITS,
    values,
    errors,
  });
}

router.get('/contact', (req, res) => {
  renderContact(res, { values: { inquiryType: 'general' } });
});

router.post('/contact', async (req, res) => {
  const { values, errors } = validateContactInquiry(req.body);

  if (hasErrors(errors)) {
    return renderContact(res, { values, errors, status: 422 });
  }

  await inquiries.createInquiry(toContactInquiryRecord(values));
  res.redirect(303, '/contact/thank-you');
});

router.get('/contact/thank-you', (req, res) => {
  res.render('pages/thank-you', { pageTitle: 'Message received', option: null });
});

module.exports = router;
