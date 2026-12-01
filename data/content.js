/**
 * Site content and demo fixtures for the public pages.
 *
 * IMPORTANT: every figure, project and story below is a FICTIONAL design
 * fixture. The site labels them "Demo data". Replace them with SRCA-approved
 * content before launch. Later, approved results will come from PostgreSQL
 * rather than this file.
 */

const mainNav = [
  { label: 'Home', href: '/' },
  { label: 'Donate / Get Involved', href: '/get-involved' },
  { label: 'About Us', href: '/about' },
  { label: 'Our Impact', href: '/impact' },
  { label: 'Contact Us', href: '/contact' },
];

const reportingPeriod = {
  label: 'July–November 2026',
  asOf: '30 November 2026',
};

const focusAreas = [
  {
    slug: 'education',
    number: '01',
    icon: 'book',
    title: 'Education',
    summary: 'Help make learning more reachable through school-fee support.',
    howSupportHelps:
      'Support covers school-fee payments so students can stay enrolled. Field officers record each payment with its receipt, and staff review it before it counts in our results.',
  },
  {
    slug: 'basic-needs',
    number: '02',
    icon: 'water',
    title: 'Basic human needs',
    summary: 'Support clean water, sanitation, and safer places to live.',
    howSupportHelps:
      'Support helps install water, sanitation and hygiene (WASH) stations and improve shelter. Each installation is documented on site and checked by staff before it is published.',
  },
  {
    slug: 'job-creation',
    number: '03',
    icon: 'briefcase',
    title: 'Job creation',
    summary: 'Help communities build steady opportunities to earn.',
    howSupportHelps:
      'Support helps local businesses start and grow. Each business reports how many people it employs every reporting period, so we can see whether the work lasts.',
  },
];

// Approved results only. Wording matters: payments are not unique students,
// and employees are a snapshot, not a cumulative total.
const impactStats = [
  {
    area: 'education',
    value: 36,
    label: 'School-fee payments confirmed',
    note: 'Counts payments, not unique students.',
  },
  {
    area: 'basic-needs',
    value: 8,
    label: 'WASH stations installed',
    note: 'Water, sanitation and hygiene stations.',
  },
  {
    area: 'job-creation',
    value: 24,
    label: 'Employees reported',
    note: 'Latest reporting-period snapshot, not a running total.',
  },
];

// map.x / map.y are percentages across the schematic map in views/partials/map.ejs.
const projects = [
  {
    slug: 'learning-access',
    number: 1,
    name: 'Learning access',
    area: 'Education',
    location: 'Guadalcanal',
    map: { x: 59.9, y: 62.6 },
    result: '36 school-fee payments confirmed',
    summary:
      'School-fee support for households near Honiara. Each payment is backed by a receipt that staff review privately; receipts are never published.',
  },
  {
    slug: 'water-access',
    number: 2,
    name: 'Water access',
    area: 'Basic human needs',
    location: 'Malaita',
    map: { x: 70.1, y: 49.4 },
    result: '8 WASH stations installed',
    summary:
      'Water, sanitation and hygiene stations in communities around Auki. Installations are photographed without identifiable people and checked before publication.',
  },
  {
    slug: 'local-livelihoods',
    number: 3,
    name: 'Local livelihoods',
    area: 'Job creation',
    location: 'Western Province',
    map: { x: 18.9, y: 36 },
    result: '24 employees reported in the latest period',
    summary:
      'Support for small local businesses in the Gizo area. Employee numbers are a snapshot from the latest business reporting period.',
  },
];

const stories = [
  {
    slug: 'next-term',
    area: 'Education',
    title: 'A clearer path into the next term.',
    body: 'In this fictional example, a family facing a school-fee shortfall receives support before term begins. A field officer records the payment and attaches the receipt, and staff review it before it is counted. The student is never named or pictured.',
  },
  {
    slug: 'water-closer',
    area: 'Basic human needs',
    title: 'Water closer to the classroom.',
    body: 'In this fictional example, a water tank and handwashing station are installed beside a community school, so students spend less of the day fetching water. The station is photographed without identifiable people and checked by staff before it appears here.',
  },
];

const supportOptions = [
  {
    slug: 'financial',
    icon: 'heart',
    title: 'Financial support',
    summary: 'Give toward education, clean water, or job creation.',
    formIntro:
      'Tell us what you have in mind. Our team will follow up about giving options. No payment is taken on this site.',
    confirmation:
      'Our team will be in touch by email to talk through giving options that fit what you have in mind.',
  },
  {
    slug: 'equipment',
    icon: 'phone',
    title: 'Donate a phone or equipment',
    summary: 'Offer a used phone or equipment that could help our field team.',
    formIntro:
      'Describe what you would like to donate. SRCA will check whether it suits current needs and, if it does, send you instructions. Please don’t send anything yet.',
    confirmation:
      'We’ll review what you described. If it suits current needs, we’ll email you donation instructions. Please hold on to the item until you hear from us.',
  },
  {
    slug: 'partnership',
    icon: 'people',
    title: 'Offer expertise or a partnership',
    summary: 'Share your skills, or explore working together as an organization.',
    formIntro:
      'Tell us about the skills or partnership you would like to offer, and who you represent.',
    confirmation:
      'Our team will be in touch by email to talk about how we might work together.',
  },
];

const givingRanges = [
  { value: 'discuss', label: 'Prefer to discuss' },
  { value: 'under-100', label: 'Under $100' },
  { value: '100-499', label: '$100–$499' },
  { value: '500-1999', label: '$500–$1,999' },
  { value: '2000-plus', label: '$2,000 or more' },
];

const interestAreas = [
  { value: 'education', label: 'Education' },
  { value: 'basic-needs', label: 'Clean water and shelter' },
  { value: 'job-creation', label: 'Job creation' },
  { value: 'technology', label: 'Technology and operations' },
];

const partnershipTypes = [
  { value: 'skills', label: 'Volunteer skills or expertise' },
  { value: 'university', label: 'University or student group' },
  { value: 'business', label: 'Business partnership' },
  { value: 'funder', label: 'Institutional funding' },
  { value: 'other', label: 'Something else' },
];

const contactInquiryTypes = [
  { value: 'general', label: 'General question' },
  { value: 'financial', label: 'Financial support' },
  { value: 'equipment', label: 'Phone or equipment donation' },
  { value: 'partnership', label: 'Expertise or partnership' },
  { value: 'media', label: 'Media or something else' },
];

// Contact details are awaiting confirmation from SRCA. Leave values null to
// show a clearly marked placeholder on the Contact page.
const contactDetails = [
  { label: 'Contact person', value: null, placeholder: 'SRCA to confirm name' },
  { label: 'Email', value: null, placeholder: 'SRCA to confirm email' },
  { label: 'Phone', value: null, placeholder: 'SRCA to confirm phone' },
  { label: 'Office', value: null, placeholder: 'SRCA to confirm location' },
];

module.exports = {
  mainNav,
  reportingPeriod,
  focusAreas,
  impactStats,
  projects,
  stories,
  supportOptions,
  givingRanges,
  interestAreas,
  partnershipTypes,
  contactInquiryTypes,
  contactDetails,
};
