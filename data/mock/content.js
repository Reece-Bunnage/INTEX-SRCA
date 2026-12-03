/**
 * FICTIONAL withdrawal requests for the office's in-memory demo.
 * Stories and consent records are in the database (data/stories.js).
 */

const { daysAgo } = require('./dates');

const withdrawalRequests = [
  {
    id: 1,
    name: 'Moses T.',
    email: 'moses.t@example.org',
    storyId: null,
    photoKey: 'crew-at-tank',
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

module.exports = { withdrawalRequests };
