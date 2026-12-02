/**
 * FICTIONAL office data for tests: supporters and their inquiries, notes,
 * consent records and stories. Names, emails and messages are invented.
 * Ids are fixed so tests can refer to them (inquiries 101-108, consent 1-4).
 * Loaded only into the local test database, never into AWS.
 */

const { daysAgo, dateDaysAgo } = require('../../data/mock/dates');

const contacts = [
  { id: 1, name: 'Rachel Hughes', email: 'rachel.hughes@example.org', phone: '+1 801 555 0142', organization: null, role: null, country: 'Utah, United States', newsletter: true },
  { id: 2, name: 'Pacific Futures Foundation', email: 'grants@pacificfutures.example.org', phone: null, organization: 'Pacific Futures Foundation', role: 'Grants officer (Lena Ortiz)', country: 'California, United States', newsletter: false },
  { id: 3, name: 'Tom Becker', email: 'tbecker@university.example.edu', phone: null, organization: 'Example State University', role: 'Faculty advisor', country: 'Idaho, United States', newsletter: false },
  { id: 4, name: 'Anna Liu', email: 'anna.liu@example.org', phone: '+61 2 5550 1234', organization: 'Harbourside Supplies', role: 'Owner', country: 'New South Wales, Australia', newsletter: true },
  { id: 5, name: 'Michael Owusu', email: 'm.owusu@example.org', phone: null, organization: null, role: null, country: 'Ontario, Canada', newsletter: false },
  { id: 6, name: 'Sione Fifita', email: 'sione.f@example.org', phone: null, organization: null, role: null, country: 'Auckland, New Zealand', newsletter: true },
  { id: 7, name: 'Karen Walsh', email: 'karen.walsh@example.org', phone: null, organization: null, role: null, country: 'Arizona, United States', newsletter: false },
];

