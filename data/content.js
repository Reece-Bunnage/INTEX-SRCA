/**
 * Site copy and form options for the public pages.
 *
 * Facts SRCA gave in the project brief: a non-profit charitable association
 * in the Solomon Islands, established in 2025 by a couple serving a mission
 * there (Corey and Janis), now with 110 local employees, working on three
 * pillars. Anything else marked "Demo" or "Proposed" still needs SRCA's
 * confirmation. Results and places live in data/impact.js.
 */

// Grouped navigation: About SRCA, and Get Involved (with Accountability).
const navGroups = [
  { label: 'Home', href: '/' },
  {
    label: 'About SR&C',
    items: [
      { label: 'About Us', href: '/about' },
      { label: 'Our Work', href: '/our-work' },
      { label: 'Solomon Islands', href: '/solomon-islands' },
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

// From the SRCA Company Profile (CT 134 of 2026), the founders' bio, and SR&C
// program data, November 2026 (BYU Information Systems presentation). Where the
// two disagree, the newer presentation wins (employees, funding).
const organization = {
  founded: 2025,
  founders: 'Corey and Janis Lindley',
  tagline: 'Rising Together, Caring Forever',
  legalStatus: 'Registered under the Charitable Trust Act of the Solomon Islands, CT 134 of 2026.',
  vision:
    'To uplift families in the Solomon Islands by bridging the gap between need and opportunity, empowering lives of dignity, faith, and self-reliance.',
  // Short form for the home page; the full mission is missionPoints below.
  mission: 'To serve vulnerable families and communities through education, housing repair, clean water and humanitarian aid.',
  missionPoints: [
    'Educational support from nursery to Form 7, ensuring every child has the chance to learn and grow.',
    'Housing repair and improvement, transforming shelters into safe and dignified homes.',
    'Clean water initiatives, providing tanks, sinks, and sanitation facilities for healthier living.',
    'Humanitarian aid, extending assistance in partnership with The Church of Jesus Christ of Latter-day Saints and charitable donors.',
  ],
  missionClosing:
    'Our mission is guided by gospel principles, humility, and a commitment to sustainable change, one family at a time.',
  values: [
    { title: 'Faith in Action', text: 'Every effort is rooted in gospel-centred service.' },
    { title: 'Compassion', text: 'We listen with empathy and act with respect.' },
    { title: 'Integrity', text: 'Honesty and accountability guide all decisions.' },
    { title: 'Self-Reliance', text: 'We build capacity for families to sustain their own progress.' },
    { title: 'Family-Centred Support', text: 'Strong families are the foundation of strong communities.' },
  ],
  foundersBio: [
    'Corey and Janis Lindley have spent decades helping families around the world build lives of dignity and self-reliance. Together, and with the support of local Solomon Islander citizens, they founded and continue to fund SR&C to solve the complex set of humanitarian issues they observed while living in the Solomon Islands on an 18-month mission for The Church of Jesus Christ of Latter-day Saints.',
    'Corey built his career scaling multiple billion-dollar businesses in the wellness industry, including Nu Skin Enterprises, where he was CFO, and doTERRA International, where he served as both CFO and CEO. Janis previously founded and supports several charities, including Bridle Up Hope Mapleton, an equine therapy non-profit that creates life-changing experiences for girls and women.',
    'They love the people of the Solomon Islands and feel a deep sense of stewardship over the resources they have been blessed with. They are committed to using a portion of those resources to help uplift communities in the Solomon Islands.',
  ],
  structure: [
    { title: 'Community integration', text: 'Needs are assessed through local Church leaders, Relief Society sisters, and ministering assignments.' },
    { title: 'Decision-making', text: 'Guided by a committee in consultation with donors and partners.' },
    { title: 'Employment', text: 'Active members of the Church are engaged in projects, ensuring both livelihood and service.' },
  ],
  beneficiaries:
    'SR&C’s primary beneficiaries are members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands. SR&C also extends assistance to others in the wider community when directed by Church leadership.',
  partners: [
    { name: 'The Lindley Family', role: 'Whose charitable vision and generosity have been the foundation of SR&C’s work.' },
    { name: 'The Church of Jesus Christ of Latter-day Saints', role: 'Spiritual guidance, and direction in extending assistance beyond its membership when needed.' },
    { name: 'Local Church leaders, Relief Society sisters and volunteers', role: 'Who help identify the families most in need.' },
  ],
  financialOversight: [
    { title: 'Funding sources', text: 'Funded mainly by Orchard Charities to date, supplemented by other donors and potential Church grants. SR&C plans to expand its donor base over time and to generate revenue of its own.' },
    { title: 'Transparent reporting', text: 'Cash-based accounting, with monthly reports submitted to donors and authorities.' },
    { title: 'Accountability', text: 'All expenditures are reviewed and approved to ensure responsible stewardship.' },
    { title: 'Who is paid', text: 'SR&C’s founders and its supporters in the United States volunteer their time and are not paid. SR&C’s paid staff are its {{local-employees}} local employees in the Solomon Islands, because creating local jobs is part of SR&C’s mission.' },
  ],
  // How SR&C is run (Company Profile and presentation)
  howItsRun: [
    { title: 'Who we serve', text: 'Members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands, and others in the wider community when Church leaders direct.' },
    { title: 'How needs are found', text: 'Local Church leaders, Relief Society sisters and ministering visits identify the families most in need.' },
    { title: 'How decisions are made', text: 'A committee guides decisions in consultation with donors and partners.' },
    { title: 'Who does the work', text: 'A local team based in Honiara, with {{local-employees}} local employees, all members of the Church, including many local priesthood leaders.' },
  ],
  // Future planning (Company Profile) and next steps (presentation)
  lookingAhead: [
    'Expanding educational sponsorships to more families.',
    'Increasing water and sanitation projects in rural areas.',
    'Two 6-month pilots for businesses SR&C will own: a café and shave ice shop, and a farming and gardens business.',
    'Establishing sustainable funding mechanisms for long-term impact, so all resources stay directed toward humanitarian and educational support.',
  ],
};

// ----------------------------------------------------------------- Pillars
// goals, programs and reportedResults come from the SRCA Company Profile
// (CT 134 of 2026) and SR&C program data, November 2026 (BYU Information
// Systems presentation). reportedResults are what SRCA reports on; leave value ''
// until SRCA confirms a figure. Calculated demo results live in data/impact.js.

const pillars = [
  {
    slug: 'education',
    number: '01',
    icon: 'book',
    title: 'Education',
    summary: 'Tuition, school essentials and mentoring, from nursery to Form 7.',
    intro:
      'SR&C supports children and youth from nursery to Form 7 with tuition, school essentials and mentoring, so every child has the chance to learn and grow.',
    howSupportHelps:
      'Support pays tuition and school essentials for families in genuine need. Field officers record each payment with its receipt, and staff review it before it counts in our results.',
    goals: [
      'Give every child the chance to learn and grow, with educational support from nursery to Form 7.',
      'Support access to higher education and vocational training where possible.',
      'Expand educational sponsorships to more families.',
    ],
    programs: [
      {
        name: 'Tuition assistance',
        summary:
          'Tuition fees for children and youth from nursery to Form 7, provided in part through SR&C’s role as an authorized provider of Church P-13 funds, so support is channelled responsibly and equitably.',
      },
      {
        name: 'School essentials',
        summary:
          'Uniforms, books and other school essentials, only for families in genuine need, particularly those without any source of income.',
      },
      {
        name: 'Student mentoring',
        summary: 'Mentoring students to encourage both academic success and spiritual growth.',
      },
    ],
    reportedResults: [
    ],
    image: '/img/scene-pavilion.svg',
    imageAlt: 'Illustration of two adults at a community learning pavilion near the sea.',
  },
  {
    slug: 'basic-needs',
    number: '02',
    icon: 'water',
    title: 'Basic human needs',
    summary: 'Safe homes, clean water, sanitation and emergency relief.',
    intro:
      'SR&C helps vulnerable families with safe and dignified homes, clean water, sanitation and emergency relief, working with local Church leaders to find the most urgent needs.',
    howSupportHelps:
      'Support pays for home repairs, water tanks, sanitation facilities and relief during emergencies. Each project is documented on site and checked by staff before it is published.',
    goals: [
      'Transform shelters into safe and dignified homes.',
      'Ensure every family has access to safe drinking water.',
      'Increase water and sanitation projects in rural areas.',
      'Extend humanitarian aid in partnership with The Church of Jesus Christ of Latter-day Saints and charitable donors.',
    ],
    programs: [
      {
        name: 'Housing repair and home improvement',
        summary: 'Structural repairs for vulnerable families, including widows, the elderly and single parents.',
      },
      { name: 'Disaster-resistant homes', summary: 'Reinforcing homes against natural disasters.' },
      {
        name: 'Clean water (WASH stations)',
        summary: 'Building WASH stations at members’ homes: a water tank, toilet, shower and sink for each family.',
      },
      {
        name: 'Hygiene and sanitation',
        summary: 'Providing sanitation facilities and promoting hygiene to prevent disease.',
      },
      {
        name: 'Emergency and disaster relief',
        summary:
          'Extending aid during emergencies and natural disasters, working with local Church leaders to identify urgent needs.',
      },
      {
        name: 'Support for vulnerable families',
        summary: 'Humanitarian assistance for widows, the elderly and families with disabilities.',
      },
      {
        name: 'Food support',
        summary: 'Food for widows and single mothers who have no way to earn a living and no family to help.',
      },
    ],
    reportedResults: [
      { value: '65', label: 'Widows and single mothers receiving food support', note: 'For those with no way to earn a living and no family to help. SR&C program data, November 2026.' },
      { value: '', label: 'Housing repairs for vulnerable families', note: 'Ongoing. Figures to be added.' },
      { value: '', label: 'Emergency relief during natural disasters', note: 'Ongoing. Figures to be added.' },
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
      'SR&C starts small businesses and hires community members, so they learn to hold a job before running a business of their own. Church members working on SR&C projects gain both a livelihood and a way to serve.',
    howSupportHelps:
      'Support helps SR&C start small businesses that hire community members. Each business reports how many people it employs and how much of its own costs it covers, so we can see progress toward standing on its own.',
    goals: [
      'Build capacity for families to sustain their own progress.',
      'Start small businesses that hire community members.',
      'Prepare employees to run businesses of their own.',
    ],
    programs: [
      {
        name: 'Employment on SR&C projects',
        summary:
          'Active members of the Church, including many local priesthood leaders, are employed on SR&C projects, providing both livelihood and service.',
      },
      {
        name: 'Local building crews',
        summary: 'Local SR&C crews build the WASH stations and repair homes, so that work also creates jobs.',
      },
      {
        name: 'SR&C small businesses',
        summary:
          'Businesses SR&C starts so community members can learn to hold a job before running a business of their own.',
      },
      {
        name: 'Microloans',
        summary:
          'More than 600 microloans went to members who had taken the Church’s Starting and Growing a Business class. Most of those businesses didn’t succeed: most borrowers had never held a job, and business money often went to family needs. That lesson led to the new model: a job first, then a business.',
      },
    ],
    reportedResults: [
      { value: '600+', label: 'Microloans provided to start small businesses', note: 'SR&C program data, November 2026.' },
    ],
    image: '/img/scene-market.svg',
    imageAlt: 'Illustration of a small market stall with fish on ice under a striped awning.',
  },
];

// REAL success stories for the pillar pages. Every fact comes from the SR&C
// Company Profile (CT 134 of 2026) or SR&C program data, November 2026 (BYU
// Information Systems presentation). They describe programs, not individuals:
// no person is named or described, because no source says who they are. A
// story about a named person needs a consent record (see the staff Stories tool).
// photoKey: a photo from data/photos.js. body: one string per paragraph.
const PROGRAM_DATA = 'From SR&C’s Company Profile and program data, November 2026.';
// Stories whose figures are {{key}} placeholders, filled from the latest
// approved results (data/impact.js fillFigures).
const LIVE_FIGURES = 'From SR&C’s Company Profile. Figures are SR&C’s latest approved results.';
const stories = [
  {
    slug: 'school-fees-977',
    pillar: 'education',
    title: '{{children-in-school}} children in school this year.',
    body: [
      'In the Solomon Islands, families pay school fees, and without help many children simply can’t attend.',
      'This year SR&C kept {{children-in-school}} children and youth in school, paying fees from nursery to Form 7, in part through its role as an authorized provider of Church P-13 education funds. For families with no income, SR&C also supplies uniforms, books and school supplies, and mentors students to encourage both academic and spiritual growth.',
    ],
    photoKey: 'children-boat-beach',
    source: LIVE_FIGURES,
  },
  {
    slug: 'home-rebuilt',
    pillar: 'basic-needs',
    title: 'From sad & sunken to happy home',
    body: [
      'This house had rusted, patched corrugated iron walls and a sagging roof. Today it is a rebuilt raised home with bright blue walls, a veranda and its own water tank beside it.',
      'SR&C repairs and rebuilds homes for vulnerable families, including widows, the elderly and single parents, and reinforces them against cyclones and other disasters.',
    ],
    photoKey: 'home-repair-after',
    source: 'From SR&C’s Company Profile and program data, November 2026. The family is not named.',
  },
  {
    slug: 'wash-105',
    pillar: 'basic-needs',
    title: 'Safe water and sanitation at {{wash-stations}} homes.',
    body: [
      'SR&C has built {{wash-stations}} WASH stations at members’ homes. Each one has a water tank, a toilet, a shower and a sink, and together they give {{people-served}} people safe water and sanitation.',
      'Local SR&C crews do the building, so the work also creates jobs.',
    ],
    photoKey: 'donated-water-tanks',
    source: LIVE_FIGURES,
  },
  {
    slug: 'food-support-65',
    pillar: 'basic-needs',
    title: 'Food for those with no one else to turn to.',
    body: [
      'SR&C provides food to 65 widows and single mothers who have no way to earn a living and no family to help.',
    ],
    photoKey: null, // no photo: a photo of a real person would imply they receive food support
    source: PROGRAM_DATA,
  },
  {
    slug: 'job-first',
    pillar: 'job-creation',
    title: 'A job first, then a business.',
    body: [
      'SR&C once made more than 600 microloans to members who had taken the Church’s Starting and Growing a Business class. Most of those businesses didn’t succeed: most borrowers had never held a job, and business money often went to family needs.',
      'So SR&C changed its approach. Today it employs {{local-employees}} local people, all members of the Church and many of them local priesthood leaders, on the crews that build WASH stations and repair homes. Next come two 6-month pilots for businesses SR&C will own: a café and shave ice shop led by its women’s team, and a farming and gardens business.',
    ],
    photoKey: 'concrete-crew',
    source: LIVE_FIGURES,
  },
];

// REAL success story for the home page. Every fact comes from the SR&C Company
// Profile, SR&C program data (November 2026) or the photo descriptions. The
// family is not named or described, because no source says who they are.
const featuredStory = {
  slug: 'home-rebuilt',
  pillar: 'basic-needs',
  title: 'From sad & sunken to happy home',
  body: [
    'This house had rusted, patched corrugated iron walls and a sagging roof. Today it is a rebuilt raised home with bright blue walls, a veranda and its own water tank beside it.',
    'SR&C repairs and rebuilds homes for vulnerable families, including widows, the elderly and single parents, and reinforces them against cyclones and other disasters. Local SR&C crews do the building, so the work also creates jobs.',
  ],
  before: 'home-repair-before',
  after: 'home-repair-after',
  source: 'From SR&C’s Company Profile and program data, November 2026. The family is not named.',
};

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
    label: 'Donate funds',
    confirmation: 'Our team will be in touch by email to talk through giving options. No payment is taken on this site.',
  },
  {
    value: 'equipment',
    label: 'Offer phones or equipment',
    confirmation: 'We’ll review what you described. If it suits current needs, we’ll email donation instructions. Please hold on to the item until you hear from us.',
  },
  {
    value: 'skills',
    label: 'Volunteer or offer expertise',
    confirmation: 'Our team will be in touch to talk about how your skills could help.',
  },
  {
    value: 'partnership',
    label: 'Explore a partnership',
    confirmation: 'Our team will be in touch to talk about how we might work together.',
  },
  {
    value: 'proposal',
    label: 'Submit a funding proposal',
    confirmation: 'Our team will review your summary and follow up. For student applications, use the University Projects page.',
  },
  {
    value: 'not-sure',
    label: 'Something else / not sure yet',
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
    summary: 'Share expertise, mentor, or enter the Anyone, Anywhere challenge.',
    cta: 'Start as a university',
    heading: 'Bring your skills and research to community priorities.',
    lead: 'Faculty, departments and student groups can share expertise, mentor, or enter the Anyone, Anywhere challenge on our University Projects page.',
    inquiryType: 'university',
    supportType: 'partnership',
    formHeading: 'Start a university conversation.',
    formIntro: 'Tell us who you are and what you’d like to offer. Our team will reply to talk about what fits.',
    waysTitle: 'Ideas to start a conversation',
    waysNote: 'Ideas only · SR&C will confirm what fits',
    ways: [
      {
        icon: 'people',
        title: 'Skills workshops and mentoring',
        text: 'Share practical expertise, such as teaching, health, engineering or business, in person or remotely.',
      },
      {
        icon: 'book',
        title: 'The Anyone, Anywhere challenge',
        text: 'Student teams can pitch a social impact startup or small business that helps Solomon Islanders learn, earn or grow.',
      },
      {
        icon: 'review',
        title: 'Research partnerships',
        text: 'Discuss research that goes through ethical review and protects community consent and privacy.',
      },
    ],
    aside: {
      text: 'Ready to pitch as a student team?',
      linkText: 'See the challenge',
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
    heading: 'Partner with SR&C to create lasting work.',
    lead: 'Businesses can support local job creation, share professional skills, or donate equipment our field team can use.',
    inquiryType: 'business',
    supportType: 'partnership',
    formHeading: 'Start a business conversation.',
    formIntro: 'Tell us about your company and the partnership you have in mind. Our team will reply to talk about what fits.',
    waysTitle: 'Ways businesses can help',
    waysNote: 'Ideas only · SR&C will confirm what fits',
    ways: [
      {
        icon: 'briefcase',
        title: 'Support SR&C businesses',
        text: 'Help SR&C’s small businesses grow toward covering their own costs and hiring more people.',
      },
      {
        icon: 'people',
        title: 'Share professional skills',
        text: 'Offer expertise in areas such as finance, operations or technology.',
      },
      {
        icon: 'phone',
        title: 'Donate equipment',
        text: 'Offer phones or other equipment. SR&C checks what suits current needs before anything is sent.',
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

// Where support goes: SR&C's program areas with their real figures (SR&C
// program data, November 2026; {{key}} figures follow the approved results,
// see fillFigures in data/impact.js). A spending breakdown can be added once SR&C
// publishes financial statements.
const supportAreas = [
  { title: 'School fees and supplies', value: '{{children-in-school}}', text: 'children and youth kept in school this year, from nursery to Form 7.' },
  { title: 'Clean water and sanitation', value: '{{wash-stations}}', text: 'WASH stations built at members’ homes, serving {{people-served}} people.' },
  { title: 'Food support', value: '65', text: 'widows and single mothers receiving food, with no way to earn a living and no family to help.' },
  { title: 'Safe homes', value: null, text: 'Homes repaired and rebuilt for widows, the elderly and single parents, and reinforced against cyclones.' },
  { title: 'Local jobs', value: '{{local-employees}}', text: 'local employees on SR&C crews and projects.' },
];

// Contact details from the SRCA Company Profile. Each detail has one or more
// lines; a line with an href becomes a link. Leave lines empty ([]) to show a
// clearly marked placeholder instead.
const contactDetails = [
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

module.exports = {
  navGroups,
  organization,
  pillars,
  stories,
  featuredStory,
  inquiryTypes,
  supportTypes,
  pillarInterests,
  givingRanges,
  audiencePaths,
  otherWays,
  supportAreas,
  contactDetails,
};
