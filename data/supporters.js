/**
 * The office's forms inbox and contacts (CRM), on PostgreSQL: contact,
 * organization, inquiry, inquiry_pillar, inquiry_support, inquiry_note,
 * inquiry_journey_event, with history in audit_event.
 *
 * Functions return the shapes the office views use (see describe()).
 * Emails are still only queued in memory (data/office-demo.js): nothing is
 * sent.
 */

const db = require('../db/knex');
const content = require('./content');
const audit = require('./audit');
const staff = require('./staff');
const emails = require('./office-demo');
const { PILLAR_LABELS, SUPPORT_LABELS, lookupIds } = require('./inquiries');
const { STAGES, journey } = require('../lib/crm');

const STAFF_SOURCE = 'Added by staff';
const FOLLOW_UP_STATES = { overdue: 'Overdue', today: 'Due today', soon: 'Due soon', later: 'Scheduled' };
const pillarSlugs = Object.fromEntries(Object.entries(PILLAR_LABELS).map(([slug, label]) => [label, slug]));
const supportSlugs = Object.fromEntries(Object.entries(SUPPORT_LABELS).map(([slug, label]) => [label, slug]));

const today = () => new Date().toISOString().slice(0, 10);
const optionLabel = (options, value) => options.find((option) => option.value === value)?.label || value || '—';
const pillarLabel = (slug) => optionLabel(content.pillarInterests, slug);
const byNewest = (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id;

function followUpState(dateString) {
  if (!dateString) return null;
  const days = Math.round((new Date(`${dateString}T00:00:00Z`) - new Date(`${today()}T00:00:00Z`)) / 86400000);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  return days <= 3 ? 'soon' : 'later';
}

// ----------------------------------------------------------------- Reading

const inquiryColumns = [
  'i.inquiry_id', 'i.contact_id', 'i.assigned_staff_id', 'i.inquiry_type', 'i.status', 'i.giving_range',
  'i.university_name', 'i.university_program', 'i.equipment_description', 'i.wants_instructions', 'i.message',
  'i.source_page', 'i.contact_consent', 'i.newsletter_opt_in', 'i.created_at', 'i.updated_at', 'i.closed_at',
  'i.follow_up_on', 'i.follow_up_note', 'i.journey_stage', 'i.journey_version',
];

/** Contacts with their organization, newsletter choice and first contact date. */
async function loadContacts(where) {
  let query = db('contact as c')
    .leftJoin('organization as o', 'o.organization_id', 'c.organization_id')
    .select('c.contact_id', 'c.name', 'c.email', 'c.phone', 'c.country_region', 'c.role_title', 'o.organization_name')
    .select(db.raw('(SELECT min(created_at) FROM inquiry WHERE contact_id = c.contact_id) AS first_seen'))
    // The newsletter choice from their latest message.
    .select(db.raw('(SELECT newsletter_opt_in FROM inquiry WHERE contact_id = c.contact_id ORDER BY created_at DESC, inquiry_id DESC LIMIT 1) AS newsletter'));
  if (where) query = where(query);
  const rows = await query;
  return rows.map((row) => ({
    id: row.contact_id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    organization: row.organization_name || '',
    role: row.role_title || '',
    country: row.country_region || '',
    newsletter: Boolean(row.newsletter),
    createdAt: row.first_seen,
  }));
}

async function loadInquiries(where) {
  let query = db('inquiry as i').select(inquiryColumns);
  if (where) query = where(query);
  const rows = await query;
  if (!rows.length) return [];
  const ids = rows.map((row) => row.inquiry_id);
  const [pillarRows, supportRows, contacts] = await Promise.all([
    db('inquiry_pillar as ip').join('pillar as p', 'p.pillar_id', 'ip.pillar_id').whereIn('ip.inquiry_id', ids).select('ip.inquiry_id', 'p.name'),
    db('inquiry_support as s').join('support_type as t', 't.support_type_id', 's.support_type_id').whereIn('s.inquiry_id', ids).select('s.inquiry_id', 't.support_name'),
    loadContacts((q) => q.whereIn('c.contact_id', [...new Set(rows.map((row) => row.contact_id))])),
  ]);
  const people = await staff.listStaff();
  const contactsById = new Map(contacts.map((contact) => [contact.id, contact]));
  const pillars = new Map();
  for (const row of pillarRows) pillars.set(row.inquiry_id, [...(pillars.get(row.inquiry_id) || []), pillarSlugs[row.name] || row.name]);
  const support = new Map(supportRows.map((row) => [row.inquiry_id, supportSlugs[row.support_name] || row.support_name]));

  return rows.map((row) => describe({
    id: row.inquiry_id,
    contactId: row.contact_id,
    contact: contactsById.get(row.contact_id) || null,
    assignedTo: row.assigned_staff_id,
    assignee: people.find((person) => person.id === row.assigned_staff_id) || null,
    status: row.status,
    inquiryType: row.inquiry_type,
    supportType: support.get(row.inquiry_id) || 'not-sure',
    pillars: (pillars.get(row.inquiry_id) || []).sort(),
    givingRange: row.giving_range,
    university: row.university_name,
    program: row.university_program,
    equipmentDescription: row.equipment_description,
    wantsInstructions: row.wants_instructions,
    message: row.message,
    sourcePage: row.source_page,
    consentToContact: row.contact_consent,
    newsletter: row.newsletter_opt_in,
    followUpOn: row.follow_up_on,
    followUpNote: row.follow_up_note,
    journeyStage: row.journey_stage,
    journeyVersion: row.journey_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    closedAt: row.closed_at,
  }));
}

function describe(inquiry) {
  const followUp = followUpState(inquiry.followUpOn);
  return {
    ...inquiry,
    inquiryTypeLabel: optionLabel(content.inquiryTypes, inquiry.inquiryType),
    supportTypeLabel: optionLabel(content.supportTypes, inquiry.supportType),
    givingRangeLabel: inquiry.givingRange ? optionLabel(content.givingRanges, inquiry.givingRange) : null,
    pillarLabels: inquiry.pillars.map(pillarLabel),
    followUpState: followUp,
    followUpLabel: followUp ? FOLLOW_UP_STATES[followUp] : null,
  };
}

/**
 * Inquiries, newest first, with optional filters:
 *   status, type, assigned ('me' | 'none' | staff id), followUp ('due'), q (search)
 */
async function listInquiries({ status, type, assigned, followUp, q, userId } = {}) {
  const search = (q || '').trim().toLowerCase();
  return (await loadInquiries())
    .filter((inquiry) => !status || inquiry.status === status)
    .filter((inquiry) => !type || inquiry.inquiryType === type)
    .filter((inquiry) => {
      if (!assigned) return true;
      if (assigned === 'none') return !inquiry.assignedTo;
      if (assigned === 'me') return inquiry.assignedTo === userId;
      return inquiry.assignedTo === Number(assigned);
    })
    .filter((inquiry) => followUp !== 'due' || (['overdue', 'today'].includes(inquiry.followUpState) && !journey(inquiry).terminal))
    .filter((inquiry) => {
      if (!search) return true;
      const haystack = [inquiry.contact?.name, inquiry.contact?.email, inquiry.contact?.organization, inquiry.message].join(' ').toLowerCase();
      return haystack.includes(search);
    })
    .sort(byNewest);
}

const validId = (id) => Number.isSafeInteger(Number(id)) && Number(id) > 0;

/** One inquiry with the contact's other inquiries, notes, history and emails. */
async function getInquiry(id) {
  if (!validId(id)) return null;
  const [inquiry] = await loadInquiries((query) => query.where('i.inquiry_id', Number(id)));
  if (!inquiry) return null;
  const siblings = await loadInquiries((query) => query.where('i.contact_id', inquiry.contactId));
  const siblingIds = siblings.map((item) => item.id);
  const [noteRows, history, events] = await Promise.all([
    db('inquiry_note as n').leftJoin('staff_user as s', 's.staff_id', 'n.staff_id').whereIn('n.inquiry_id', siblingIds)
      .select('n.note_id', 'n.inquiry_id', 'n.staff_id', 'n.note_text', 'n.created_at', 's.name as author_name'),
    audit.historyFor('inquiry', inquiry.id),
    db('inquiry_journey_event').where({ inquiry_id: inquiry.id }).orderBy('event_id').select('stage', 'note', 'staff_id', 'created_at'),
  ]);
  return {
    ...inquiry,
    journeyEvents: events.map((event) => ({ stage: event.stage, note: event.note, authorId: event.staff_id, createdAt: event.created_at })),
    otherInquiries: siblings.filter((item) => item.id !== inquiry.id).sort(byNewest),
    // Notes belong to an inquiry, but staff see every note about the contact.
    notes: noteRows.map((row) => ({
      id: row.note_id, contactId: inquiry.contactId, inquiryId: row.inquiry_id, authorId: row.staff_id,
      body: row.note_text, createdAt: row.created_at, authorName: row.author_name || 'Unknown',
    })).sort(byNewest),
    history,
    emails: emails.listEmails().filter((email) => email.relatedHref === `/office/supporters/${inquiry.id}`),
  };
}

// ----------------------------------------------------------------- Changes

async function addNote(actorId, inquiryId, body) {
  return db.transaction(async (trx) => {
    const inquiry = await trx('inquiry').where({ inquiry_id: Number(inquiryId) }).first('inquiry_id');
    if (!inquiry) return null;
    const [note] = await trx('inquiry_note').insert({ inquiry_id: inquiry.inquiry_id, staff_id: actorId, note_text: body }).returning('note_id');
    await trx('inquiry').where({ inquiry_id: inquiry.inquiry_id }).update({ updated_at: trx.fn.now() });
    await audit.log(trx, actorId, 'inquiry', inquiry.inquiry_id, 'note', 'Added a note');
    return note;
  });
}

/**
 * Status, assignment and follow-up changes, inside `trx` when given one.
 * Assigning someone else queues a (not sent) notification email to them.
 */
async function updateInquiry(actorId, id, { status, assignedTo, followUpOn, followUpNote }, trx) {
  if (!trx) return db.transaction((inner) => updateInquiry(actorId, id, { status, assignedTo, followUpOn, followUpNote }, inner));
  const row = await trx('inquiry as i').join('contact as c', 'c.contact_id', 'i.contact_id').forUpdate('i')
    .where('i.inquiry_id', Number(id)).first('i.*', 'c.name as contact_name');
  if (!row) return null;
  const changes = { updated_at: trx.fn.now(), journey_version: row.journey_version + 1 };

  if (status !== undefined && status !== row.status) {
    await audit.log(trx, actorId, 'inquiry', row.inquiry_id, 'status', `Changed status from “${row.status}” to “${status}”`);
    Object.assign(changes, { status, closed_at: status === 'Closed' ? trx.fn.now() : null, journey_stage: null });
  }
  if (assignedTo !== undefined && (assignedTo || null) !== row.assigned_staff_id) {
    const assignee = assignedTo ? await staff.getStaff(assignedTo) : null;
    await audit.log(trx, actorId, 'inquiry', row.inquiry_id, 'assigned', assignee ? `Assigned to ${assignee.name}` : 'Removed the assignment');
    changes.assigned_staff_id = assignee ? assignee.id : null;
    if (assignee && assignee.id !== actorId) {
      const actor = await staff.getStaff(actorId);
      emails.queueEmail({
        to: assignee.email,
        subject: `Assigned to you: message from ${row.contact_name}`,
        body: `Hello ${assignee.name},\n\n${actor?.name || 'A colleague'} assigned you a supporter message from ${row.contact_name}.\nOpen it in the office workspace: /office/supporters/${row.inquiry_id}`,
        kind: 'Staff notification',
        relatedLabel: `Inquiry from ${row.contact_name}`,
        relatedHref: `/office/supporters/${row.inquiry_id}`,
      });
    }
  }
  if (followUpOn !== undefined && (followUpOn || null) !== row.follow_up_on) {
    await audit.log(trx, actorId, 'inquiry', row.inquiry_id, 'follow-up', followUpOn ? `Set a follow-up for ${followUpOn}` : 'Cleared the follow-up');
    changes.follow_up_on = followUpOn || null;
  }
  if (followUpNote !== undefined) changes.follow_up_note = followUpNote || null;
  await trx('inquiry').where({ inquiry_id: row.inquiry_id }).update(changes);
  return { id: row.inquiry_id };
}

/**
 * Records a stage on the contact page's journey. `baseVersion` is the
 * version the form was opened at: if someone saved since, nothing changes.
 * Never processes a payment or sends mail.
 */
async function recordInquiryJourney(actorId, id, { stage, note, baseVersion, ...followUp }) {
  const target = STAGES.find((item) => item.value === stage);
  if (!target) return { error: 'invalid-stage' };
  return db.transaction(async (trx) => {
    const row = await trx('inquiry').where({ inquiry_id: Number(id) }).forUpdate().first();
    if (!row) return { error: 'not-found' };
    if (!/^\d+$/.test(String(baseVersion)) || Number(baseVersion) !== row.journey_version) return { error: 'conflict' };
    const support = await trx('inquiry_support as s').join('support_type as t', 't.support_type_id', 's.support_type_id')
      .where('s.inquiry_id', row.inquiry_id).first('t.support_name');
    const current = { status: row.status, journeyStage: row.journey_stage, sourcePage: row.source_page, inquiryType: row.inquiry_type, supportType: supportSlugs[support?.support_name] };
    const previous = journey(current);
    const changing = previous.stage !== stage;
    if (changing && (['completed', 'closed'].includes(stage) || STAGES.indexOf(target) < previous.index) && !note?.trim()) return { error: 'note-required' };

    await updateInquiry(actorId, row.inquiry_id, followUp, trx);
    if (changing) {
      await trx('inquiry_journey_event').insert({ inquiry_id: row.inquiry_id, stage, note: note || null, staff_id: actorId });
      await trx('inquiry').where({ inquiry_id: row.inquiry_id }).update({
        status: target.status, journey_stage: stage, closed_at: stage === 'closed' ? trx.fn.now() : null,
      });
      const label = journey({ ...current, status: target.status, journeyStage: stage }).label;
      await audit.log(trx, actorId, 'inquiry', row.inquiry_id, 'journey', `Journey: ${previous.label} → ${label}${note ? `. ${note}` : ''}`);
    } else if (note) {
      await trx('inquiry_note').insert({ inquiry_id: row.inquiry_id, staff_id: actorId, note_text: note });
      await audit.log(trx, actorId, 'inquiry', row.inquiry_id, 'note', 'Added a note');
    }
    return { inquiry: { id: row.inquiry_id } };
  });
}

/**
 * Queues (does not send) the acknowledgment and staff notifications for a
 * message from the public form.
 * TODO: Connect email sending. The acknowledgment must not repeat the
 * person's message, so the form can't send spam to someone else's address.
 */
async function notifyNewInquiry(record) {
  const href = `/office/supporters/${record.id}`;
  emails.queueEmail({
    to: record.email,
    subject: 'Thank you for contacting SR&C',
    body: `Hello ${record.name},\n\nThank you for getting in touch with Solomon Rise & Care. A member of our team will reply within five working days.\n\nSR&C team`,
    kind: 'Acknowledgment',
    relatedLabel: `Inquiry from ${record.name}`,
    relatedHref: href,
  });
  for (const person of await staff.reviewers()) {
    emails.queueEmail({
      to: person.email,
      subject: `New supporter message: ${record.name} (${optionLabel(content.inquiryTypes, record.inquiryType)})`,
      body: `A new message arrived from ${record.sourcePage}.\nOpen it in the office workspace: ${href}`,
      kind: 'Staff notification',
      relatedLabel: `Inquiry from ${record.name}`,
      relatedHref: href,
    });
  }
}

// ---------------------------------------------------------------- Contacts

async function listContacts() {
  const [contacts, counts] = await Promise.all([
    loadContacts(),
    db('inquiry').groupBy('contact_id').select('contact_id').count({ total: '*' }),
  ]);
  const totals = new Map(counts.map((row) => [row.contact_id, Number(row.total)]));
  return contacts.map((contact) => ({ ...contact, inquiryCount: totals.get(contact.id) || 0 }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function getContact(id) {
  if (!validId(id)) return null;
  return (await loadContacts((query) => query.where('c.contact_id', Number(id))))[0] || null;
}

const emailTaken = async (knex, email, exceptId) => Boolean(await knex('contact')
  .whereRaw('lower(email) = lower(?)', [email]).modify((q) => exceptId && q.whereNot('contact_id', exceptId)).first('contact_id'));

async function organizationId(trx, name, type) {
  if (!name) return null;
  const [row] = await trx('organization').insert({ organization_name: name, organization_type: type || 'other' })
    .onConflict(['organization_name', 'organization_type']).merge().returning('organization_id');
  return row.organization_id;
}

/**
 * Adds a contact, with an inquiry entry so they show in the inbox.
 * Returns { contact, inquiry } or { error: 'email-taken' }.
 */
async function createContact(actorId, fields) {
  return db.transaction(async (trx) => {
    if (await emailTaken(trx, fields.email)) return { error: 'email-taken' };
    const inquiryType = content.inquiryTypes.some((type) => type.value === fields.inquiryType) ? fields.inquiryType : 'other';
    const [contact] = await trx('contact').insert({
      organization_id: await organizationId(trx, fields.organization, inquiryType),
      name: fields.name, email: fields.email, phone: fields.phone || null,
      country_region: fields.country || '', role_title: fields.role || null,
    }).returning('contact_id');
    const [inquiry] = await trx('inquiry').insert({
      contact_id: contact.contact_id, assigned_staff_id: actorId, inquiry_type: inquiryType, status: 'New',
      message: fields.message || 'Added by staff.', source_page: STAFF_SOURCE,
      // Staff recorded the contact; the person hasn't ticked a consent box.
      contact_consent: false, newsletter_opt_in: Boolean(fields.newsletter),
    }).returning('inquiry_id');
    const supportIds = await lookupIds(trx, 'support_type', 'support_type_id', 'support_name', [SUPPORT_LABELS['not-sure']]);
    await trx('inquiry_support').insert({ inquiry_id: inquiry.inquiry_id, support_type_id: supportIds.get(SUPPORT_LABELS['not-sure']) });
    await audit.log(trx, actorId, 'inquiry', inquiry.inquiry_id, 'contact-added', 'Added this contact');
    return { contact: { id: contact.contact_id }, inquiry: { id: inquiry.inquiry_id, contactId: contact.contact_id } };
  });
}

/** Staff corrections to a contact. Returns { contact } or { error }. */
async function updateContact(actorId, id, fields, inquiryId) {
  return db.transaction(async (trx) => {
    const contact = await trx('contact').where({ contact_id: Number(id) }).forUpdate().first('contact_id');
    if (!contact) return { error: 'not-found' };
    if (await emailTaken(trx, fields.email, contact.contact_id)) return { error: 'email-taken' };
    const latest = await trx('inquiry').where({ contact_id: contact.contact_id }).orderBy('created_at', 'desc').first('inquiry_type');
    await trx('contact').where({ contact_id: contact.contact_id }).update({
      organization_id: await organizationId(trx, fields.organization, latest?.inquiry_type),
      name: fields.name, email: fields.email, phone: fields.phone || null,
      country_region: fields.country || '', role_title: fields.role || null,
    });
    // The newsletter choice is kept with each message; a correction applies to all of them.
    await trx('inquiry').where({ contact_id: contact.contact_id }).update({ newsletter_opt_in: Boolean(fields.newsletter) });
    if (inquiryId) await audit.log(trx, actorId, 'inquiry', Number(inquiryId), 'contact-updated', 'Updated contact details');
    return { contact: { id: contact.contact_id } };
  });
}

/**
 * Deletes a contact with all their inquiries and notes (for example, a
 * request to erase their data). The history keeps only that a contact was
 * deleted, never who.
 */
async function deleteContact(actorId, id) {
  return db.transaction(async (trx) => {
    const contact = await trx('contact').where({ contact_id: Number(id) }).forUpdate().first('contact_id');
    if (!contact) return false;
    const inquiryIds = trx('inquiry').where({ contact_id: contact.contact_id }).select('inquiry_id');
    for (const table of ['inquiry_note', 'inquiry_journey_event', 'inquiry_pillar', 'inquiry_support']) {
      await trx(table).whereIn('inquiry_id', inquiryIds).delete();
    }
    await trx('inquiry').where({ contact_id: contact.contact_id }).delete();
    await trx('contact').where({ contact_id: contact.contact_id }).delete();
    await audit.log(trx, actorId, 'contact', contact.contact_id, 'deleted', 'Deleted a contact and their messages');
    return true;
  });
}

/** The inquiry counts on the office home page. */
async function summary(userId) {
  const all = await loadInquiries();
  const open = all.filter((inquiry) => !journey(inquiry).terminal);
  return {
    newInquiries: all.filter((inquiry) => inquiry.status === 'New').length,
    myInquiries: open.filter((inquiry) => inquiry.assignedTo === userId).length,
    followUpsDue: open.filter((inquiry) => ['overdue', 'today'].includes(inquiry.followUpState)).length,
  };
}

module.exports = {
  STAFF_SOURCE, listInquiries, getInquiry, addNote, updateInquiry, recordInquiryJourney, notifyNewInquiry,
  listContacts, getContact, createContact, updateContact, deleteContact, summary,
};
