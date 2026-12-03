/**
 * University Project Board: open problems for university student teams.
 *
 * Public site: teams browse problems and apply. Admin site (later): reviewers
 * score applications against a rubric, approve teams, release funding at
 * milestones, and collect a progress report at each one.
 *
 * The problems are DEMO examples until SRCA confirms real ones.
 * Applications are kept in memory until PostgreSQL is set up.
 */

const DEFAULT_MILESTONES = [
  { title: 'Project plan approved by SR&C', release: 30 },
  { title: 'Prototype tested with SR&C staff', release: 40 },
  { title: 'Final handoff and report', release: 30 },
];

const problems = [
  {
    slug: 'water-station-repair-reports',
    pillar: 'basic-needs',
    title: 'Simple repair reports for water stations',
    summary: 'Design a low-cost way for communities to report a broken water station, even without internet.',
    background:
      'When a water station breaks, it can take a long time for SR&C to hear about it. Many communities have basic phones, unreliable internet and limited electricity.',
    deliverables: [
      'A reporting method that works on basic phones or without internet',
      'A short guide for community members',
      'A tested prototype and a handoff report',
    ],
    skills: ['Service design', 'Mobile or SMS prototyping', 'User research'],
    funding: 2500,
    timeline: 'One semester',
    applyBy: '2027-02-15',
  },
  {
    slug: 'small-business-bookkeeping',
    pillar: 'job-creation',
    title: 'Bookkeeping toolkit for new small businesses',
    summary: 'Create simple bookkeeping tools and training that SR&C business employees can use from day one.',
    background:
      'SR&C businesses hire people who may be holding a job for the first time. Simple, reliable records help each business see its progress toward covering its own costs.',
    deliverables: [
      'Paper and phone-friendly bookkeeping templates',
      'A short training plan for new employees',
      'A pilot with one SR&C business and a handoff report',
    ],
    skills: ['Accounting', 'Instructional design', 'Small business'],
    funding: 2000,
    timeline: 'One semester',
    applyBy: '2027-02-15',
  },
  {
    slug: 'school-fee-follow-up',
    pillar: 'education',
    title: 'Following up on school-fee support',
    summary: 'Design a privacy-respecting way to learn whether students who received fee support stay in school.',
    background:
      'SR&C records each school-fee payment, but doesn’t yet have a simple way to follow up on students afterwards without collecting more personal information than it needs.',
    deliverables: [
      'A follow-up process that protects students’ privacy',
      'Survey or check-in tools for field officers',
      'A handoff report with recommendations',
    ],
    skills: ['Education research', 'Research ethics', 'Survey design'],
    funding: 1500,
    timeline: 'One semester',
    applyBy: '2027-03-01',
  },
].map((problem) => ({ ...problem, status: 'Open', milestones: DEFAULT_MILESTONES }));

