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

const applications = [];
let nextApplicationId = 1;

const listProblems = () => problems;
const findProblem = (slug) => problems.find((problem) => problem.slug === slug) || null;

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

module.exports = { listProblems, findProblem, createApplication, listApplications };
