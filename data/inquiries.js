/**
 * Inquiry storage. With DB_HOST or DATABASE_URL configured, records are saved
 * to PostgreSQL. The in-memory adapter remains available for local UI tests
 * without a database connection.
 */

const INQUIRY_STATUSES = ['New', 'Contacted', 'In conversation', 'Partner/Donor', 'Closed'];
const databaseConfigured = Boolean(process.env.DATABASE_URL || process.env.DB_HOST);
const memoryInquiries = [];
let nextMemoryId = 1;

let db;
function database() {
  if (!db) db = require('../db/knex');
  return db;
}

const PILLAR_LABELS = {
  education: 'Education',
  'basic-needs': 'Basic human needs',
  'job-creation': 'Job creation',
  'not-sure': 'Not sure yet',
};

const SUPPORT_LABELS = {
  financial: 'Financial gift',
  equipment: 'Phone or equipment donation',
  skills: 'Skills, volunteering or mentoring',
  partnership: 'Partnership or project',
  proposal: 'Funding proposal',
  'not-sure': 'Not sure yet',
};

function mappedLabel(mapping, value, kind) {
  const label = mapping[value];
  if (!label) throw new Error(`Unsupported inquiry ${kind}: ${value}`);
  return label;
}

async function lookupIds(trx, table, idColumn, nameColumn, labels) {
  const rows = await trx(table).select(idColumn, nameColumn).whereIn(nameColumn, labels);
  const ids = new Map(rows.map((row) => [row[nameColumn], row[idColumn]]));
  const missing = labels.filter((label) => !ids.has(label));

  if (missing.length) {
    throw new Error(
      `Missing ${table} lookup value(s): ${missing.join(', ')}. Run the inquiry form migration first.`,
    );
  }

  return ids;
}

/**
 * Finds the contact for this email (ignoring letter case) or adds a new one.
 *
 * The public form doesn't prove who owns an email address, so it never
 * changes details already on file: it only fills in ones that are blank.
 * Otherwise anyone could rewrite a supporter's name or phone number, and a
 * supporter who left optional fields empty would erase what staff had.
 * Staff correct contact details in the office.
 */
async function saveContact(trx, data, organizationId) {
  // The contact table requires a country, but it's optional on the form; ''
  // stands for "not given".
  const fillBlanks = {
    organization_id: trx.raw('coalesce(??, ?)', ['organization_id', organizationId]),
    phone: trx.raw('coalesce(??, ?)', ['phone', data.phone]),
    country_region: trx.raw("coalesce(nullif(??, ''), ?, '')", ['country_region', data.country]),
    role_title: trx.raw('coalesce(??, ?)', ['role_title', data.role]),
  };

  const existing = await trx('contact')
    .whereRaw('lower(email) = lower(?)', [data.email])
    .orderBy('contact_id')
    .first('contact_id');
  if (existing) {
    await trx('contact').where({ contact_id: existing.contact_id }).update(fillBlanks);
    return existing.contact_id;
  }

  // New contact. ON CONFLICT covers two submissions with the same email
  // arriving at the same moment: the second fills blanks, like above.
  const [contact] = await trx('contact')
    .insert({
      organization_id: organizationId,
      name: data.name,
      email: data.email,
      phone: data.phone,
      country_region: data.country || '',
      role_title: data.role,
    })
    .onConflict('email')
    .merge({
      organization_id: trx.raw('coalesce(contact.organization_id, excluded.organization_id)'),
      phone: trx.raw('coalesce(contact.phone, excluded.phone)'),
      country_region: trx.raw("coalesce(nullif(contact.country_region, ''), excluded.country_region)"),
      role_title: trx.raw('coalesce(contact.role_title, excluded.role_title)'),
    })
    .returning('contact_id');
  return contact.contact_id;
}

