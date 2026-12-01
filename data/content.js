/**
 * Site copy and form options for the public pages.
 *
 * Facts SRCA gave in the project brief: a non-profit charitable association
 * in the Solomon Islands, established in 2025 by a couple serving a mission
 * there (Corey and Janis), now with about 115 employees, working on three
 * pillars. Anything else marked "Demo" or "Proposed" still needs SRCA's
 * confirmation. Results and places live in data/impact.js.
 */

// Grouped navigation: About SRCA, and Get Involved (with Accountability).
const navGroups = [
  { label: 'Home', href: '/' },
  {
    label: 'About SRCA',
    items: [
      { label: 'About Us', href: '/about' },
      { label: 'Our Work', href: '/our-work' },
      { label: 'Our Businesses', href: '/our-businesses' },
      { label: 'Impact Map', href: '/impact' },
    ],
  },
  {
    label: 'Get Involved',
    items: [
      { label: 'Get Involved', href: '/get-involved' },
      { label: 'University Projects', href: '/university-projects' },
      { label: 'Accountability', href: '/accountability' },
    ],
  },
  { label: 'Contact Us', href: '/contact' },
];

const organization = {
  founded: 2025,
  founders: 'Corey and Janis',
  employees: 'about 115',
  mission:
    'To work alongside communities in the Solomon Islands to expand access to learning, clean water and shelter, and opportunities to earn.',
};

// ----------------------------------------------------------------- Pillars

const pillars = [
  {
    slug: 'education',
    number: '01',
    icon: 'book',
    title: 'Education',
    summary: 'Help make learning more reachable through school-fee support.',
    intro:
      'SRCA helps families cover school fees when money is tight, so students can stay in school.',
    howSupportHelps:
      'Support covers school-fee payments so students can stay enrolled. Field officers record each payment with its receipt, and staff review it before it counts in our results.',
    goals: [
      'Help students stay enrolled by covering school fees when families face hardship.',
      'Record every payment with a receipt that staff review before it is counted.',
      'Follow whether supported students continue to the next term, while protecting their privacy.',
    ],
    image: '/img/scene-pavilion.svg',
    imageAlt: 'Illustration of two adults at a community learning pavilion near the sea.',
  },
  {
    slug: 'basic-needs',
    number: '02',
    icon: 'water',
    title: 'Basic human needs',
    summary: 'Support clean water, sanitation, and safer places to live.',
    intro:
      'SRCA helps communities get clean water, sanitation and hygiene (WASH) closer to home, and safer shelter.',
    howSupportHelps:
      'Support helps install water, sanitation and hygiene (WASH) stations and improve shelter. Each installation is documented on site and checked by staff before it is published.',
    goals: [
      'Install water, sanitation and hygiene (WASH) stations where communities ask for them.',
      'Improve shelter for households in need.',
      'Document each installation with photos and staff review before it is published.',
    ],
    image: '/img/scene-water.svg',
    imageAlt: 'Illustration of a rainwater tank and handwashing station beside a community school.',
  },
  {
    slug: 'job-creation',
    number: '03',
    icon: 'briefcase',
    title: 'Job creation',
    summary: 'Help communities build steady opportunities to earn.',
    intro:
      'SRCA starts small businesses and hires community members, so they learn to hold a job before running a business of their own.',
    howSupportHelps:
      'Support helps SRCA start small businesses that hire community members. Each business reports how many people it employs and how much of its own costs it covers, so we can see progress toward standing on its own.',
    goals: [
      'Start small businesses that hire community members.',
      'Help each business cover more of its own costs until it is self-sustaining.',
      'Prepare employees to run businesses of their own.',
    ],
    image: '/img/scene-market.svg',
    imageAlt: 'Illustration of a small market stall with fish on ice under a striped awning.',
  },
];

