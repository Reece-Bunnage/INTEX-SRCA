/**
 * TEMPORARY DEMO STATE for the staff prototype (office and field worker).
 *
 * The backend (database, staff sign-in, email) doesn't exist yet. Until it
 * does, routes call the functions in this module, which work on in-memory
 * copies of the FICTIONAL mock data in data/mock/. Every change is lost when
 * the server restarts, or when someone presses "Reset demo data".
 *
 * Swapping in the backend means rewriting these functions to call the
 * backend API. They already return promises-friendly plain objects and the
 * routes and views don't need to change. Each function notes what the real
 * version must do.
 */

const crypto = require('node:crypto');
const content = require('./content');
const mockStaff = require('./mock/staff');
const mockSupporters = require('./mock/supporters');
const mockRecords = require('./mock/work-records');
const mockContent = require('./mock/content');
const { roleLabel } = require('../lib/permissions');
const { STAGES, journey } = require('../lib/crm');

const clone = (value) => structuredClone(value);
const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

let state;

function resetDemo() {
  require('./site-pages').reset();
  state = {
    staff: clone(mockStaff.staff),
    contacts: clone(mockSupporters.contacts),
    inquiries: clone(mockSupporters.inquiries),
    notes: clone(mockSupporters.notes),
    records: clone(mockRecords.workRecords).map((record) => ({ conflicts: [], ...record })),
    stories: clone(mockContent.stories),
    consents: clone(mockContent.consents),
    withdrawalRequests: clone(mockContent.withdrawalRequests),
    emails: clone(mockContent.emails),
    activity: [],
    photoWithdrawals: {},
    nextId: 1000,
    startedAt: now(),
  };
}
resetDemo();

const nextId = () => state.nextId++;

// Built-in lookups, used by views to show familiar names instead of ids.
const optionLabel = (options, value) => options.find((option) => option.value === value)?.label || value || '—';
const pillarLabel = (slug) => optionLabel(content.pillarInterests, slug);
const kindLabel = (kind) => optionLabel(mockRecords.recordKinds, kind);

// ------------------------------------------------------------- Activity

/**
 * A plain-language history line ("Daniel M. assigned this to Grace T.").
 * TODO: Write these to the backend's audit log, with the signed-in user,
 * time and IP address recorded by the server.
 */
function logActivity(userId, entityType, entityId, summary) {
  state.activity.unshift({ id: nextId(), userId, entityType, entityId: String(entityId), summary, createdAt: now() });
}

const activityFor = (entityType, entityId) =>
  state.activity.filter((entry) => entry.entityType === entityType && entry.entityId === String(entityId)).map(withAuthor);

const recentActivity = (limit = 8) => state.activity.slice(0, limit).map(withAuthor);

function withAuthor(entry) {
  return { ...entry, authorName: getStaff(entry.userId)?.name || 'System' };
}

// ----------------------------------------------------------------- Staff

// TODO: Load staff accounts from the backend API.
const listStaff = () => state.staff.map((person) => ({ ...person, roleLabel: roleLabel(person.role) }));
const getStaff = (id) => state.staff.find((person) => person.id === Number(id)) || null;
const staffByEmail = (email) => state.staff.find((person) => person.email.toLowerCase() === String(email).trim().toLowerCase()) || null;
/** The demo person used when the role switcher picks a role. */
const demoStaffForRole = (role) => state.staff.find((person) => person.role === role && person.active) || null;
const reviewers = () => state.staff.filter((person) => person.active && ['editor', 'admin'].includes(person.role));

/**
 * TODO: Create the account through the backend: store a hashed temporary
 * password, email an invitation, and require MFA enrollment at first sign-in.
 */
function addStaff(actorId, { name, email, role, title, assignedKinds }) {
  const person = { id: nextId(), name, email, role, title: title || '', active: true, assignedKinds, lastSignIn: null, lastPhoneContact: null };
  state.staff.push(person);
  logActivity(actorId, 'staff', person.id, `Added ${name} as ${roleLabel(role)}`);
  return person;
}

// TODO: Save role and access changes through the backend, which must refuse
// to demote or deactivate the last active administrator.
function updateStaff(actorId, id, changes) {
  const person = getStaff(id);
  if (!person) return { error: 'not-found' };
  if (person.role === 'admin' && (changes.role && changes.role !== 'admin' || changes.active === false)) {
    const otherAdmins = state.staff.filter((other) => other.id !== person.id && other.role === 'admin' && other.active);
    if (otherAdmins.length === 0) return { error: 'last-admin' };
  }
  if (changes.role && changes.role !== person.role) logActivity(actorId, 'staff', id, `Changed ${person.name}’s role to ${roleLabel(changes.role)}`);
  if (changes.active !== undefined && changes.active !== person.active) logActivity(actorId, 'staff', id, `${changes.active ? 'Reactivated' : 'Deactivated'} ${person.name}’s account`);
  if (changes.assignedKinds) logActivity(actorId, 'staff', id, `Updated ${person.name}’s assigned work`);
  Object.assign(person, changes);
  return { person };
}

