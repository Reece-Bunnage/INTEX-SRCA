/**
 * Server-side validation for the public forms.
 *
 * Each validator returns { values, errors }:
 *   values: cleaned form values, safe to re-render into the form
 *   errors: { fieldName: 'Plain-language message' }, in form order, so the
 *           error summary lists problems top to bottom.
 */

const {
  inquiryTypes,
  supportTypes,
  pillarInterests,
  givingRanges,
} = require('../data/content');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[\d\s().-]{6,}$/;

const LIMITS = {
  name: 100,
  email: 254,
  phone: 40,
  organization: 150,
  role: 100,
  country: 100,
  region: 60,
  university: 150,
  program: 150,
  equipmentDescription: 1000,
  message: 2000,
  // University project applications
  teamName: 120,
  contactName: 100,
  advisor: 100,
  approach: 3000,
  experience: 2000,
  availability: 150,
};

const { countries: COUNTRY_LIST } = require('../data/countries');
const COUNTRIES = new Set(COUNTRY_LIST);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const isChecked = (value) => value === 'yes';
const toList = (value) => (Array.isArray(value) ? value : value === undefined ? [] : [value]);
const valuesOf = (options) => new Set(options.map((option) => option.value));

const INQUIRY_TYPES = valuesOf(inquiryTypes);
const SUPPORT_TYPES = valuesOf(supportTypes);
const PILLARS = valuesOf(pillarInterests);
const GIVING_RANGES = valuesOf(givingRanges);

/** Adds an error if a required field is empty or any field is too long. */
function check(errors, values, field, { required = null } = {}) {
  if (!values[field]) {
    if (required) errors[field] = required;
  } else if (LIMITS[field] && values[field].length > LIMITS[field]) {
    errors[field] = `Keep this under ${LIMITS[field]} characters.`;
  }
}

function checkEmail(errors, values) {
  if (!values.email) errors.email = 'Enter your email address.';
  else if (values.email.length > LIMITS.email || !EMAIL_PATTERN.test(values.email)) {
    errors.email = 'Enter an email address like name@example.com.';
  }
}

function checkConsent(errors, values) {
  if (!values.consent) errors.consent = 'Tick this box so we have permission to reply to you.';
}

// -------------------------------------------------------------- Inquiry form

/**
 * The inquiry form used by Get Involved, the three audience paths and Contact.
 * Fields follow the client brief. Conditional fields:
 *   giving range (required) donors and funders offering financial support
 *   university + program    universities
 *   organization + role     funders, businesses and universities
 *   equipment description   when the support type is equipment
 */
function validateInquiry(body = {}) {
  const values = {
    inquiryType: text(body.inquiryType),
    name: text(body.name),
    email: text(body.email),
    phone: text(body.phone),
    organization: text(body.organization),
    role: text(body.role),
    country: text(body.country),
    region: text(body.region),
    university: text(body.university),
    program: text(body.program),
    pillars: toList(body.pillars).filter((value) => PILLARS.has(value)),
    supportType: text(body.supportType),
    givingRange: text(body.givingRange),
    equipmentDescription: text(body.equipmentDescription),
    wantsInstructions: isChecked(body.wantsInstructions),
    message: text(body.message),
    consent: isChecked(body.consent),
    newsletter: isChecked(body.newsletter),
  };
  const errors = {};
  const type = values.inquiryType;

  if (!INQUIRY_TYPES.has(type)) errors.inquiryType = 'Choose who you’re getting in touch as.';
  check(errors, values, 'name', { required: 'Enter your name.' });
  checkEmail(errors, values);
  if (values.phone && !PHONE_PATTERN.test(values.phone)) {
    errors.phone = 'Enter a phone number using digits, spaces, brackets or +.';
  } else {
    check(errors, values, 'phone');
  }
  // Organization and role: required when not contacting us as an individual.
  const forOrganization = ['funder', 'business', 'university'].includes(type);
  check(errors, values, 'organization', { required: forOrganization ? 'Enter your organization’s name.' : null });
  check(errors, values, 'role', { required: forOrganization ? 'Enter your role at the organization.' : null });
  if (!values.country) errors.country = 'Choose your country.';
  else if (!COUNTRIES.has(values.country)) errors.country = 'Choose your country from the list.';
  check(errors, values, 'region');
  if (values.pillars.length === 0) errors.pillars = 'Choose at least one area, or “Not sure yet”.';
  if (type === 'university') {
    check(errors, values, 'university', { required: 'Enter your university.' });
    check(errors, values, 'program', { required: 'Enter your program or department.' });
  }
  if (!SUPPORT_TYPES.has(values.supportType)) errors.supportType = 'Choose the kind of support you have in mind.';
  if (values.supportType === 'financial' && ['donor', 'funder'].includes(type)) {
    if (!values.givingRange) errors.givingRange = 'Choose a giving range, or “Prefer to discuss”.';
    else if (!GIVING_RANGES.has(values.givingRange)) errors.givingRange = 'Choose a giving range from the list.';
  }
  if (values.supportType === 'equipment') {
    check(errors, values, 'equipmentDescription', {
      required: 'Describe the phone or equipment you would like to donate.',
    });
  }
  check(errors, values, 'message', { required: 'Write a short message so we know how to help.' });
  checkConsent(errors, values);

  return { values, errors };
}

