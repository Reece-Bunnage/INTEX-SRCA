/**
 * FICTIONAL supporter contacts, inquiries and notes for the CRM prototype.
 * Names, emails and messages are invented. Emails use example.org.
 *
 * TODO: Load contacts, inquiries and notes from the backend API.
 */

const { daysAgo, dateDaysAgo } = require('./dates');

const contacts = [
  { id: 1, name: 'Rachel Hughes', email: 'rachel.hughes@example.org', phone: '+1 801 555 0142', organization: null, role: null, country: 'Utah, United States', newsletter: true, createdAt: daysAgo(21) },
  { id: 2, name: 'Pacific Futures Foundation', email: 'grants@pacificfutures.example.org', phone: null, organization: 'Pacific Futures Foundation', role: 'Grants officer (Lena Ortiz)', country: 'California, United States', newsletter: false, createdAt: daysAgo(14) },
  { id: 3, name: 'Tom Becker', email: 'tbecker@university.example.edu', phone: null, organization: 'Example State University', role: 'Faculty advisor', country: 'Idaho, United States', newsletter: false, createdAt: daysAgo(9) },
  { id: 4, name: 'Anna Liu', email: 'anna.liu@example.org', phone: '+61 2 5550 1234', organization: 'Harbourside Supplies', role: 'Owner', country: 'New South Wales, Australia', newsletter: true, createdAt: daysAgo(6) },
  { id: 5, name: 'Michael Owusu', email: 'm.owusu@example.org', phone: null, organization: null, role: null, country: 'Ontario, Canada', newsletter: false, createdAt: daysAgo(3) },
  { id: 6, name: 'Sione Fifita', email: 'sione.f@example.org', phone: null, organization: null, role: null, country: 'Auckland, New Zealand', newsletter: true, createdAt: daysAgo(1) },
  { id: 7, name: 'Karen Walsh', email: 'karen.walsh@example.org', phone: null, organization: null, role: null, country: 'Arizona, United States', newsletter: false, createdAt: daysAgo(45) },
];

const inquiry = (fields) => ({
  pillars: [],
  givingRange: null,
  university: null,
  program: null,
  equipmentDescription: null,
  followUpOn: null,
  followUpNote: null,
  assignedTo: null,
  status: 'New',
  ...fields,
});

const inquiries = [
  inquiry({ id: 101, contactId: 1, sourcePage: '/get-involved/donors', inquiryType: 'donor', supportType: 'financial', pillars: ['education'], givingRange: '500-1999', message: 'I would like to help with school fees for next term. How do I set up a regular gift?', status: 'In conversation', assignedTo: 2, followUpOn: dateDaysAgo(1), followUpNote: 'Send the giving options sheet.', createdAt: daysAgo(21) }),
  inquiry({ id: 102, contactId: 2, sourcePage: '/get-involved', inquiryType: 'funder', supportType: 'financial', pillars: ['basic-needs'], givingRange: '10000-plus', message: 'Our foundation funds water and sanitation projects in the Pacific. Could we see your WASH station costs and reporting?', status: 'Contacted', assignedTo: 1, followUpOn: dateDaysAgo(-3), followUpNote: 'Call booked with Lena; prepare cost per station.', createdAt: daysAgo(14) }),
  inquiry({ id: 103, contactId: 3, sourcePage: '/get-involved/universities', inquiryType: 'university', supportType: 'skills', pillars: ['job-creation'], university: 'Example State University', program: 'Business and entrepreneurship', message: 'A student team is interested in the bookkeeping toolkit project for spring semester.', status: 'New', createdAt: daysAgo(9) }),
  inquiry({ id: 104, contactId: 4, sourcePage: '/get-involved/businesses', inquiryType: 'business', supportType: 'equipment', pillars: ['job-creation'], equipmentDescription: 'Two used commercial fridges and a shave ice machine.', message: 'We are upgrading our shop and could donate equipment for the café pilot.', status: 'New', assignedTo: 2, createdAt: daysAgo(6) }),
  inquiry({ id: 105, contactId: 5, sourcePage: '/contact', inquiryType: 'other', supportType: 'not-sure', pillars: ['not-sure'], message: 'I visited Honiara last year and would like to know how I can help.', status: 'New', createdAt: daysAgo(3) }),
  inquiry({ id: 106, contactId: 6, sourcePage: '/get-involved', inquiryType: 'volunteer', supportType: 'skills', pillars: ['education', 'job-creation'], message: 'I am a teacher and could mentor remotely.', status: 'New', followUpOn: dateDaysAgo(-1), createdAt: daysAgo(1) }),
  inquiry({ id: 107, contactId: 7, sourcePage: '/get-involved/donors', inquiryType: 'donor', supportType: 'financial', pillars: ['basic-needs'], givingRange: '100-499', message: 'Happy to give toward a water tank.', status: 'Partner/Donor', assignedTo: 2, createdAt: daysAgo(45) }),
  inquiry({ id: 108, contactId: 1, sourcePage: '/contact', inquiryType: 'donor', supportType: 'not-sure', pillars: ['education'], message: 'Following up: could I receive a short update on the students supported?', status: 'New', assignedTo: 2, followUpOn: dateDaysAgo(4), followUpNote: 'Overdue: reply with the term update.', createdAt: daysAgo(5) }),
];

const notes = [
  { id: 1, contactId: 1, inquiryId: 101, authorId: 2, body: 'Spoke by email. Rachel prefers a monthly gift; waiting on our giving options sheet.', createdAt: daysAgo(18) },
  { id: 2, contactId: 2, inquiryId: 102, authorId: 1, body: 'Lena asked for cost per WASH station and how we verify each installation.', createdAt: daysAgo(12) },
  { id: 3, contactId: 7, inquiryId: 107, authorId: 2, body: 'Gave toward one water tank. Thank-you letter sent.', createdAt: daysAgo(30) },
];

module.exports = { contacts, inquiries, notes };