// TODO: Connect staff authentication and MFA. A real reset clears the
// person's MFA secret and recovery codes and signs out their devices.
// Future integration note only: the prototype has no MFA reset action.

// --------------------------------------------------------------- Emails

/**
 * Records an email the system WOULD send. Nothing is sent.
 * TODO: Connect email acknowledgments and staff notifications. The backend
 * should queue the message, send it through the mail provider (for example
 * Amazon SES), retry failures and record delivery status here.
 */
function queueEmail({ to, subject, body, kind, relatedLabel, relatedHref }) {
  const email = { id: nextId(), to, subject, body, kind, relatedLabel, relatedHref, createdAt: now() };
  state.emails.unshift(email);
  return email;
}

const listEmails = () => state.emails.map((email) => ({ ...email }));

// ------------------------------------------------------------ Supporters

const FOLLOW_UP_STATES = { overdue: 'Overdue', today: 'Due today', soon: 'Due soon', later: 'Scheduled' };

function followUpState(dateString) {
  if (!dateString) return null;
  const days = Math.round((new Date(`${dateString}T00:00:00Z`) - new Date(`${today()}T00:00:00Z`)) / 86400000);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  return days <= 3 ? 'soon' : 'later';
}

const getContact = (id) => state.contacts.find((contact) => contact.id === Number(id)) || null;

function describeInquiry(inquiry) {
  const contact = getContact(inquiry.contactId);
  const followUp = followUpState(inquiry.followUpOn);
  return {
    ...inquiry,
    contact,
    assignee: getStaff(inquiry.assignedTo),
    inquiryTypeLabel: optionLabel(content.inquiryTypes, inquiry.inquiryType),
    supportTypeLabel: optionLabel(content.supportTypes, inquiry.supportType),
    givingRangeLabel: inquiry.givingRange ? optionLabel(content.givingRanges, inquiry.givingRange) : null,
    pillarLabels: inquiry.pillars.map(pillarLabel),
    followUpState: followUp,
    followUpLabel: followUp ? FOLLOW_UP_STATES[followUp] : null,
  };
}

/**
 * Supporter messages, newest first, with optional filters:
 *   status, type, assigned ('me' | 'none' | staff id), followUp ('due'), q (search)
 * TODO: Load contacts from the backend API, filtering and paging on the server.
 */