async function createInDatabase(data) {
  const knex = database();
  const pillarLabels = [
    ...new Set(data.pillars.map((slug) => mappedLabel(PILLAR_LABELS, slug, 'pillar'))),
  ].sort();
  const supportLabel = mappedLabel(SUPPORT_LABELS, data.supportType, 'support type');

  const result = await knex.transaction(async (trx) => {
    let organizationId = null;
    const organizationName =
      data.organization || (data.inquiryType === 'university' ? data.university : null);

    if (organizationName) {
      const [organization] = await trx('organization')
        .insert({
          organization_name: organizationName,
          organization_type: data.inquiryType,
        })
        .onConflict(['organization_name', 'organization_type'])
        .merge()
        .returning('organization_id');

      organizationId = organization.organization_id;
    }

    const contactId = await saveContact(trx, data, organizationId);

    const [inquiry] = await trx('inquiry')
      .insert({
        contact_id: contactId,
        inquiry_type: data.inquiryType,
        status: 'New',
        giving_range: data.givingRange,
        university_name: data.university,
        university_program: data.program,
        equipment_description: data.equipmentDescription,
        wants_instructions: data.wantsInstructions,
        message: data.message,
        source_page: data.sourcePage,
        contact_consent: data.consentToContact,
        newsletter_opt_in: data.newsletter,
      })
      .returning(['inquiry_id', 'created_at']);

    // Pillars are optional on the form. Knex refuses an empty insert ("The
    // query is empty"), which used to roll back the whole inquiry.
    if (pillarLabels.length) {
      const pillarIds = await lookupIds(
        trx,
        'pillar',
        'pillar_id',
        'name',
        pillarLabels,
      );

      await trx('inquiry_pillar').insert(
        pillarLabels.map((label) => ({
          inquiry_id: inquiry.inquiry_id,
          pillar_id: pillarIds.get(label),
        })),
      );
    }

    const supportIds = await lookupIds(
      trx,
      'support_type',
      'support_type_id',
      'support_name',
      [supportLabel],
    );

    await trx('inquiry_support').insert({
      inquiry_id: inquiry.inquiry_id,
      support_type_id: supportIds.get(supportLabel),
    });

    return {
      id: inquiry.inquiry_id,
      createdAt: inquiry.created_at,
    };
  });

  return { id: result.id, status: 'New', createdAt: result.createdAt, ...data };
}

async function createInquiry(data) {
  if (databaseConfigured) return createInDatabase(data);

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Database configuration is required in production. Set DATABASE_URL or DB_HOST.');
  }

  const record = {
    id: nextMemoryId++,
    status: 'New',
    owner: null,
    createdAt: new Date().toISOString(),
    ...data,
  };

  memoryInquiries.push(record);
  return { ...record };
}

async function listInquiries() {
  if (!databaseConfigured) {
    return memoryInquiries.map((record) => ({
      ...record,
      pillars: [...record.pillars],
    }));
  }

  const knex = database();
  const rows = await knex('inquiry as i')
    .join('contact as c', 'c.contact_id', 'i.contact_id')
    .leftJoin('organization as o', 'o.organization_id', 'c.organization_id')
    .select(
      'i.inquiry_id',
      'i.inquiry_type',
      'i.status',
      'i.giving_range',
      'i.university_name',
      'i.university_program',
      'i.equipment_description',
      'i.wants_instructions',
      'i.message',
      'i.source_page',
      'i.contact_consent',
      'i.newsletter_opt_in',
      'i.created_at',
      'c.name',
      'c.email',
      'c.phone',
      'c.country_region',
      'c.role_title',
      'o.organization_name',
    )
    .orderBy('i.created_at', 'asc');

  if (!rows.length) return [];

  const inquiryIds = rows.map((row) => row.inquiry_id);

  const [pillarRows, supportRows] = await Promise.all([
    knex('inquiry_pillar as ip')
      .join('pillar as p', 'p.pillar_id', 'ip.pillar_id')
      .select('ip.inquiry_id', 'p.name')
      .whereIn('ip.inquiry_id', inquiryIds),

    knex('inquiry_support as isup')
      .join('support_type as st', 'st.support_type_id', 'isup.support_type_id')
      .select('isup.inquiry_id', 'st.support_name')
      .whereIn('isup.inquiry_id', inquiryIds),
  ]);

  const pillarSlugs = Object.fromEntries(
    Object.entries(PILLAR_LABELS).map(([slug, label]) => [label, slug]),
  );
  const supportSlugs = Object.fromEntries(
    Object.entries(SUPPORT_LABELS).map(([slug, label]) => [label, slug]),
  );

  const pillarsByInquiry = new Map();
  const supportByInquiry = new Map();

  for (const row of pillarRows) {
    if (!pillarsByInquiry.has(row.inquiry_id)) {
      pillarsByInquiry.set(row.inquiry_id, []);
    }
    pillarsByInquiry.get(row.inquiry_id).push(pillarSlugs[row.name] || row.name);
  }

  for (const row of supportRows) {
    supportByInquiry.set(
      row.inquiry_id,
      supportSlugs[row.support_name] || row.support_name,
    );
  }

  return rows.map((row) => ({
    id: row.inquiry_id,
    status: row.status,
    createdAt: row.created_at,
    sourcePage: row.source_page,
    inquiryType: row.inquiry_type,
    supportType: supportByInquiry.get(row.inquiry_id),
    name: row.name,
    email: row.email,
    phone: row.phone,
    organization: row.organization_name,
    role: row.role_title,
    country: row.country_region,
    university: row.university_name,
    program: row.university_program,
    pillars: pillarsByInquiry.get(row.inquiry_id) || [],
    givingRange: row.giving_range,
    equipmentDescription: row.equipment_description,
    wantsInstructions: row.wants_instructions,
    message: row.message,
    newsletter: row.newsletter_opt_in,
    consentToContact: row.contact_consent,
  }));
}

module.exports = { INQUIRY_STATUSES, createInquiry, listInquiries };
