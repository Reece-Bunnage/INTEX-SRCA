/**
 * FICTIONAL field work records for the worker and reviewer prototypes.
 * Students, households and schools are invented. Evidence images are
 * illustrations labelled "Demo receipt" / "Demo photo", not real documents.
 *
 * TODO: Load work records and their evidence from the backend API.
 */

const { daysAgo, dateDaysAgo } = require('./dates');

// Record types a worker can add. Each worker only sees the types for the
// work they're assigned (staff.assignedKinds).
const recordKinds = [
  { value: 'school_payment', label: 'School payment', icon: 'cap', hint: 'Fees, uniforms or supplies paid for a student' },
  { value: 'water_station', label: 'Water station work', icon: 'water', hint: 'A tank, toilet, shower or sink at a home' },
  { value: 'home_visit', label: 'Home visit', icon: 'home', hint: 'Visiting a family to see what they need' },
  { value: 'business_update', label: 'Business update', icon: 'briefcase', hint: 'Staff, sales or progress at an SR&C business' },
];

// Familiar names offered in the form, so workers don't type IDs.
const knownSchools = ['Hillside Primary School', 'Bayview Community High School', 'Riverside Nursery', 'Ridge Secondary School'];
const knownStudents = ['Lily P. (Year 4)', 'Ben S. (Form 2)', 'Hana W. (Nursery)', 'Paul T. (Form 5)'];
const knownCommunities = ['East Point', 'Hill Road', 'Riverbank', 'Lagoon Side', 'Market Street'];
const knownBusinesses = ['Café / shave ice shop', 'Farming & gardens', 'HER Project'];
const waterStages = ['Started work', 'Tank installed', 'Finished and working'];
const visitNeeds = ['School fees', 'Water or sanitation', 'Home repair', 'Food or health', 'Work or income'];
const currencies = ['SBD', 'USD'];

const receipt = { id: 'mock-receipt', kind: 'receipt', src: '/img/demo-receipt.svg', showsPerson: false, uploaded: true };
const sitePhoto = { id: 'mock-photo', kind: 'photo', src: '/img/demo-site-photo.svg', showsPerson: false, uploaded: true };

const workRecords = [
  {
    id: '6f1c2a40-0001-4c1a-9b10-000000000001',
    workerId: 4,
    kind: 'school_payment',
    details: { student: 'Lily P. (Year 4)', school: 'Hillside Primary School', amount: 450, currency: 'SBD', paidFor: 'Term 1 fees' },
    occurredOn: dateDaysAgo(6),
    community: 'East Point',
    location: { lat: -9.431, lon: 159.962, accuracy: 25 },
    status: 'accepted',
    version: 1,
    reviewNote: null,
    reviewedBy: 2,
    reviewedAt: daysAgo(5, 14),
    photos: [{ ...receipt, id: 'mock-receipt-1' }],
    photosExpected: 1,
    sentAt: daysAgo(6, 16),
    updatedAt: daysAgo(5, 14),
  },
  {
    id: '6f1c2a40-0002-4c1a-9b10-000000000002',
    workerId: 4,
    kind: 'school_payment',
    details: { student: 'Ben S. (Form 2)', school: 'Bayview Community High School', amount: 1200, currency: 'SBD', paidFor: 'Uniform and books' },
    occurredOn: dateDaysAgo(3),
    community: 'Hill Road',
    location: null,
    status: 'changes_requested',
    version: 1,
    reviewNote: 'The receipt shows SBD 1,020, not 1,200. Please check the amount and add the receipt again if it was a different one.',
    reviewedBy: 2,
    reviewedAt: daysAgo(2, 11),
    photos: [{ ...receipt, id: 'mock-receipt-2' }],
    photosExpected: 1,
    sentAt: daysAgo(3, 17),
    updatedAt: daysAgo(2, 11),
  },
  {
    id: '6f1c2a40-0003-4c1a-9b10-000000000003',
    workerId: 4,
    kind: 'home_visit',
    details: { household: 'Family of Ruth K.', needs: ['School fees', 'Home repair'], notes: 'Roof leaks over the sleeping area. Two children need fees for next term.' },
    occurredOn: dateDaysAgo(1),
    community: 'Riverbank',
    location: { lat: -9.44, lon: 159.98, accuracy: 40 },
    status: 'submitted',
    version: 1,
    reviewNote: null,
    photos: [],
    photosExpected: 0,
    sentAt: daysAgo(1, 15),
    updatedAt: daysAgo(1, 15),
  },
  {
    id: '6f1c2a40-0004-4c1a-9b10-000000000004',
    workerId: 5,
    kind: 'water_station',
    details: { household: 'Family of Peter S.', stage: 'Finished and working', peopleServed: 7, notes: 'Tank, toilet, shower and sink all working.' },
    occurredOn: dateDaysAgo(2),
    community: 'Lagoon Side',
    location: { lat: -9.45, lon: 160.01, accuracy: 15 },
    status: 'submitted',
    version: 1,
    reviewNote: null,
    photos: [{ ...sitePhoto, id: 'mock-photo-4' }],
    photosExpected: 2,
    sentAt: daysAgo(2, 16),
    updatedAt: daysAgo(2, 16),
  },
  {
    id: '6f1c2a40-0005-4c1a-9b10-000000000005',
    workerId: 5,
    kind: 'water_station',
    details: { household: 'Family of Agnes N.', stage: 'Tank installed', peopleServed: 5, notes: 'Toilet and shower still to build next week.' },
    occurredOn: dateDaysAgo(4),
    community: 'Market Street',
    location: null,
    status: 'submitted',
    version: 1,
    reviewNote: null,
    photos: [{ ...sitePhoto, id: 'mock-photo-5' }],
    photosExpected: 1,
    sentAt: daysAgo(4, 12),
    updatedAt: daysAgo(4, 12),
  },
  {
    id: '6f1c2a40-0006-4c1a-9b10-000000000006',
    workerId: 6,
    kind: 'business_update',
    details: { business: 'Farming & gardens', employees: 3, sales: 850, currency: 'SBD', notes: 'First sale of chickens at the market.' },
    occurredOn: dateDaysAgo(30),
    community: 'Market Street',
    location: null,
    status: 'accepted',
    version: 1,
    reviewNote: null,
    reviewedBy: 1,
    reviewedAt: daysAgo(29, 10),
    photos: [],
    photosExpected: 0,
    sentAt: daysAgo(30, 15),
    updatedAt: daysAgo(29, 10),
  },
];

module.exports = {
  recordKinds,
  knownSchools,
  knownStudents,
  knownCommunities,
  knownBusinesses,
  waterStages,
  visitNeeds,
  currencies,
  workRecords,
};