const inquiry = (fields) => ({
  pillars: [], givingRange: null, university: null, program: null, equipmentDescription: null,
  followUpOn: null, followUpNote: null, assignedTo: null, status: 'New', ...fields,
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
  { inquiryId: 101, authorId: 2, body: 'Spoke by email. Rachel prefers a monthly gift; waiting on our giving options sheet.', createdAt: daysAgo(18) },
  { inquiryId: 102, authorId: 1, body: 'Lena asked for cost per WASH station and how we verify each installation.', createdAt: daysAgo(12) },
  { inquiryId: 107, authorId: 2, body: 'Gave toward one water tank. Thank-you letter sent.', createdAt: daysAgo(30) },
];

const consents = [
  { id: 1, subjectName: 'Agnes N.', givenBy: 'Agnes N.', method: 'Signed form', covers: { photo: true, story: true, name: true }, givenOn: dateDaysAgo(20), recordedBy: 1, notes: 'Happy for her first name and home water station to be shown. No address.' },
  { id: 2, subjectName: 'Ruth K.', givenBy: 'Ruth K.', method: 'Verbal, witnessed', covers: { photo: false, story: true, name: false }, givenOn: dateDaysAgo(10), recordedBy: 4, notes: 'Story only, anonymous. Witnessed by Joseph R.' },
  { id: 3, subjectName: 'Ben S.', subjectIsChild: true, guardianName: 'Peter S.', givenBy: 'Peter S. (father)', method: 'Signed form', covers: { photo: false, story: true, name: false }, givenOn: dateDaysAgo(15), recordedBy: 4, notes: 'Anonymous story only.' },
  { id: 4, subjectName: 'John W.', givenBy: 'John W.', method: 'Signed form', covers: { photo: true, story: true, name: true }, givenOn: dateDaysAgo(60), recordedBy: 1, withdrawnAt: daysAgo(8, 13), withdrawnBy: 1, withdrawalReason: 'Asked by phone to remove his story.' },
];

// Story slugs tests look up: agnes-water-at-home (published, has unpublished
// changes), roof-before-the-rains (draft), john-first-wage (consent withdrawn).
const stories = [
  {
    slug: 'agnes-water-at-home', publishedVersion: 1, publishedBy: 2,
    versions: [
      { title: 'Water at home for Agnes’s family.', pillar: 'basic-needs', body: 'Agnes used to carry water up the hill twice a day. Since the SR&C crew installed a tank beside her home, her family has clean water a few steps away.', personLabel: 'Agnes, Honiara', consentId: 1, photoKey: 'water-tank-installed', changeNote: 'First draft', createdBy: 2, createdAt: daysAgo(11) },
      { title: 'Clean water a few steps from home.', pillar: 'basic-needs', body: 'Agnes used to carry water up the hill twice a day. Now her family of five has clean water a few steps away, and more time for school and work.', personLabel: 'Agnes, Honiara', consentId: 1, photoKey: 'water-tank-installed', changeNote: 'New headline (not yet published)', createdBy: 2, createdAt: daysAgo(2) },
    ],
  },
  {
    slug: 'roof-before-the-rains', publishedVersion: null,
    versions: [
      { title: 'A dry roof before the rains.', pillar: 'basic-needs', body: 'A family in Riverbank had a roof that leaked over the sleeping area. An SR&C crew is planning the repair before the wet season.', consentId: 2, changeNote: 'Draft from home visit notes', createdBy: 2, createdAt: daysAgo(1) },
    ],
  },
  {
    slug: 'john-first-wage', publishedVersion: 1, publishedBy: 1,
    versions: [
      { title: 'John’s first wage.', pillar: 'job-creation', body: 'John joined an SR&C crew building water stations and earned his first regular wage.', personLabel: 'John W.', consentId: 4, changeNote: 'Published', createdBy: 1, createdAt: daysAgo(41) },
    ],
  },
];

const PILLAR_NAMES = { education: 'Education', 'basic-needs': 'Basic human needs', 'job-creation': 'Job creation', 'not-sure': 'Not sure yet' };
const SUPPORT_NAMES = { financial: 'Financial gift', equipment: 'Phone or equipment donation', skills: 'Skills, volunteering or mentoring', partnership: 'Partnership or project', proposal: 'Funding proposal', 'not-sure': 'Not sure yet' };

/** Loads everything above into the test database (as the superuser). */
async function seedOffice(knex) {
  const pillarIds = Object.fromEntries((await knex('pillar').select('pillar_id', 'name')).map((row) => [row.name, row.pillar_id]));
  const supportIds = Object.fromEntries((await knex('support_type').select('support_type_id', 'support_name')).map((row) => [row.support_name, row.support_type_id]));

  for (const contact of contacts) {
    let organizationId = null;
    if (contact.organization) {
      const type = inquiries.find((item) => item.contactId === contact.id).inquiryType;
      [{ organization_id: organizationId }] = await knex('organization').insert({ organization_name: contact.organization, organization_type: type }).returning('organization_id');
    }
    await knex('contact').insert({ contact_id: contact.id, organization_id: organizationId, name: contact.name, email: contact.email, phone: contact.phone, country_region: contact.country, role_title: contact.role });
  }
  for (const item of inquiries) {
    const contact = contacts.find((person) => person.id === item.contactId);
    await knex('inquiry').insert({
      inquiry_id: item.id, contact_id: item.contactId, assigned_staff_id: item.assignedTo, inquiry_type: item.inquiryType, status: item.status,
      giving_range: item.givingRange, university_name: item.university, university_program: item.program, equipment_description: item.equipmentDescription,
      message: item.message, source_page: item.sourcePage, contact_consent: true, newsletter_opt_in: contact.newsletter,
      follow_up_on: item.followUpOn, follow_up_note: item.followUpNote,
      created_at: knex.raw("(?::timestamptz AT TIME ZONE 'UTC')", [item.createdAt]),
    });
    if (item.pillars.length) await knex('inquiry_pillar').insert(item.pillars.map((slug) => ({ inquiry_id: item.id, pillar_id: pillarIds[PILLAR_NAMES[slug]] })));
    await knex('inquiry_support').insert({ inquiry_id: item.id, support_type_id: supportIds[SUPPORT_NAMES[item.supportType]] });
  }
  for (const note of notes) {
    await knex('inquiry_note').insert({ inquiry_id: note.inquiryId, staff_id: note.authorId, note_text: note.body, created_at: knex.raw("(?::timestamptz AT TIME ZONE 'UTC')", [note.createdAt]) });
  }
  for (const consent of consents) {
    await knex('consent_record').insert({
      consent_id: consent.id, subject_name: consent.subjectName, subject_is_child: Boolean(consent.subjectIsChild), guardian_name: consent.guardianName || null,
      consented_by_name: consent.givenBy, is_guardian: Boolean(consent.subjectIsChild), method: consent.method,
      covers_photo: consent.covers.photo, covers_story: consent.covers.story, covers_name: consent.covers.name,
      consent_date: consent.givenOn, notes: consent.notes, recorded_by: consent.recordedBy,
      withdrawn_at: consent.withdrawnAt ? knex.raw("(?::timestamptz AT TIME ZONE 'UTC')", [consent.withdrawnAt]) : null,
      withdrawn_by: consent.withdrawnBy || null, withdrawal_reason: consent.withdrawalReason || null,
    });
  }
  for (const story of stories) {
    const [{ story_id: storyId }] = await knex('story').insert({ slug: story.slug }).returning('story_id');
    for (const [index, version] of story.versions.entries()) {
      await knex('story_revision').insert({
        story_id: storyId, version: index + 1, title: version.title, pillar_slug: version.pillar, body: version.body,
        person_label: version.personLabel || null, consent_id: version.consentId || null, photo_key: version.photoKey || null,
        change_note: version.changeNote, created_by: version.createdBy, created_at: version.createdAt,
      });
    }
    if (story.publishedVersion) await knex('story').where({ story_id: storyId }).update({ published_version: story.publishedVersion, published_at: story.versions[0].createdAt, published_by: story.publishedBy });
  }
  for (const [table, column] of [['contact', 'contact_id'], ['inquiry', 'inquiry_id'], ['consent_record', 'consent_id']]) {
    await knex.raw(`SELECT setval(pg_get_serial_sequence('${table}', '${column}'), (SELECT max(${column}) FROM ${table}))`);
  }
}

module.exports = { seedOffice, contacts, inquiries, consents, stories };