/** The stored inquiry: only the fields that apply, plus the page it came from. */
function toInquiryRecord(values, sourcePage) {
  const type = values.inquiryType;
  return {
    sourcePage,
    inquiryType: type,
    supportType: values.supportType,
    name: values.name,
    email: values.email,
    phone: values.phone || null,
    organization: values.organization || null,
    role: values.role || null,
    // contact.country_region holds both: "Utah, United States".
    country: values.country ? [values.region, values.country].filter(Boolean).join(', ') : null,
    university: type === 'university' ? values.university : null,
    program: type === 'university' ? values.program : null,
    pillars: values.pillars,
    givingRange: values.supportType === 'financial' && ['donor', 'funder'].includes(type) ? values.givingRange : null,
    equipmentDescription: values.supportType === 'equipment' ? values.equipmentDescription : null,
    wantsInstructions: values.supportType === 'equipment' ? values.wantsInstructions : null,
    message: values.message,
    newsletter: values.newsletter,
    consentToContact: values.consent,
  };
}

// --------------------------------------------- University project application

function validateProjectApplication(body = {}) {
  const values = {
    teamName: text(body.teamName),
    university: text(body.university),
    program: text(body.program),
    contactName: text(body.contactName),
    email: text(body.email),
    teamSize: text(body.teamSize),
    advisor: text(body.advisor),
    approach: text(body.approach),
    experience: text(body.experience),
    availability: text(body.availability),
    milestoneAgreement: isChecked(body.milestoneAgreement),
    consent: isChecked(body.consent),
  };
  const errors = {};

  check(errors, values, 'teamName', { required: 'Enter your team’s name.' });
  check(errors, values, 'university', { required: 'Enter your university.' });
  check(errors, values, 'program', { required: 'Enter your program or department.' });
  check(errors, values, 'contactName', { required: 'Enter the name of your team’s contact person.' });
  checkEmail(errors, values);
  const size = Number(values.teamSize);
  if (!Number.isInteger(size) || size < 1 || size > 12) {
    errors.teamSize = 'Enter how many students are on the team, from 1 to 12.';
  }
  check(errors, values, 'advisor');
  check(errors, values, 'approach', { required: 'Tell us how your team would approach this problem.' });
  check(errors, values, 'experience');
  check(errors, values, 'availability', { required: 'Tell us when your team could work on this.' });
  if (!values.milestoneAgreement) {
    errors.milestoneAgreement = 'Tick this box to agree to milestone progress reports.';
  }
  if (!values.consent) errors.consent = 'Tick this box so we have permission to contact your team.';

  return { values, errors };
}

function toApplicationRecord(values, problemSlug) {
  return {
    problem: problemSlug,
    teamName: values.teamName,
    university: values.university,
    program: values.program,
    contactName: values.contactName,
    email: values.email,
    teamSize: Number(values.teamSize),
    advisor: values.advisor || null,
    approach: values.approach,
    experience: values.experience || null,
    availability: values.availability,
    milestoneAgreement: values.milestoneAgreement,
    consentToContact: values.consent,
  };
}

module.exports = {
  LIMITS,
  validateInquiry,
  toInquiryRecord,
  validateProjectApplication,
  toApplicationRecord,
};
