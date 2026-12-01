/**
 * FICTIONAL staff accounts for the admin prototype. Not real SR&C people.
 * One account per role, plus a second field worker, so every workspace can
 * be demonstrated with the role switcher.
 *
 * TODO: Load staff accounts from the backend API (users table, with hashed
 * passwords and MFA secrets kept server-side only).
 */

const { daysAgo } = require('./dates');

const staff = [
  {
    id: 1,
    name: 'Grace T.',
    email: 'grace.t@example.org',
    role: 'admin',
    title: 'Office manager',
    active: true,
    mfaEnrolled: true,
    assignedKinds: ['school_payment', 'water_station', 'home_visit', 'business_update'],
    lastSignIn: daysAgo(0, 8),
    lastPhoneContact: null,
  },
  {
    id: 2,
    name: 'Daniel M.',
    email: 'daniel.m@example.org',
    role: 'editor',
    title: 'Programs coordinator',
    active: true,
    mfaEnrolled: true,
    assignedKinds: [],
    lastSignIn: daysAgo(1, 9),
    lastPhoneContact: null,
  },
  {
    id: 3,
    name: 'Esther L.',
    email: 'esther.l@example.org',
    role: 'viewer',
    title: 'Board member',
    active: true,
    mfaEnrolled: true,
    assignedKinds: [],
    lastSignIn: daysAgo(6, 15),
    lastPhoneContact: null,
  },
  {
    id: 4,
    name: 'Joseph R.',
    email: 'joseph.r@example.org',
    role: 'field_worker',
    title: 'Field officer, Honiara',
    active: true,
    mfaEnrolled: true,
    assignedKinds: ['school_payment', 'home_visit'],
    lastSignIn: daysAgo(0, 7),
    lastPhoneContact: daysAgo(0, 7),
  },
  {
    id: 5,
    name: 'Mary A.',
    email: 'mary.a@example.org',
    role: 'field_worker',
    title: 'WASH crew lead',
    active: true,
    mfaEnrolled: false,
    assignedKinds: ['water_station', 'home_visit'],
    lastSignIn: daysAgo(2, 16),
    lastPhoneContact: daysAgo(2, 16),
  },
  {
    id: 6,
    name: 'Samuel K.',
    email: 'samuel.k@example.org',
    role: 'field_worker',
    title: 'Business mentor',
    active: false,
    mfaEnrolled: true,
    assignedKinds: ['business_update'],
    lastSignIn: daysAgo(40, 11),
    lastPhoneContact: daysAgo(40, 11),
  },
];

module.exports = { staff };
