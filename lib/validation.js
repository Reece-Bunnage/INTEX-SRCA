/**
 * Server-side validation for the public inquiry forms.
 *
 * Each validator returns { values, errors }:
 *   values: cleaned form values, safe to re-render into the form
 *   errors: { fieldName: 'Plain-language message' }, in form order, so the
 *           error summary lists problems top to bottom.
 */

const {
  supportOptions,
  givingRanges,
  interestAreas,
  partnershipTypes,
  contactInquiryTypes,
} = require('../data/content');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LIMITS = {
  name: 100,
  email: 254,
  organization: 150,
  equipmentDescription: 1000,
  message: 2000,
};

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const isChecked = (value) => value === 'yes';
const toList = (value) => (Array.isArray(value) ? value : value === undefined ? [] : [value]);
const valuesOf = (options) => new Set(options.map((option) => option.value ?? option.slug));

const SUPPORT_TYPES = valuesOf(supportOptions);
const GIVING_RANGES = valuesOf(givingRanges);
const INTERESTS = valuesOf(interestAreas);
const PARTNERSHIP_TYPES = valuesOf(partnershipTypes);
const CONTACT_TYPES = valuesOf(contactInquiryTypes);

function checkLength(errors, values, field, label) {
  if (values[field].length > LIMITS[field]) {
    errors[field] = `Keep your ${label} under ${LIMITS[field]} characters.`;
  }
}

function checkName(errors, values) {
  if (!values.name) errors.name = 'Enter your name.';
  else checkLength(errors, values, 'name', 'name');
}

function checkEmail(errors, values) {
  if (!values.email) errors.email = 'Enter your email address.';
  else if (values.email.length > LIMITS.email || !EMAIL_PATTERN.test(values.email)) {
    errors.email = 'Enter an email address like name@example.com.';
  }
}

function checkMessage(errors, values) {
  if (!values.message) errors.message = 'Write a short message so we know how to help.';
  else checkLength(errors, values, 'message', 'message');
}

function checkConsent(errors, values) {
  if (!values.consent) errors.consent = 'Tick this box so we have permission to reply to you.';
}

/** Donate / Get Involved form. Conditional fields depend on supportType. */
function validateSupportInquiry(body = {}) {
  const values = {
    supportType: text(body.supportType),
    name: text(body.name),
    email: text(body.email),
    organization: text(body.organization),
    givingRange: text(body.givingRange) || 'discuss',
    equipmentDescription: text(body.equipmentDescription),
    wantsInstructions: isChecked(body.wantsInstructions),
    partnershipType: text(body.partnershipType),
    interests: toList(body.interests).filter((value) => INTERESTS.has(value)),
    message: text(body.message),
    consent: isChecked(body.consent),
    newsletter: isChecked(body.newsletter),
  };
  const errors = {};
  const type = values.supportType;

  if (!SUPPORT_TYPES.has(type)) errors.supportType = 'Choose how you would like to help.';
  checkName(errors, values);
  checkEmail(errors, values);
  checkLength(errors, values, 'organization', 'organization name');

  if (type === 'financial' && !GIVING_RANGES.has(values.givingRange)) {
    errors.givingRange = 'Choose a giving range from the list.';
  }
  if (type === 'equipment') {
    if (!values.equipmentDescription) {
      errors.equipmentDescription = 'Describe the phone or equipment you would like to donate.';
    } else {
      checkLength(errors, values, 'equipmentDescription', 'description');
    }
  }
  if (type === 'partnership' && !PARTNERSHIP_TYPES.has(values.partnershipType)) {
    errors.partnershipType = 'Choose the kind of partnership you have in mind.';
  }

  checkMessage(errors, values);
  checkConsent(errors, values);

  return { values, errors };
}

/** Keep only the fields that apply to the chosen support option. */
function toSupportInquiryRecord(values) {
  const type = values.supportType;
  return {
    source: 'get-involved',
    inquiryType: type,
    name: values.name,
    email: values.email,
    organization: values.organization || null,
    message: values.message,
    consentToContact: values.consent,
    newsletter: values.newsletter,
    givingRange: type === 'financial' ? values.givingRange : null,
    equipmentDescription: type === 'equipment' ? values.equipmentDescription : null,
    wantsInstructions: type === 'equipment' ? values.wantsInstructions : null,
    partnershipType: type === 'partnership' ? values.partnershipType : null,
    interests: type === 'financial' || type === 'partnership' ? values.interests : [],
  };
}

/** Contact Us form. */
function validateContactInquiry(body = {}) {
  const values = {
    inquiryType: text(body.inquiryType),
    name: text(body.name),
    email: text(body.email),
    message: text(body.message),
    consent: isChecked(body.consent),
  };
  const errors = {};

  if (!CONTACT_TYPES.has(values.inquiryType)) errors.inquiryType = 'Choose what your message is about.';
  checkName(errors, values);
  checkEmail(errors, values);
  checkMessage(errors, values);
  checkConsent(errors, values);

  return { values, errors };
}

function toContactInquiryRecord(values) {
  return {
    source: 'contact',
    inquiryType: values.inquiryType,
    name: values.name,
    email: values.email,
    message: values.message,
    consentToContact: values.consent,
  };
}

module.exports = {
  LIMITS,
  validateSupportInquiry,
  toSupportInquiryRecord,
  validateContactInquiry,
  toContactInquiryRecord,
};