// FICTIONAL demo stories (labelled on the site). Real stories need recorded consent.
const stories = [
  {
    slug: 'next-term',
    pillar: 'education',
    title: 'A clearer path into the next term.',
    body: 'In this fictional example, a family facing a school-fee shortfall receives support before term begins. A field officer records the payment and attaches the receipt, and staff review it before it is counted. The student is never named or pictured.',
  },
  {
    slug: 'water-closer',
    pillar: 'basic-needs',
    title: 'Water closer to the classroom.',
    body: 'In this fictional example, a water tank and handwashing station are installed beside a community school, so students spend less of the day fetching water. The station is photographed without identifiable people and checked by staff before it appears here.',
  },
  {
    slug: 'first-job',
    pillar: 'job-creation',
    title: 'From first job to future owner.',
    body: 'In this fictional example, a young man hired at a community fish market learns to keep records, handle cash and serve customers. A year later he is training new staff and saving toward a business of his own.',
  },
];

// ------------------------------------------------------- Inquiry form options

// "Inquiry type" is who is getting in touch (client brief).
const inquiryTypes = [
  { value: 'donor', label: 'Individual donor' },
  { value: 'funder', label: 'Foundation or funder' },
  { value: 'university', label: 'University or student group' },
  { value: 'business', label: 'Business' },
  { value: 'volunteer', label: 'Volunteer or mentor' },
  { value: 'other', label: 'Something else' },
];

// "Type of support" is what they'd like to offer.
const supportTypes = [
  {
    value: 'financial',
    label: 'Financial gift',
    confirmation: 'Our team will be in touch by email to talk through giving options. No payment is taken on this site.',
  },
  {
    value: 'equipment',
    label: 'Phone or equipment donation',
    confirmation: 'We’ll review what you described. If it suits current needs, we’ll email donation instructions. Please hold on to the item until you hear from us.',
  },
  {
    value: 'skills',
    label: 'Skills, volunteering or mentoring',
    confirmation: 'Our team will be in touch to talk about how your skills could help.',
  },
  {
    value: 'partnership',
    label: 'Partnership or project',
    confirmation: 'Our team will be in touch to talk about how we might work together.',
  },
  {
    value: 'not-sure',
    label: 'Not sure yet',
    confirmation: 'Our team will be in touch to talk about what might fit.',
  },
];

const pillarInterests = [
  { value: 'education', label: 'Education' },
  { value: 'basic-needs', label: 'Basic human needs' },
  { value: 'job-creation', label: 'Job creation' },
  { value: 'not-sure', label: 'Not sure yet' },
];

const givingRanges = [
  { value: 'discuss', label: 'Prefer to discuss' },
  { value: 'under-100', label: 'Under $100' },
  { value: '100-499', label: '$100–$499' },
  { value: '500-1999', label: '$500–$1,999' },
  { value: '2000-9999', label: '$2,000–$9,999' },
  { value: '10000-plus', label: '$10,000 or more' },
];

// ----------------------------------------------------------- Audience paths

