/**
 * FICTIONAL withdrawal requests and emails for the office's in-memory demo.
 * Stories and consent records are in the database (data/stories.js).
 */

const { daysAgo } = require('./dates');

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
    storyId: null,
    itemDescription: 'John’s first wage (a story no longer on the site)',
    details: 'Please take my story down.',
    status: 'withdrawn',
    outcomeNote: 'Consent marked withdrawn; story removed from the public site.',
    handledBy: null,
    handledByName: 'Grace T.',
    handledAt: daysAgo(8, 13),
    createdAt: daysAgo(8, 10),
  },
];

// Emails the system WOULD send. Nothing is ever sent in the prototype.
const emails = [
  { id: 1, to: 'rachel.hughes@example.org', subject: 'Thank you for contacting SR&C', kind: 'Acknowledgment', relatedLabel: 'Inquiry from Rachel Hughes', body: 'Hello Rachel,\n\nThank you for getting in touch with Solomon Rise & Care. A member of our team will reply within five working days.\n\nSR&C team', createdAt: daysAgo(5) },
  { id: 2, to: 'daniel.m@example.org', subject: 'New supporter message: Rachel Hughes (Individual donor)', kind: 'Staff notification', relatedLabel: 'Inquiry from Rachel Hughes', body: 'A new message arrived from the Contact page.\nOpen it in the office workspace: /office/supporters/108', createdAt: daysAgo(5) },
];

module.exports = { withdrawalRequests, emails };
