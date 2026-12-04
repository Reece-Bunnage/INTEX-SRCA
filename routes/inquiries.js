// The inquiry form: Get Involved, the three audience paths, and Contact.
// Every version uses one form and one validator (lib/validation.js).

const express = require('express');
const content = require('../data/content');
const inquiries = require('../data/inquiries');
const triage = require('../data/triage');
const projectBoard = require('../data/university-projects');
const countries = require('../data/countries');
const { LIMITS, validateInquiry, toInquiryRecord } = require('../lib/validation');

const router = express.Router();

const isOption = (options, value) => options.some((option) => option.value === value);
const findAudiencePath = (slug) => content.audiencePaths.find((path) => path.slug === slug) || null;
const hasErrors = (errors) => Object.keys(errors).length > 0;
const isLegacyAudience = (slug) => ['donors', 'businesses'].includes(slug);

/**
 * Stores an inquiry. It appears in the office's Messages, where staff reply
 * with an email that's already written for them (data/email-templates.js).
 * Triage suggestions (data/triage.js) are worked out afterwards, in the
 * background, so the person never waits for them.
 */
async function saveInquiry(record) {
  const saved = await inquiries.createInquiry(record);
  triage.queueTriage(saved.id);
  return saved;
}

/** An empty form, with the inquiry type and support type filled in where known. */
function defaultInquiryValues({ inquiryType = '', supportType = '' } = {}) {
  return {
    inquiryType: isOption(content.inquiryTypes, inquiryType) ? inquiryType : '',
    supportType: isOption(content.supportTypes, supportType) ? supportType : '',
    pillars: [],
    givingRange: '', // required for donors and funders offering financial support
    wantsInstructions: true,
  };
}

/** Everything the inquiry form partial needs, plus page-specific data. */
function renderInquiryPage(res, view, { status = 200, values, errors = {}, ...data }) {
  res.status(status).render(view, {
    inquiryTypes: content.inquiryTypes,
    supportTypes: content.supportTypes,
    pillarInterests: content.pillarInterests,
    givingRanges: content.givingRanges,
    countryGroups: { common: countries.commonCountries, other: countries.otherCountries },
    limits: LIMITS,
    values,
    errors,
    ...data,
  });
}

// ------------------------------------------------------------ Get Involved

function renderGetInvolved(res, options) {
  renderInquiryPage(res, 'pages/get-involved', {
    pageTitle: 'Get Involved',
    pageDescription: 'Ways to support SR&C: donors, universities, businesses, funders and volunteers. Start with a short inquiry.',
    pageScripts: ['/js/inquiry-form.js'],
    audiencePaths: content.audiencePaths,
    otherWays: content.otherWays,
    openProblemCount: projectBoard.listProblems().length,
    formAction: '/get-involved',
    sourcePage: '/get-involved',
    ...options,
  });
}

router.get('/donate', (req, res) => res.redirect(301, '/get-involved'));

router.get('/get-involved', (req, res) => {
  renderGetInvolved(res, {
    values: defaultInquiryValues({ inquiryType: req.query.type, supportType: req.query.support }),
  });
});

router.post('/get-involved', async (req, res) => {
  const { values, errors } = validateInquiry(req.body);
  if (hasErrors(errors)) return renderGetInvolved(res, { values, errors, status: 422 });

  await saveInquiry(toInquiryRecord(values, '/get-involved'));
  res.redirect(303, `/get-involved/thank-you?support=${encodeURIComponent(values.supportType)}`);
});

router.get('/get-involved/thank-you', (req, res) => {
  res.render('pages/thank-you', {
    pageTitle: 'Inquiry received',
    support: content.supportTypes.find((type) => type.value === req.query.support) || null,
  });
});

// ------------------------------------------- Paths: donors, universities, businesses

function renderAudiencePath(res, audiencePath, options) {
  renderInquiryPage(res, 'pages/get-involved-path', {
    pageTitle: audiencePath.label,
    pageDescription: audiencePath.lead,
    pageScripts: ['/js/inquiry-form.js'],
    audiencePath,
    formAction: `/get-involved/${audiencePath.slug}`,
    sourcePage: `/get-involved/${audiencePath.slug}`,
    ...options,
  });
}

router.get('/get-involved/:audience', (req, res, next) => {
  const audiencePath = findAudiencePath(req.params.audience);
  if (!audiencePath) return next();
  if (isLegacyAudience(audiencePath.slug)) {
    const query = new URLSearchParams({
      type: audiencePath.inquiryType,
      support: isOption(content.supportTypes, req.query.support) ? req.query.support : audiencePath.supportType,
    });
    return res.redirect(301, `/get-involved?${query}#inquiry`);
  }
  renderAudiencePath(res, audiencePath, { values: defaultInquiryValues(audiencePath) });
});

router.post('/get-involved/:audience', async (req, res, next) => {
  const audiencePath = findAudiencePath(req.params.audience);
  if (!audiencePath) return next();

  const { values, errors } = validateInquiry(req.body);
  if (hasErrors(errors)) {
    // Preserve input from previously opened forms, using the current page.
    if (isLegacyAudience(audiencePath.slug)) return renderGetInvolved(res, { values, errors, status: 422 });
    return renderAudiencePath(res, audiencePath, { values, errors, status: 422 });
  }

  // The source page comes from the route, not from the hidden form field.
  await saveInquiry(toInquiryRecord(values, `/get-involved/${audiencePath.slug}`));
  res.redirect(303, `/get-involved/thank-you?support=${encodeURIComponent(values.supportType)}`);
});

// ------------------------------------------------------------------ Contact

// Contact details only. Inquiries go through the form on Get Involved.
router.get('/contact', (req, res) => {
  res.render('pages/contact', {
    pageTitle: 'Contact Us',
    pageDescription: 'How to reach the SR&C team by email, phone or post.',
    contactDetails: content.contactDetails,
  });
});

module.exports = router;
