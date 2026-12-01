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

// Audience paths: separate starting points for donors, universities and
// businesses (/get-involved/<slug>). Each ends at the inquiry form with the
// inquiry type already filled in from supportType / partnershipType.
const audiencePaths = [
  {
    slug: 'donors',
    icon: 'heart',
    label: 'For donors',
    cardTitle: 'Individuals and families',
    summary: 'Give toward school fees, clean water, or local jobs.',
    cta: 'Start as a donor',
    heading: 'Give where it makes a practical difference.',
    lead: 'Gifts from individuals and families can support school fees, clean water and shelter, and local jobs. Start with a short inquiry and our team will follow up about giving options.',
    supportType: 'financial',
    partnershipType: '',
    chosenLabel: 'An individual donor',
    formHeading: 'Tell us what you have in mind.',
    formIntro:
      'You don’t need to decide on an amount yet. Our team will follow up about giving options.',
    organizationHint: 'Only if you’re giving through a family foundation, church or group.',
    messageHint: 'Which work interests you most? Anything we should know?',
    waysTitle: 'Where your gift can help',
    waysNote: null,
    ways: focusAreas.map((area) => ({ icon: area.icon, title: area.title, text: area.summary })),
    aside: {
      text: 'Have a phone or equipment to give instead?',
      linkText: 'Donate equipment',
      href: '/get-involved?type=equipment#inquiry',
    },
  },
  {
    slug: 'universities',
    icon: 'cap',
    label: 'For universities',
    cardTitle: 'Universities and student groups',
    summary: 'Share expertise, mentor, or explore research and service projects.',
    cta: 'Start as a university',
    heading: 'Bring your skills and research to community priorities.',
    lead: 'Faculty, departments and student groups can share expertise, mentor, or explore research and service projects with SRCA. Start a conversation about what might fit.',
    supportType: 'partnership',
    partnershipType: 'university',
    chosenLabel: 'A university or student group',
    formHeading: 'Start a university conversation.',
    formIntro:
      'Tell us who you are and what you’d like to offer. Our team will reply to talk about what fits.',
    organizationHint: 'Your university, department or student group.',
    messageHint: 'What skills or projects could you offer, and when?',
    waysTitle: 'Ideas to start a conversation',
    waysNote: 'Ideas only · SRCA will confirm what fits',
    ways: [
      {
        icon: 'people',
        title: 'Skills workshops and mentoring',
        text: 'Share practical expertise, such as teaching, health, engineering or business, in person or remotely.',
      },
      {
        icon: 'book',
        title: 'Student projects',
        text: 'Explore service-learning or capstone projects that respond to a need SRCA identifies.',
      },
      {
        icon: 'review',
        title: 'Research partnerships',
        text: 'Discuss research that goes through ethical review and protects community consent and privacy.',
      },
    ],
    aside: null,
  },
  {
    slug: 'businesses',
    icon: 'building',
    label: 'For businesses',
    cardTitle: 'Companies and local enterprises',
    summary: 'Partner on job creation, share professional skills, or donate equipment.',
    cta: 'Start as a business',
    heading: 'Partner with SRCA to create lasting work.',
    lead: 'Businesses can support local job creation, share professional skills, or donate equipment our field team can use. Start a conversation about a partnership that fits.',
    supportType: 'partnership',
    partnershipType: 'business',
    chosenLabel: 'A business',
    formHeading: 'Start a business conversation.',
    formIntro:
      'Tell us about your company and the partnership you have in mind. Our team will reply to talk about what fits.',
    organizationHint: 'Your company or organization name.',
    messageHint: 'What kind of partnership do you have in mind?',
    waysTitle: 'Ways businesses can help',
    waysNote: 'Ideas only · SRCA will confirm what fits',
    ways: [
      {
        icon: 'briefcase',
        title: 'Support local jobs',
        text: 'Explore partnerships that help local businesses start, grow and employ people.',
      },
      {
        icon: 'people',
        title: 'Share professional skills',
        text: 'Offer expertise in areas such as finance, operations or technology.',
      },
      {
        icon: 'phone',
        title: 'Donate equipment',
        text: 'Offer phones or other equipment. SRCA checks what suits current needs before anything is sent.',
      },
    ],
    aside: {
      text: 'Ready to offer phones or equipment?',
      linkText: 'Donate equipment',
      href: '/get-involved?type=equipment#inquiry',
    },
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

// Contact details from the SRCA Company Profile. Each detail has one or more
// lines; a line with an href becomes a link. Leave lines empty ([]) to show a
// clearly marked placeholder instead.
const contactDetails = [
  { label: 'Contact person', lines: [], placeholder: 'SRCA to confirm name' },
  {
    label: 'Email',
    lines: [{ text: 'solomonriseandcare@gmail.com', href: 'mailto:solomonriseandcare@gmail.com' }],
  },
  {
    label: 'Phone',
    lines: [
      { text: '+677 715 0132', href: 'tel:+6777150132' },
      { text: '+677 756 6868', href: 'tel:+6777566868' },
    ],
  },
  {
    label: 'Office',
    lines: [{ text: 'Unit F, ACE Compound' }, { text: 'Kukum Highway, Honiara' }, { text: 'Solomon Islands' }],
  },
  {
    label: 'Postal address',
    lines: [{ text: 'PO Box 739' }, { text: 'Honiara, Solomon Islands' }],
  },
];

// ------------------------------------------------------------ Our Impact
// Placeholders waiting for SRCA's real information. Anything left empty ([] or
// null) shows a "To be added" placeholder on the site.

// Our work: one page per pillar, at /impact/<slug>.
//   goals:    ['A goal written as one sentence', ...]
//   projects: [{ name: '', location: '', summary: '' }, ...]
//   photos:   [{ src: '/img/...', alt: 'What the photo shows', caption: '' }, ...]
//   stories:  [{ title: '', body: '' }, ...]
//   results:  [{ value: '', label: '', note: '' }, ...]
//   results:  value is optional; leave it '' until SRCA confirms a figure.
// Source for the filled-in text: SRCA Company Profile (CT 134 of 2026).
const pillarContent = {
  education: {
    goals: [
      'Give every child the chance to learn and grow, with educational support from nursery to Form 7.',
      'Support access to higher education and vocational training where possible.',
      'Expand educational sponsorships to more families.',
    ],
    projects: [
      {
        name: 'Tuition assistance',
        location: '',
        summary:
          'Tuition fees for children and youth from nursery to Form 7, provided in part through SRCA’s role as an authorized provider of Church P-13 funds, so support is channelled responsibly and equitably.',
      },
      {
        name: 'School essentials',
        location: '',
        summary:
          'Uniforms, books and other school essentials, only for families in genuine need, particularly those without any source of income.',
      },
      {
        name: 'Student mentoring',
        location: '',
        summary: 'Mentoring students to encourage both academic success and spiritual growth.',
      },
    ],
    photos: [],
    stories: [],
    results: [
      { value: '', label: 'Educational sponsorships for children and youth', note: 'Ongoing. Figures to be added.' },
    ],
  },
  'basic-needs': {
    goals: [
      'Transform shelters into safe and dignified homes.',
      'Ensure every family has access to safe drinking water.',
      'Increase water and sanitation projects in rural areas.',
      'Extend humanitarian aid in partnership with The Church of Jesus Christ of Latter-day Saints and charitable donors.',
    ],
    projects: [
      {
        name: 'Housing repair and home improvement',
        location: '',
        summary: 'Structural repairs for vulnerable families, including widows, the elderly and single parents.',
      },
      {
        name: 'Disaster-resistant homes',
        location: '',
        summary: 'Reinforcing homes against natural disasters.',
      },
      {
        name: 'Clean water',
        location: '',
        summary: 'Supplying water tanks and washing sinks for healthier living.',
      },
      {
        name: 'Hygiene and sanitation',
        location: '',
        summary: 'Providing sanitation facilities and promoting hygiene to prevent disease.',
      },
      {
        name: 'Emergency and disaster relief',
        location: '',
        summary: 'Extending aid during emergencies and natural disasters, working with local Church leaders to identify urgent needs.',
      },
      {
        name: 'Support for vulnerable families',
        location: '',
        summary: 'Humanitarian assistance for widows, the elderly and families with disabilities.',
      },
    ],
    photos: [],
    stories: [],
    results: [
      { value: '', label: 'Water tanks and sanitation facilities distributed in rural communities', note: 'Ongoing. Figures to be added.' },
      { value: '', label: 'Housing repairs for vulnerable families', note: 'Ongoing. Figures to be added.' },
      { value: '', label: 'Emergency relief during natural disasters', note: 'Ongoing. Figures to be added.' },
    ],
  },
  'job-creation': {
    goals: ['Build capacity for families to sustain their own progress.'],
    projects: [
      {
        name: 'Employment on SRCA projects',
        location: '',
        summary: 'Active members of the Church are engaged in SRCA projects, providing both livelihood and service.',
      },
    ],
    photos: [],
    stories: [],
    results: [],
  },
};

const pillars = focusAreas.map((area) => ({
  slug: area.slug,
  number: area.number,
  icon: area.icon,
  title: area.title,
  ...pillarContent[area.slug],
}));

// Our businesses: one profile per SRCA business. Add or remove entries to match
// the real number of businesses.
//   selfSustainingPercent: 0-100, how close the business is to covering its own costs
const businesses = [
  { name: null, whatItDoes: null, peopleEmployed: null, startDate: null, selfSustainingPercent: null, selfSustainingNote: null },
  { name: null, whatItDoes: null, peopleEmployed: null, startDate: null, selfSustainingPercent: null, selfSustainingNote: null },
  { name: null, whatItDoes: null, peopleEmployed: null, startDate: null, selfSustainingPercent: null, selfSustainingNote: null },
];

module.exports = {
  mainNav,
  reportingPeriod,
  focusAreas,
  impactStats,
  projects,
  stories,
  pillars,
  businesses,
  supportOptions,
  audiencePaths,
  givingRanges,
  interestAreas,
  partnershipTypes,
  contactInquiryTypes,
  contactDetails,
};