// Separate paths for donors, universities and businesses (/get-involved/<slug>).
// Each ends at the inquiry form with the inquiry type already filled in.
const audiencePaths = [
  {
    slug: 'donors',
    icon: 'heart',
    label: 'For donors',
    cardTitle: 'Individuals and families',
    summary: 'Give toward school fees, clean water, or local jobs.',
    cta: 'Start as a donor',
    heading: 'Give where it makes a practical difference.',
    lead: 'Gifts from individuals and families support school fees, clean water and shelter, and local jobs. Start with a short inquiry and our team will follow up about giving options.',
    inquiryType: 'donor',
    supportType: 'financial',
    formHeading: 'Tell us what you have in mind.',
    formIntro: 'You don’t need to decide on an amount yet. Our team will follow up about giving options.',
    waysTitle: 'Where your gift can help',
    waysNote: null,
    ways: pillars.map((pillar) => ({ icon: pillar.icon, title: pillar.title, text: pillar.summary })),
    aside: {
      text: 'Have a phone or equipment to give instead?',
      linkText: 'Donate equipment',
      href: '/get-involved?type=donor&support=equipment#inquiry',
    },
  },
  {
    slug: 'universities',
    icon: 'cap',
    label: 'For universities',
    cardTitle: 'Universities and student groups',
    summary: 'Share expertise, mentor, or take on a funded student project.',
    cta: 'Start as a university',
    heading: 'Bring your skills and research to community priorities.',
    lead: 'Faculty, departments and student groups can share expertise, mentor, or take on a funded project from our University Project Board.',
    inquiryType: 'university',
    supportType: 'partnership',
    formHeading: 'Start a university conversation.',
    formIntro: 'Tell us who you are and what you’d like to offer. Our team will reply to talk about what fits.',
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
        title: 'Funded student projects',
        text: 'Student teams can apply for open problems on our University Project Board, with funding released at milestones.',
      },
      {
        icon: 'review',
        title: 'Research partnerships',
        text: 'Discuss research that goes through ethical review and protects community consent and privacy.',
      },
    ],
    aside: {
      text: 'Ready to apply as a student team?',
      linkText: 'See open projects',
      href: '/university-projects',
    },
  },
  {
    slug: 'businesses',
    icon: 'building',
    label: 'For businesses',
    cardTitle: 'Companies and local enterprises',
    summary: 'Partner on job creation, share professional skills, or donate equipment.',
    cta: 'Start as a business',
    heading: 'Partner with SRCA to create lasting work.',
    lead: 'Businesses can support local job creation, share professional skills, or donate equipment our field team can use.',
    inquiryType: 'business',
    supportType: 'partnership',
    formHeading: 'Start a business conversation.',
    formIntro: 'Tell us about your company and the partnership you have in mind. Our team will reply to talk about what fits.',
    waysTitle: 'Ways businesses can help',
    waysNote: 'Ideas only · SRCA will confirm what fits',
    ways: [
      {
        icon: 'briefcase',
        title: 'Support SRCA businesses',
        text: 'Help SRCA’s small businesses grow toward covering their own costs and hiring more people.',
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
      href: '/get-involved?type=business&support=equipment#inquiry',
    },
  },
];

// Other ways in, shown on /get-involved. Each pre-fills the general form.
const otherWays = [
  {
    icon: 'globe',
    title: 'Foundations and funders',
    text: 'Explore grants or program funding.',
    href: '/get-involved?type=funder&support=financial#inquiry',
  },
  {
    icon: 'people',
    title: 'Volunteers and mentors',
    text: 'Offer your time or professional skills.',
    href: '/get-involved?type=volunteer&support=skills#inquiry',
  },
  {
    icon: 'phone',
    title: 'Donate a phone or equipment',
    text: 'Offer equipment our field team could use.',
    href: '/get-involved?support=equipment#inquiry',
  },
];

// ------------------------------------------------------------ Accountability

// DEMO breakdown until SRCA publishes financial statements.
const moneyBreakdown = [
  { label: 'Education', share: 34, group: 'Programs' },
  { label: 'Basic human needs', share: 30, group: 'Programs' },
  { label: 'Job creation', share: 22, group: 'Programs' },
  { label: 'Operations', share: 9, group: 'Running SRCA' },
  { label: 'Fundraising', share: 5, group: 'Running SRCA' },
];

const governanceDocuments = [
  { title: 'Constitution or rules of association', status: 'pending' },
  { title: 'Registration certificate', status: 'pending' },
  { title: 'Board members and terms', status: 'pending' },
  { title: 'Conflict of interest policy', status: 'pending' },
  { title: 'Financial controls policy', status: 'pending' },
  { title: 'Privacy and consent policy', status: 'draft', href: '/privacy' },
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
  navGroups,
  organization,
  pillars,
  stories,
  inquiryTypes,
  supportTypes,
  pillarInterests,
  givingRanges,
  audiencePaths,
  otherWays,
  moneyBreakdown,
  governanceDocuments,
  contactDetails,
};