function listInquiries({ status, type, assigned, followUp, q, userId } = {}) {
  const search = (q || '').trim().toLowerCase();
  return state.inquiries
    .map(describeInquiry)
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
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function getInquiry(id) {
  const inquiry = state.inquiries.find((item) => item.id === Number(id));
  if (!inquiry) return null;
  const described = describeInquiry(inquiry);
  return {
    ...described,
    otherInquiries: state.inquiries
      .filter((item) => item.contactId === inquiry.contactId && item.id !== inquiry.id)
      .map(describeInquiry)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    notes: state.notes
      .filter((note) => note.contactId === inquiry.contactId)
      .map((note) => ({ ...note, authorName: getStaff(note.authorId)?.name || 'Unknown' }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    history: activityFor('inquiry', inquiry.id),
    emails: state.emails.filter((email) => email.relatedHref === `/office/supporters/${inquiry.id}`),
  };
}

// TODO: Save contact changes when the backend is available.
function addNote(actorId, inquiryId, body) {
  const inquiry = state.inquiries.find((item) => item.id === Number(inquiryId));
  if (!inquiry) return null;
  const note = { id: nextId(), contactId: inquiry.contactId, inquiryId: inquiry.id, authorId: actorId, body, createdAt: now() };
  state.notes.push(note);
  inquiry.updatedAt = note.createdAt;
  logActivity(actorId, 'inquiry', inquiry.id, 'Added a note');
  return note;
}

/**
 * Status, assignment and follow-up changes. Assigning someone queues a
 * (demo) notification email to them.
 * TODO: Save contact changes when the backend is available.
 */
function updateInquiry(actorId, id, { status, assignedTo, followUpOn, followUpNote }) {
  const inquiry = state.inquiries.find((item) => item.id === Number(id));
  if (!inquiry) return null;
  const contact = getContact(inquiry.contactId);

  if (status !== undefined && status !== inquiry.status) {
    logActivity(actorId, 'inquiry', id, `Changed status from “${inquiry.status}” to “${status}”`);
    inquiry.status = status;
    inquiry.closedAt = status === 'Closed' ? now() : null;
    // Legacy status edits invalidate explicit journey state and stale forms.
    delete inquiry.journeyStage;
  }
  if (assignedTo !== undefined && assignedTo !== inquiry.assignedTo) {
    const assignee = getStaff(assignedTo);
    logActivity(actorId, 'inquiry', id, assignee ? `Assigned to ${assignee.name}` : 'Removed the assignment');
    inquiry.assignedTo = assignee ? assignee.id : null;
    if (assignee && assignee.id !== actorId) {
      queueEmail({
        to: assignee.email,
        subject: `Assigned to you: message from ${contact?.name}`,
        body: `Hello ${assignee.name},\n\n${getStaff(actorId)?.name || 'A colleague'} assigned you a supporter message from ${contact?.name}.\nOpen it in the office workspace: /office/supporters/${id}`,
        kind: 'Staff notification',
        relatedLabel: `Inquiry from ${contact?.name}`,
        relatedHref: `/office/supporters/${id}`,
      });
    }
  }
  if (followUpOn !== undefined && (followUpOn || null) !== inquiry.followUpOn) {
    logActivity(actorId, 'inquiry', id, followUpOn ? `Set a follow-up for ${followUpOn}` : 'Cleared the follow-up');
    inquiry.followUpOn = followUpOn || null;
  }
  if (followUpNote !== undefined) inquiry.followUpNote = followUpNote || null;
  inquiry.updatedAt = now();
  inquiry.journeyVersion = (inquiry.journeyVersion || 0) + 1;
  return inquiry;
}

/** Explicit manual outcome recording; never processes a payment or sends mail. */
function recordInquiryJourney(actorId, id, { stage, note, baseVersion, ...followUp }) {
  const inquiry = state.inquiries.find((item) => item.id === Number(id));
  if (!inquiry) return { error: 'not-found' };
  const target = STAGES.find((item) => item.value === stage);
  if (!target) return { error: 'invalid-stage' };
  if (!/^\d+$/.test(String(baseVersion)) || !Number.isSafeInteger(Number(baseVersion)) || Number(baseVersion) !== (inquiry.journeyVersion || 0)) return { error: 'conflict' };
  const previous = journey(inquiry);
  const changing = previous.stage !== stage;
  if (changing && (['completed', 'closed'].includes(stage) || STAGES.indexOf(target) < previous.index) && !note?.trim()) return { error: 'note-required' };
  updateInquiry(actorId, inquiry.id, followUp);
  if (changing) {
    const event = { stage, note: note || null, authorId: actorId, createdAt: now() };
    inquiry.journeyEvents = [...(inquiry.journeyEvents || []), event];
    inquiry.status = target.status;
    inquiry.closedAt = stage === 'closed' ? now() : null;
    inquiry.journeyStage = stage;
    const label = journey(inquiry).label;
    logActivity(actorId, 'inquiry', inquiry.id, `Journey: ${previous.label} → ${label}${note ? `. ${note}` : ''}`);
  } else if (note) addNote(actorId, inquiry.id, note);
  return { inquiry };
}

/**
 * Called after the public inquiry form saves a message, so it appears in the
 * prototype CRM with a demo acknowledgment and staff notification.
 * TODO: Connect email acknowledgments and staff notifications. The
 * acknowledgment must not repeat the person's message back to them, so the
 * form can't be used to send spam to someone else's address.
 */
function receivePublicInquiry(record) {
  let contact = state.contacts.find((item) => item.email && item.email.toLowerCase() === record.email.toLowerCase());
  if (!contact) {
    contact = { id: nextId(), name: record.name, email: record.email, phone: record.phone, organization: record.organization, role: record.role, country: record.country, newsletter: record.newsletter, createdAt: now() };
    state.contacts.push(contact);
  }
  const inquiry = {
    id: nextId(),
    contactId: contact.id,
    sourcePage: record.sourcePage,
    inquiryType: record.inquiryType,
    supportType: record.supportType,
    pillars: record.pillars,
    givingRange: record.givingRange,
    university: record.university,
    program: record.program,
    equipmentDescription: record.equipmentDescription,
    message: record.message,
    status: 'New',
    assignedTo: null,
    followUpOn: null,
    followUpNote: null,
    createdAt: now(),
  };
  state.inquiries.push(inquiry);
  logActivity(null, 'inquiry', inquiry.id, `Received from the public form on ${record.sourcePage}`);

  const href = `/office/supporters/${inquiry.id}`;
  queueEmail({
    to: record.email,
    subject: 'Thank you for contacting SR&C',
    body: `Hello ${record.name},\n\nThank you for getting in touch with Solomon Rise & Care. A member of our team will reply within five working days.\n\nSR&C team`,
    kind: 'Acknowledgment',
    relatedLabel: `Inquiry from ${record.name}`,
    relatedHref: href,
  });
  const notifyList = state.staff.filter((person) => person.active && ['editor', 'admin'].includes(person.role));
  for (const person of notifyList) {
    queueEmail({
      to: person.email,
      subject: `New supporter message: ${record.name} (${optionLabel(content.inquiryTypes, record.inquiryType)})`,
      body: `A new message arrived from ${record.sourcePage}.\nOpen it in the office workspace: ${href}`,
      kind: 'Staff notification',
      relatedLabel: `Inquiry from ${record.name}`,
      relatedHref: href,
    });
  }
  return inquiry;
}

// TODO: Load contacts from the backend API.
function listContacts() {
  return state.contacts
    .map((contact) => ({ ...contact, inquiryCount: state.inquiries.filter((item) => item.contactId === contact.id).length }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// TODO: Save contact changes when the backend is available.
function createContact(actorId, fields) {
  const contact = { id: nextId(), ...fields, createdAt: now() };
  state.contacts.push(contact);
  // A contact added by staff gets an inquiry entry so it shows in the list.
  const inquiry = {
    id: nextId(), contactId: contact.id, sourcePage: 'Added by staff', inquiryType: fields.inquiryType || 'other', supportType: 'not-sure',
    pillars: [], message: fields.message || 'Added by staff.', status: 'New', assignedTo: actorId, followUpOn: null, followUpNote: null, createdAt: now(),
  };
  state.inquiries.push(inquiry);
  logActivity(actorId, 'inquiry', inquiry.id, `Added ${contact.name} as a contact`);
  return { contact, inquiry };
}

// TODO: Save contact changes when the backend is available.
function updateContact(actorId, id, fields, inquiryId) {
  const contact = getContact(id);
  if (!contact) return null;
  Object.assign(contact, fields);
  if (inquiryId) logActivity(actorId, 'inquiry', inquiryId, 'Updated contact details');
  return contact;
}

/**
 * Deletes a contact with all their inquiries and notes (for example, a
 * request to erase their data).
 * TODO: Delete through the backend, keeping an audit entry without the
 * personal details.
 */
function deleteContact(actorId, id) {
  const contact = getContact(id);
  if (!contact) return false;
  state.contacts = state.contacts.filter((item) => item.id !== contact.id);
  state.inquiries = state.inquiries.filter((item) => item.contactId !== contact.id);
  state.notes = state.notes.filter((item) => item.contactId !== contact.id);
  logActivity(actorId, 'contact', id, 'Deleted a contact and their messages');
  return true;
}

// ---------------------------------------------------------- Work records

const RECORD_STATUS = {
  submitted: { label: 'Waiting for a check', tone: 'info' },
  accepted: { label: 'Accepted', tone: 'success' },
  changes_requested: { label: 'Needs a change', tone: 'warning' },
};

/** "School payment — Lily P. (Year 4), Hillside Primary School" */
function recordTitle(record) {
  const d = record.details || {};
  const subject = {
    school_payment: [d.student, d.school],
    water_station: [d.household, record.community],
    home_visit: [d.household, record.community],
    business_update: [d.business],
  }[record.kind] || [];
  const detail = subject.filter(Boolean).join(', ');
  return detail ? `${kindLabel(record.kind)} — ${detail}` : kindLabel(record.kind);
}

function describeRecord(record) {
  return {
    ...record,
    title: recordTitle(record),
    kindLabel: kindLabel(record.kind),
    statusLabel: RECORD_STATUS[record.status].label,
    statusTone: RECORD_STATUS[record.status].tone,
    worker: getStaff(record.workerId),
    reviewer: getStaff(record.reviewedBy),
    photosReceived: record.photos.length,
    openConflicts: record.conflicts.filter((conflict) => !conflict.resolvedAt),
    history: activityFor('record', record.id),
  };
}

// TODO: Load work records from the backend API.
function listRecords({ status, workerId } = {}) {
  return state.records
    .filter((record) => !status || record.status === status)
    .filter((record) => !workerId || record.workerId === Number(workerId))
    .map(describeRecord)
    .sort((a, b) => (status === 'submitted' ? a.sentAt.localeCompare(b.sentAt) : b.updatedAt.localeCompare(a.updatedAt)));
}

const getRecord = (id) => {
  const record = state.records.find((item) => item.id === id);
  return record ? describeRecord(record) : null;
};

/** The copy of a record a phone is allowed to see (its own records only). */
function phoneCopy(record) {
  const { id, kind, details, occurredOn, community, location, status, version, reviewNote, photos, photosExpected, sentAt, updatedAt } = record;
  return {
    id, kind, details, occurredOn, community, location, status, version, reviewNote, photosExpected, sentAt, updatedAt,
    title: recordTitle(record),
    photoIds: photos.map((photo) => photo.id),
    hasOpenConflict: record.conflicts.some((conflict) => !conflict.resolvedAt),
  };
}

function recordsForWorker(workerId) {
  const worker = getStaff(workerId);
  if (worker) worker.lastPhoneContact = now();
  return state.records.filter((record) => record.workerId === Number(workerId)).map(phoneCopy);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Receives a record sent from a phone. The phone makes the record's id, so
 * sending the same record twice never creates a duplicate. `baseVersion` is
 * the version the phone started editing from: if the office changed the
 * record since then, both copies are kept and the office decides.
 *
 * TODO: Send records to the backend API. The server must check the record
 * belongs to the signed-in worker, validate every field, and do this
 * create / update / conflict check inside a database transaction.
 */
function receiveRecordFromPhone(workerId, payload) {
  if (!UUID.test(payload.id || '')) return { result: 'invalid', message: 'Record id is missing.' };
  const worker = getStaff(workerId);
  if (worker) worker.lastPhoneContact = now();
  const fields = {
    kind: payload.kind,
    details: payload.details || {},
    occurredOn: payload.occurredOn,
    community: payload.community || null,
    location: payload.location || null,
    photosExpected: Number(payload.photosExpected) || 0,
  };
  const existing = state.records.find((record) => record.id === payload.id);

  if (!existing) {
    const record = { id: payload.id, workerId: Number(workerId), ...fields, status: 'submitted', version: 1, clientRevision: payload.revision, reviewNote: null, photos: [], conflicts: [], sentAt: now(), updatedAt: now() };
    state.records.push(record);
    logActivity(workerId, 'record', record.id, 'Sent from phone');
    return { result: 'created', record: phoneCopy(record) };
  }
  if (existing.workerId !== Number(workerId)) return { result: 'forbidden' };
  if (payload.revision && existing.clientRevision === payload.revision) {
    return { result: 'duplicate', record: phoneCopy(existing) }; // a retry of a save we already have
  }
  if (Number(payload.baseVersion) !== existing.version) {
    existing.conflicts.push({
      id: nextId(),
      baseVersion: Number(payload.baseVersion),
      serverVersion: existing.version,
      officeCopy: { details: clone(existing.details), occurredOn: existing.occurredOn, community: existing.community },
      phoneCopy: { details: clone(fields.details), occurredOn: fields.occurredOn, community: fields.community },
      createdAt: now(),
    });
    existing.clientRevision = payload.revision;
    logActivity(workerId, 'record', existing.id, 'Phone sent changes to an older version. Both copies kept for the office.');
    return { result: 'conflict', record: phoneCopy(existing) };
  }
  Object.assign(existing, fields, { version: existing.version + 1, clientRevision: payload.revision, status: 'submitted', reviewNote: null, sentAt: now(), updatedAt: now() });
  // Photos the worker removed or retook on the phone are dropped.
  if (Array.isArray(payload.photoIds)) existing.photos = existing.photos.filter((item) => payload.photoIds.includes(item.id));
  logActivity(workerId, 'record', existing.id, 'Changed on the phone and sent again');
  return { result: 'updated', record: phoneCopy(existing) };
}

/**
 * Receives one compressed photo for a record. Retries with the same photo id
 * are ignored.
 * TODO: Upload evidence to private backend storage (for example Amazon S3
 * with no public access), strip location metadata, and serve it only to
 * staff with permission to see evidence.
 */
function receivePhotoFromPhone(workerId, recordId, photo) {
  const record = state.records.find((item) => item.id === recordId);
  if (!record) return { result: 'not-found' };
  if (record.workerId !== Number(workerId)) return { result: 'forbidden' };
  if (record.photos.some((item) => item.id === photo.id)) return { result: 'duplicate' };
  record.photos.push({
    id: photo.id,
    kind: photo.kind === 'receipt' ? 'receipt' : 'photo',
    src: photo.dataUrl,
    showsPerson: Boolean(photo.showsPerson),
    subjectIsChild: Boolean(photo.subjectIsChild),
    consentGiven: Boolean(photo.consentGiven),
    consentBy: photo.consentBy || null,
    uploaded: true,
  });
  return { result: 'created' };
}

// TODO: Save review decisions through the backend; notify the worker's phone.
function acceptRecord(actorId, id) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return null;
  Object.assign(record, { status: 'accepted', reviewNote: null, reviewedBy: actorId, reviewedAt: now(), updatedAt: now() });
  logActivity(actorId, 'record', id, 'Accepted the record');
  return record;
}

function requestChange(actorId, id, note) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return null;
  Object.assign(record, { status: 'changes_requested', reviewNote: note, reviewedBy: actorId, reviewedAt: now(), updatedAt: now() });
  logActivity(actorId, 'record', id, `Asked for a change: “${note}”`);
  return record;
}

/** Office correction of a record's details (makes a new version). */
function correctRecord(actorId, id, details) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return null;
  record.details = { ...record.details, ...details };
  record.version += 1;
  record.updatedAt = now();
  logActivity(actorId, 'record', id, `Office corrected the details (now version ${record.version})`);
  return record;
}

function resolveConflict(actorId, recordId, conflictId, choice) {
  const record = state.records.find((item) => item.id === recordId);
  const conflict = record?.conflicts.find((item) => item.id === Number(conflictId));
  if (!conflict || conflict.resolvedAt) return null;
  if (choice === 'used_phone') {
    Object.assign(record, conflict.phoneCopy);
    record.version += 1;
    record.status = 'submitted';
  }
  Object.assign(conflict, { resolution: choice, resolvedBy: actorId, resolvedAt: now() });
  record.updatedAt = now();
  logActivity(actorId, 'record', recordId, choice === 'used_phone' ? 'Kept the phone’s copy' : 'Kept the office copy');
  return record;
}

// ---------------------------------------------------- Consent and stories

const getConsent = (id) => state.consents.find((consent) => consent.id === Number(id)) || null;

/** Why a story version can't be published, or null if it can. */
function publishProblem(story, version) {
  if (story.hiddenReason) return 'Someone asked to withdraw this story. Deal with their request on the Consent page first.';
  const consent = version.consentId ? getConsent(version.consentId) : null;
  if (version.photo?.showsChildren) return 'Photos showing children are never published on the public site.';
  if (version.consentId && !consent) return 'The linked consent record can’t be found.';
  if (consent && consent.status !== 'active') return `${consent.subjectName} withdrew consent. This story can’t be published.`;
  if (consent && !consent.covers.story) return `${consent.subjectName}’s consent doesn’t cover stories.`;
  if (version.personLabel && !consent) return 'Link a consent record before naming a person, or remove the name.';
  if (version.personLabel && !consent.covers.name) return `${consent.subjectName}’s consent doesn’t cover using their name. Remove the name, or record new consent.`;
  if (version.photo?.showsPeople && !consent) return 'This photo shows people. Link a consent record that covers photos.';
  if (version.photo?.showsPeople && !consent.covers.photo) return `${consent.subjectName}’s consent doesn’t cover photos.`;
  return null;
}

function describeStory(story) {
  const latest = story.versions[story.versions.length - 1];
  const published = story.publishedVersionNo ? story.versions.find((version) => version.versionNo === story.publishedVersionNo) : null;
  const publishedConsent = published?.consentId ? getConsent(published.consentId) : null;
  const consentWithdrawn = publishedConsent && publishedConsent.status !== 'active';
  const isLive = Boolean(published) && !story.hiddenReason && !consentWithdrawn;

  let status;
  if (published && consentWithdrawn) status = { label: 'Off the site: consent withdrawn', tone: 'danger' };
  else if (published && story.hiddenReason) status = { label: 'Off the site: withdrawal requested', tone: 'danger' };
  else if (published && latest.versionNo !== published.versionNo) status = { label: 'Published · has unpublished changes', tone: 'warning' };
  else if (published) status = { label: 'Published', tone: 'success' };
  else status = { label: 'Draft', tone: 'neutral' };

  return {
    ...story,
    latest: { ...latest, authorName: getStaff(latest.createdBy)?.name || 'Unknown' },
    published,
    isLive,
    status,
    pillarLabel: pillarLabel(latest.pillar),
    consent: latest.consentId ? getConsent(latest.consentId) : null,
    publishProblem: publishProblem(story, latest),
    versions: story.versions.map((version) => ({ ...version, authorName: getStaff(version.createdBy)?.name || 'Unknown' })).reverse(),
    history: activityFor('story', story.id),
  };
}

// TODO: Load stories and their version history from the backend API.
const listStories = () => state.stories.map(describeStory).sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
const getStory = (id) => {
  const story = state.stories.find((item) => item.id === Number(id));
  return story ? describeStory(story) : null;
};

const slugify = (text) => text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'story';

/**
 * Saves a draft as a new version (every save is kept in the history).
 * TODO: Persist drafts, version history, and consent records in the backend.
 */
function saveStoryDraft(actorId, id, fields) {
  let story = id ? state.stories.find((item) => item.id === Number(id)) : null;
  if (!story) {
    let slug = slugify(fields.title);
    while (state.stories.some((item) => item.slug === slug)) slug = `${slug}-${nextId()}`;
    story = { id: nextId(), slug, publishedVersionNo: null, publishedAt: null, publishedBy: null, hiddenReason: null, versions: [] };
    state.stories.push(story);
  }
  const previous = story.versions[story.versions.length - 1];
  const version = {
    versionNo: (previous?.versionNo || 0) + 1,
    title: fields.title,
    pillar: fields.pillar,
    body: fields.body,
    personLabel: fields.personLabel || null,
    consentId: fields.consentId || null,
    photo: fields.photo === undefined ? previous?.photo || null : fields.photo,
    isDemo: false,
    changeNote: fields.changeNote || null,
    createdBy: actorId,
    createdAt: now(),
  };
  story.versions.push(version);
  logActivity(actorId, 'story', story.id, `Saved draft version ${version.versionNo}`);
  return describeStory(story);
}

/**
 * Publishes the latest version, if consent allows it.
 * TODO: Publish through the backend so the public site reads the published
 * version from the database. In this prototype the public site is NOT
 * changed.
 */
function publishStory(actorId, id) {
  const story = state.stories.find((item) => item.id === Number(id));
  if (!story) return { error: 'Story not found.' };
  const latest = story.versions[story.versions.length - 1];
  const problem = publishProblem(story, latest);
  if (problem) return { error: problem };
  Object.assign(story, { publishedVersionNo: latest.versionNo, publishedAt: now(), publishedBy: actorId });
  logActivity(actorId, 'story', story.id, `Published version ${latest.versionNo}`);
  return { story: describeStory(story) };
}

function unpublishStory(actorId, id) {
  const story = state.stories.find((item) => item.id === Number(id));
  if (!story) return null;
  Object.assign(story, { publishedVersionNo: null, publishedAt: null, publishedBy: null });
  logActivity(actorId, 'story', story.id, 'Took the story off the site');
  return describeStory(story);
}

function restoreStoryVersion(actorId, id, versionNo) {
  const story = state.stories.find((item) => item.id === Number(id));
  const old = story?.versions.find((version) => version.versionNo === Number(versionNo));
  if (!old) return null;
  return saveStoryDraft(actorId, story.id, { ...old, changeNote: `Restored from version ${old.versionNo}` });
}

/** What a draft would look like as a public story card. */
const previewStory = (story, versionNo) => {
  const version = story.versions.find((item) => item.versionNo === Number(versionNo)) || story.latest;
  return { slug: story.slug, pillar: version.pillar, title: version.title, body: version.body, personLabel: version.personLabel, photo: version.photo };
};

// TODO: Load consent records from the backend API.
function listConsents() {
  return state.consents
    .map((consent) => ({
      ...consent,
      recordedByName: getStaff(consent.recordedBy)?.name || 'Unknown',
      withdrawnByName: getStaff(consent.withdrawnBy)?.name || null,
      stories: state.stories.filter((story) => story.versions.some((version) => version.consentId === consent.id)).map((story) => ({ id: story.id, title: story.versions[story.versions.length - 1].title })),
    }))
    .sort((a, b) => b.givenOn.localeCompare(a.givenOn));
}

// TODO: Persist drafts, version history, and consent records in the backend.
function addConsent(actorId, fields) {
  const consent = { id: nextId(), ...fields, recordedBy: actorId, status: 'active', createdAt: now() };
  state.consents.push(consent);
  logActivity(actorId, 'consent', consent.id, `Recorded consent from ${fields.givenBy} for ${fields.subjectName}`);
  return consent;
}

/**
 * Marks consent withdrawn. Any story that relies on it comes off the public
 * site at once, because publishing checks consent every time.
 * TODO: Withdraw through the backend. The public site must check consent
 * when it reads stories and photos, so withdrawal takes effect immediately.
 */
function withdrawConsent(actorId, id, reason) {
  const consent = getConsent(id);
  if (!consent || consent.status === 'withdrawn') return null;
  Object.assign(consent, { status: 'withdrawn', withdrawnAt: now(), withdrawnBy: actorId, withdrawalReason: reason || null });
  logActivity(actorId, 'consent', id, `Withdrew consent for ${consent.subjectName}`);
  const affected = state.stories.filter((story) => story.versions.some((version) => version.consentId === consent.id));
  for (const story of affected) logActivity(actorId, 'story', story.id, `Taken off the site: ${consent.subjectName} withdrew consent`);
  return { consent, affectedStories: affected.map(describeStory) };
}

// TODO: Load withdrawal requests from the backend API.
function listWithdrawalRequests() {
  return state.withdrawalRequests
    .map((request) => ({ ...request, story: request.storyId ? getStory(request.storyId) : null, handledByName: getStaff(request.handledBy)?.name || null }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Confirms or declines a public withdrawal request. Confirming takes the
 * story off the site and withdraws the linked consent; declining puts a
 * paused story back.
 * TODO: Connect email acknowledgments and staff notifications, so the
 * person hears the outcome.
 */
function handleWithdrawalRequest(actorId, id, outcome, note) {
  const request = state.withdrawalRequests.find((item) => item.id === Number(id));
  if (!request || request.status !== 'open') return null;
  const story = state.stories.find((item) => item.id === request.storyId);
  if (outcome === 'withdrawn') {
    if (story) {
      story.hiddenReason = 'withdrawal';
      const consentId = story.versions[story.versions.length - 1].consentId;
      if (consentId) withdrawConsent(actorId, consentId, `Public withdrawal request from ${request.name}`);
    }
  } else if (story) {
    story.hiddenReason = null;
  }
  Object.assign(request, { status: outcome, outcomeNote: note || null, handledBy: actorId, handledAt: now() });
  logActivity(actorId, 'withdrawal', id, outcome === 'withdrawn' ? `Confirmed ${request.name}’s withdrawal request` : `Declined ${request.name}’s withdrawal request`);
  queueEmail({
    to: request.email,
    subject: 'Your request to SR&C',
    body: outcome === 'withdrawn'
      ? `Hello ${request.name},\n\nWe have removed the item you asked about from our website.\n\nSR&C team`
      : `Hello ${request.name},\n\nWe looked into your request. ${note || 'A member of our team will be in touch.'}\n\nSR&C team`,
    kind: 'Withdrawal outcome',
    relatedLabel: `Withdrawal request from ${request.name}`,
    relatedHref: '/office/consent#requests',
  });
  return request;
}

/**
 * The site's built-in photos (data/photos.js), for withdrawing one from the
 * public site.
 * TODO: Withdraw through the backend; the public site's photo register must
 * check the withdrawal list before showing or serving a photo. In this
 * prototype the public site keeps showing it.
 */
function listSitePhotos() {
  const { photos } = require('./photos');
  return Object.values(photos).map((photo) => ({
    key: photo.name,
    src: `/img/photos/${photo.name}-640.jpg`,
    alt: photo.alt,
    caption: photo.caption,
    consent: photo.consent,
    withdrawal: state.photoWithdrawals[photo.name] || null,
  }));
}

function withdrawSitePhoto(actorId, key, reason) {
  state.photoWithdrawals[key] = { reason, withdrawnBy: getStaff(actorId)?.name, withdrawnAt: now() };
  logActivity(actorId, 'photo', key, `Withdrew site photo “${key}”`);
}

// ------------------------------------------------------------- Dashboard

function officeSummary(userId) {
  return {
    toCheck: state.records.filter((record) => record.status === 'submitted').length,
    needingChanges: state.records.filter((record) => record.status === 'changes_requested').length,
    openConflicts: state.records.reduce((total, record) => total + record.conflicts.filter((conflict) => !conflict.resolvedAt).length, 0),
    newInquiries: state.inquiries.filter((inquiry) => inquiry.status === 'New').length,
    myInquiries: state.inquiries.filter((inquiry) => inquiry.assignedTo === userId && !journey(inquiry).terminal).length,
    followUpsDue: state.inquiries.filter((inquiry) => !journey(inquiry).terminal && ['overdue', 'today'].includes(followUpState(inquiry.followUpOn))).length,
    openWithdrawals: state.withdrawalRequests.filter((request) => request.status === 'open').length,
    unpublishedChanges: state.stories.map(describeStory).filter((story) => story.status.tone === 'warning' || story.status.label === 'Draft').length,
  };
}

const demoStartedAt = () => state.startedAt;

module.exports = {
  resetDemo,
  demoStartedAt,
  kindLabel,
  pillarLabel,
  recentActivity,
  // staff
  listStaff, getStaff, staffByEmail, demoStaffForRole, reviewers, addStaff, updateStaff,
  // email
  listEmails, queueEmail,
  // supporters
  listInquiries, getInquiry, addNote, updateInquiry, recordInquiryJourney, receivePublicInquiry, listContacts, getContact, createContact, updateContact, deleteContact,
  // records
  RECORD_STATUS, listRecords, getRecord, recordsForWorker, receiveRecordFromPhone, receivePhotoFromPhone, acceptRecord, requestChange, correctRecord, resolveConflict,
  // content and consent
  listStories, getStory, saveStoryDraft, publishStory, unpublishStory, restoreStoryVersion, previewStory,
  listConsents, getConsent, addConsent, withdrawConsent, listWithdrawalRequests, handleWithdrawalRequest, listSitePhotos, withdrawSitePhoto,
  officeSummary,
};