// The "Anyone, Anywhere" challenge. Every detail comes from the SR&C BYU
// Information Systems presentation (week of November 30, 2026). Teams email
// their pitch as a PDF; the site doesn't collect entries.
const challenge = {
  slug: 'anyone-anywhere-challenge',
  title: 'The “Anyone, Anywhere” challenge',
  summary: 'Pitch a social impact startup or small business that helps Solomon Islanders learn, earn or grow, right where they are.',
  techNote: 'AI and tech are welcome but not required. If it uses tech, it has to work on a cheap phone with spotty data and power.',
  format: 'One page per team',
  quote: {
    text: 'Anyone, anywhere, has the possibility to become anything.',
    by: 'Elder Gerrit W. Gong',
    source: 'Faith, Dignity, and Human Flourishing: Hearing God’s Voice in an Age of Artificial Intelligence (2026)',
  },
  context: [
    'About 840,000 people, around 75% of them rural, across nearly 1,000 islands.',
    '61% live below $3.65 a day.',
    '17% are connected to the power grid, and about 29% use the internet.',
    'About 9,000 young Solomon Islanders enter the job market each year, but only about 2,100 formal jobs are created.',
    'Over three-quarters of workers live off subsistence farming and fishing.',
  ],
  contextSource: 'World Bank Country Diagnostic (2024) and Economic Update (June 2026), UNDP HDR 2022, IMF, ITU (2024), UN DESA.',
  // The six things the one-page pitch covers (field = form field name)
  questions: [
    { field: 'pitchPerson', title: 'The person', hint: 'Who exactly you’re helping.' },
    { field: 'pitchProblem', title: 'The problem', hint: 'What holds them back today.' },
    { field: 'pitchSolution', title: 'The solution', hint: 'What you’d build or start.' },
    { field: 'pitchWhyItWorks', title: 'Why it works there', hint: 'Connectivity, cost, power, language.' },
    { field: 'pitchSustainability', title: 'Sustainability and jobs', hint: 'How it pays its way and provides jobs.' },
    { field: 'pitchSrcRole', title: 'SR&C’s role', hint: 'How SR&C could help launch it.' },
  ],
  // Teams send their one-page pitch as a PDF by email.
  submitEmail: 'solomonriseandcare@gmail.com',
  // DRAFT rubric for staff (admin site, University projects). One row per
  // part of the pitch; each is scored 1-4. Wording kept simple on purpose.
  scoreLevels: [
    { score: 1, label: 'Missing' },
    { score: 2, label: 'Weak' },
    { score: 3, label: 'Good' },
    { score: 4, label: 'Excellent' },
  ],
  rubric: [
    { key: 'person', title: 'The person', question: 'Do they clearly say who they are helping?',
      levels: ['Does not say who it helps.', 'Says “people” or “youth” but not who exactly.', 'Names a clear group, like rural mothers or school leavers.', 'Describes a real person or family and their daily life, so you can picture them.'] },
    { key: 'problem', title: 'The problem', question: 'Do they explain what holds this person back?',
      levels: ['No problem is explained.', 'The problem is vague or does not fit the Solomon Islands.', 'A clear, real problem that people there face.', 'A clear problem backed by facts or examples from the Solomon Islands.'] },
    { key: 'solution', title: 'The solution', question: 'Is it clear what they would build or start?',
      levels: ['No clear idea.', 'An idea, but hard to understand how it works.', 'A clear idea that fits the problem.', 'A clear, simple idea with a first step SR&C could actually take.'] },
    { key: 'fit', title: 'Why it works there', question: 'Would it work with little power, internet and money?',
      levels: ['Ignores power, internet, cost or language.', 'Mentions them, but the idea still needs things most people do not have.', 'Works with low power, poor internet and low cost.', 'Works offline or without power, is cheap, and fits local language and culture.'] },
    { key: 'sustain', title: 'Sustainability and jobs', question: 'Can it pay its own way and create local jobs?',
      levels: ['No plan for money or jobs.', 'Needs donations forever, or creates very few jobs.', 'A sensible way to pay its way and some local jobs.', 'Clearly pays its own way and creates real local jobs that can grow.'] },
    { key: 'srcRole', title: 'SR&C’s role', question: 'Do they say how SR&C could help launch it?',
      levels: ['SR&C is not mentioned.', 'SR&C is mentioned, but the role is unclear.', 'A clear role that fits what SR&C does.', 'A clear, realistic role that uses SR&C’s strengths (local crews, members, businesses).'] },
  ],
};

const applications = [];
let nextApplicationId = 1;

const listProblems = () => problems;
// Also finds the challenge, so the staff inbox can show its title on entries.
const findProblem = (slug) =>
  problems.find((problem) => problem.slug === slug) || (slug === challenge.slug ? challenge : null);

async function createApplication(data) {
  const record = {
    id: nextApplicationId++,
    status: 'Submitted', // reviewers score it in the admin site later
    createdAt: new Date().toISOString(),
    ...data,
  };
  applications.push(record);
  return { ...record };
}

async function listApplications() {
  return applications.map((record) => ({ ...record }));
}

module.exports = { challenge, listProblems, findProblem, createApplication, listApplications };
