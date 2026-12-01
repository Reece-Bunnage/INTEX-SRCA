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

const hasErrors = (errors) => Object.keys(errors).length > 0;

// ---------------------------------------------------------------- Home

router.get('/', (req, res) => {
  res.render('pages/home', {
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
    givingRanges: content.givingRanges,
    interestAreas: content.interestAreas,
    partnershipTypes: content.partnershipTypes,
    limits: LIMITS,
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
    values: {
      supportType: selected ? selected.slug : '',
      givingRange: 'discuss',
      wantsInstructions: true,
      interests: [],
    },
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
      'Where support goes: approved results, projects and stories from SRCA’s work in education, clean water and shelter, and job creation.',
    focusAreas: content.focusAreas,
    impactStats: content.impactStats,
    reportingPeriod: content.reportingPeriod,
    projects: content.projects,
    stories: content.stories,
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
