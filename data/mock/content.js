/**
 * FICTIONAL stories, consent records, withdrawal requests and emails for the
 * office prototype. The three published stories are the public site's
 * existing demo stories (data/content.js); the rest are invented here.
 *
 * TODO: Persist drafts, version history, and consent records in the backend.
 */

const { stories: publicDemoStories } = require('../content');
const { daysAgo, dateDaysAgo } = require('./dates');

const consents = [
  {
    id: 1,
    subjectName: 'Agnes N.',
    subjectIsChild: false,
    guardianName: null,
    givenBy: 'Agnes N.',
    method: 'Signed form',
    covers: { photo: true, story: true, name: true },
    givenOn: dateDaysAgo(20),
    recordedBy: 1,
    notes: 'Happy for her first name and home water station to be shown. No address.',
    status: 'active',
  },
  {
    id: 2,
    subjectName: 'Ruth K.',
    subjectIsChild: false,
    guardianName: null,
    givenBy: 'Ruth K.',
    method: 'Verbal, witnessed',
    covers: { photo: false, story: true, name: false },
    givenOn: dateDaysAgo(10),
    recordedBy: 4,
    notes: 'Story only, anonymous. Witnessed by Joseph R.',
    status: 'active',
  },
  {
    id: 3,
    subjectName: 'Ben S.',
    subjectIsChild: true,
    guardianName: 'Peter S.',
    givenBy: 'Peter S. (father)',
    method: 'Signed form',
    covers: { photo: false, story: true, name: false },
    givenOn: dateDaysAgo(15),
    recordedBy: 4,
    notes: 'Anonymous story only. Children’s faces are never shown on the public site.',
    status: 'active',
  },
  {
    id: 4,
    subjectName: 'John W.',
    subjectIsChild: false,
    guardianName: null,
    givenBy: 'John W.',
    method: 'Signed form',
    covers: { photo: true, story: true, name: true },
    givenOn: dateDaysAgo(60),
    recordedBy: 1,
    notes: null,
    status: 'withdrawn',
    withdrawnAt: daysAgo(8, 13),
    withdrawnBy: 1,
    withdrawalReason: 'Asked by phone to remove his story.',
  },
];

const version = (fields) => ({ personLabel: null, consentId: null, photo: null, isDemo: false, changeNote: null, ...fields });

const stories = [
  // The public site's real stories, already published. Numbered from 101 so
  // they never clash with the sample stories below (ids 4, 5, 6).
  ...publicDemoStories.map((story, index) => ({
    id: 101 + index,
    slug: story.slug,
    publishedVersionNo: 1,
    publishedAt: daysAgo(12),
    publishedBy: 1,
    hiddenReason: null,
    versions: [
      version({ versionNo: 1, title: story.title, pillar: story.pillar, body: Array.isArray(story.body) ? story.body.join(' ') : story.body, isDemo: false, changeNote: 'Imported from the public site', createdBy: 1, createdAt: daysAgo(12) }),
    ],
  })),
  {
    id: 4,
    slug: 'agnes-water-at-home',
    publishedVersionNo: 1,
    publishedAt: daysAgo(9),
    publishedBy: 2,
    hiddenReason: null,
    versions: [
      version({ versionNo: 1, title: 'Water at home for Agnes’s family.', pillar: 'basic-needs', body: 'Agnes used to carry water up the hill twice a day. Since the SR&C crew installed a tank, toilet, shower and sink beside her home, her family of five has clean water a few steps away.', personLabel: 'Agnes, Honiara', consentId: 1, photo: { src: '/img/photos/water-tank-installed-640.jpg', alt: 'A new water tank on a concrete-block base beside a small building.', showsPeople: false }, changeNote: 'First draft', createdBy: 2, createdAt: daysAgo(11) }),
      version({ versionNo: 2, title: 'Clean water a few steps from home.', pillar: 'basic-needs', body: 'Agnes used to carry water up the hill twice a day. Since the SR&C crew installed a tank, toilet, shower and sink beside her home, her family of five has clean water a few steps away, and more time for school and work.', personLabel: 'Agnes, Honiara', consentId: 1, photo: { src: '/img/photos/water-tank-installed-640.jpg', alt: 'A new water tank on a concrete-block base beside a small building.', showsPeople: false }, changeNote: 'New headline and closing line (not yet published)', createdBy: 2, createdAt: daysAgo(2) }),
    ],
  },
  {
    id: 5,
    slug: 'roof-before-the-rains',
    publishedVersionNo: null,
    publishedAt: null,
    publishedBy: null,
    hiddenReason: null,
    versions: [
      version({ versionNo: 1, title: 'A dry roof before the rains.', pillar: 'basic-needs', body: 'A family in Riverbank had a roof that leaked over the sleeping area. After a home visit, an SR&C crew is planning the repair before the wet season.', consentId: 2, changeNote: 'Draft from Joseph’s home visit notes', createdBy: 2, createdAt: daysAgo(1) }),
    ],
  },
  {
    id: 6,
    slug: 'john-first-wage',
    publishedVersionNo: 1,
    publishedAt: daysAgo(40),
    publishedBy: 1,
    hiddenReason: null,
    versions: [
      version({ versionNo: 1, title: 'John’s first wage.', pillar: 'job-creation', body: 'John joined an SR&C crew building water stations and earned his first regular wage.', personLabel: 'John W.', consentId: 4, changeNote: 'Published', createdBy: 1, createdAt: daysAgo(41) }),
    ],
  },
];

const withdrawalRequests = [
  {
    id: 1,
    name: 'Moses T.',
    email: 'moses.t@example.org',
    storyId: null,
    itemDescription: 'A photo of the work crew beside a washroom and water tank (Our Work page)',
    details: 'I am in this photo and would prefer it is not online.',
    status: 'open',
    createdAt: daysAgo(0, 9),
  },
  {
    id: 2,
    name: 'John W.',
    email: 'john.w@example.org',
    storyId: 6,
    itemDescription: 'John’s first wage',
    details: 'Please take my story down.',
    status: 'withdrawn',
    outcomeNote: 'Consent marked withdrawn; story removed from the public site.',
    handledBy: 1,
    handledAt: daysAgo(8, 13),
    createdAt: daysAgo(8, 10),
  },
];

// Emails the system WOULD send. Nothing is ever sent in the prototype.
const emails = [
  { id: 1, to: 'rachel.hughes@example.org', subject: 'Thank you for contacting SR&C', kind: 'Acknowledgment', relatedLabel: 'Inquiry from Rachel Hughes', body: 'Hello Rachel,\n\nThank you for getting in touch with Solomon Rise & Care. A member of our team will reply within five working days.\n\nSR&C team', createdAt: daysAgo(5) },
  { id: 2, to: 'daniel.m@example.org', subject: 'New supporter message: Rachel Hughes (Individual donor)', kind: 'Staff notification', relatedLabel: 'Inquiry from Rachel Hughes', body: 'A new message arrived from the Contact page.\nOpen it in the office workspace: /office/supporters/108', createdAt: daysAgo(5) },
];

module.exports = { consents, stories, withdrawalRequests, emails };
