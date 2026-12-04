// PostgreSQL is the source of truth for phone sync and office review.
const db = require('../db/knex');
const audit = require('./audit');
const { pagination } = require('../lib/pagination');
const { thumbnail } = require('../lib/evidence-thumbnail');
const { recordKinds } = require('./work-options');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId = (id) => typeof id === 'string' && UUID.test(id);
const iso = (value) => value ? new Date(value).toISOString() : null;
const statuses = { submitted: ['Waiting for a check', 'info'], accepted: ['Accepted', 'success'], changes_requested: ['Needs a change', 'warning'] };
// Deleted reports keep their row (sql/migrations/017) but are gone everywhere else.
const base = (knex = db) => knex('field_entry').whereNotNull('client_uuid').whereNull('deleted_at');
const kindLabel = (kind) => recordKinds.find((item) => item.value === kind)?.label || kind;

function title(record) {
  const d = record.details || {};
  const subject = { school_payment: [d.student, d.school], water_station: [d.household, record.community], home_visit: [d.household, record.community], business_update: [d.business] }[record.kind] || [];
  return [kindLabel(record.kind), subject.filter(Boolean).join(', ')].filter(Boolean).join(' — ');
}

async function describe(row, knex = db) {
  if (!row) return null;
  // A transaction uses one PG connection; do not run concurrent queries on it.
  const photos = await knex('entry_media').where({ entry_id: row.entry_id }).whereNull('removed_at').select('client_uuid', 'metadata', knex.raw('octet_length(jpeg_bytes) AS bytes'));
  const worker = await knex('staff_user').where({ staff_id: row.recorded_by }).first('name', 'last_phone_contact_at');
  const reviewer = row.reviewed_by ? await knex('staff_user').where({ staff_id: row.reviewed_by }).first('name') : null;
  const record = {
    id: row.client_uuid, workerId: Number(row.recorded_by), kind: row.entry_type, details: row.details,
    occurredOn: row.entry_date, community: row.location_description || null,
    location: row.latitude == null ? null : { lat: Number(row.latitude), lon: Number(row.longitude), accuracy: row.location_accuracy },
    status: row.review_status, version: row.version, reviewNote: row.review_note,
    reviewedAt: iso(row.reviewed_at), sentAt: iso(row.sent_at), updatedAt: iso(row.updated_at),
    photosExpected: row.photos_expected, expectedPhotoIds: row.expected_photo_ids,
    photos: photos.map((photo) => ({ ...photo.metadata, id: photo.client_uuid, src: `/office/evidence/${photo.client_uuid}`, bytes: photo.bytes || 0, uploaded: true })),
    conflicts: row.conflicts, openConflicts: row.conflicts.filter((item) => !item.resolvedAt),
    worker: worker ? { name: worker.name, lastPhoneContact: worker.last_phone_contact_at } : null,
    reviewer, statusLabel: statuses[row.review_status]?.[0] || row.review_status, statusTone: statuses[row.review_status]?.[1] || 'neutral',
    kindLabel: kindLabel(row.entry_type), history: [],
  };
  record.title = title(record);
  record.photosReceived = photos.length;
  return record;
}

function phoneCopy(record) {
  const { id, kind, details, occurredOn, community, location, status, version, reviewNote, photosExpected, sentAt, updatedAt, title } = record;
  return { id, kind, details, occurredOn, community, location, status, version, reviewNote, photosExpected, sentAt, updatedAt, title,
    photoIds: record.photos.map((photo) => photo.id), expectedPhotoIds: record.expectedPhotoIds, hasOpenConflict: record.openConflicts.length > 0 };
}

async function listRecords({ status, workerId } = {}) {
  const query = base().orderBy('updated_at', 'desc');
  if (status) query.where('review_status', status);
  if (workerId) query.where('recorded_by', workerId);
  return Promise.all((await query).map((row) => describe(row)));
}

// Lists need one worker name and one preview, not full photos/conflicts/history.
async function checkedRecordsPage(pageNumber, showEvidence) {
  const checked = () => base().whereIn('review_status', ['changes_requested', 'accepted']);
  const { total } = await checked().count('* as total').first();
  const paging = pagination(pageNumber, Number(total));
  const rows = await checked().leftJoin('staff_user as worker', 'worker.staff_id', 'field_entry.recorded_by')
    .select('field_entry.client_uuid', 'field_entry.entry_type', 'field_entry.details', 'field_entry.location_description',
      'field_entry.entry_date', 'field_entry.review_status', 'worker.name as worker_name')
    .modify((query) => {
      if (showEvidence) query.select(db.raw(`(SELECT client_uuid FROM entry_media
        WHERE entry_id = field_entry.entry_id AND removed_at IS NULL
        ORDER BY media_id LIMIT 1) AS photo_id`));
    })
    .orderByRaw("CASE WHEN review_status = 'changes_requested' THEN 0 ELSE 1 END")
    .orderBy('field_entry.updated_at', 'desc').orderBy('field_entry.entry_id', 'desc')
    .limit(paging.size).offset(paging.offset);
  const records = rows.map((row) => {
    const record = { id: row.client_uuid, kind: row.entry_type, kindLabel: kindLabel(row.entry_type),
      details: showEvidence ? row.details : {}, community: showEvidence ? row.location_description : null,
      occurredOn: row.entry_date, status: row.review_status, worker: { name: row.worker_name || 'Unknown' },
      photos: row.photo_id ? [{ thumbnailSrc: `/office/evidence/${row.photo_id}/thumbnail` }] : [] };
    record.title = showEvidence ? title(record) : record.kindLabel;
    return record;
  });
  return { records, pagination: paging };
}

async function waitingQueue() {
  return (await base().where('review_status', 'submitted').select('client_uuid')
    .orderBy('updated_at', 'desc').orderBy('entry_id', 'desc')).map((row) => ({ id: row.client_uuid }));
}

async function waitingCount() {
  const { total } = await base().where('review_status', 'submitted').count('* as total').first();
  return Number(total);
}

async function getRecord(id) {
  if (!validId(id)) return null;
  const row = await base().where({ client_uuid: id }).first();
  const record = await describe(row);
  if (record) record.history = await audit.historyFor('field_entry', row.entry_id);
  return record;
}

const recordsForWorker = async (workerId) => (await listRecords({ workerId })).map(phoneCopy);

/** Ids of this worker's reports the office deleted, so the phone can drop its copies. */
async function deletedIdsForWorker(workerId) {
  return (await db('field_entry').where({ recorded_by: workerId }).whereNotNull('client_uuid').whereNotNull('deleted_at')
    .select('client_uuid')).map((row) => row.client_uuid);
}

/**
 * Admins delete reports that were already checked (approved or sent back).
 * The row stays, marked deleted, so phones stop sending it; its photos are erased.
 */
async function deleteRecord(actorId, id) {
  if (!validId(id)) return false;
  return db.transaction(async (trx) => {
    const row = await base(trx).where({ client_uuid: id }).forUpdate().first();
    if (!row || !['accepted', 'changes_requested'].includes(row.review_status)) return false;
    await trx('field_entry').where({ entry_id: row.entry_id }).update({ deleted_at: trx.fn.now(), deleted_by: actorId, updated_at: trx.fn.now() });
    await trx('entry_media').where({ entry_id: row.entry_id }).update({ jpeg_bytes: null, removed_at: trx.raw('COALESCE(removed_at, now())') });
    const name = title({ kind: row.entry_type, details: row.details || {}, community: row.location_description });
    await audit.log(trx, actorId, 'field_entry', row.entry_id, 'deleted', `Deleted the report: ${name}`);
    return true;
  });
}

function fields(payload) {
  return {
    entry_type: payload.kind, details: JSON.stringify(payload.details || {}), entry_date: payload.occurredOn,
    location_description: payload.community || '', latitude: payload.location?.lat ?? null, longitude: payload.location?.lon ?? null,
    location_accuracy: payload.location?.accuracy ?? null, photos_expected: payload.photosExpected || 0,
    expected_photo_ids: JSON.stringify(payload.photoIds || []),
  };
}

async function receiveRecordFromPhone(workerId, payload) {
  if (!validId(payload.id) || !validId(payload.revision)) return { result: 'invalid', problems: ['Record id or revision is missing.'] };
  return db.transaction(async (trx) => {
    const changes = fields(payload);
    const [created] = await trx('field_entry').insert({ ...changes, client_uuid: payload.id, client_revision: payload.revision,
      recorded_by: workerId, review_status: 'submitted' }).onConflict('client_uuid').ignore().returning('*');
    if (created) {
      await audit.log(trx, workerId, 'field_entry', created.entry_id, 'submitted', 'Sent from phone');
      return { result: 'created', record: phoneCopy(await describe(created, trx)) };
    }
    const row = await trx('field_entry').where({ client_uuid: payload.id }).forUpdate().first();
    if (Number(row.recorded_by) !== Number(workerId)) return { result: 'forbidden' };
    // The office deleted it: the phone drops its copy instead of sending it again.
    if (row.deleted_at) return { result: 'deleted' };
    const existing = await describe(row, trx);
    const previousConflict = row.conflicts.find((item) => item.revision === payload.revision && !item.resolvedAt);
    if (previousConflict) return { result: 'conflict', record: phoneCopy(existing) };
    if (row.client_revision === payload.revision) return { result: 'duplicate', record: phoneCopy(existing) };
    if (Number(payload.baseVersion) !== row.version || row.review_status === 'accepted') {
      const conflicts = [...row.conflicts, {
        id: row.conflicts.length + 1, revision: payload.revision, baseVersion: payload.baseVersion, serverVersion: row.version,
        officeCopy: { details: row.details, occurredOn: existing.occurredOn, community: existing.community, location: existing.location },
        phoneCopy: { details: payload.details, occurredOn: payload.occurredOn, community: payload.community, location: payload.location,
          photoIds: payload.photoIds, photosExpected: payload.photosExpected }, createdAt: new Date().toISOString(),
      }];
      const [updated] = await trx('field_entry').where({ entry_id: row.entry_id }).update({ conflicts: JSON.stringify(conflicts) }).returning('*');
      await audit.log(trx, workerId, 'field_entry', row.entry_id, 'conflict', 'Phone sent changes to an older or accepted record. Both copies kept.');
      return { result: 'conflict', record: phoneCopy(await describe(updated, trx)) };
    }
    const [updated] = await trx('field_entry').where({ entry_id: row.entry_id }).update({ ...changes, version: row.version + 1,
      client_revision: payload.revision, review_status: 'submitted', review_note: null, reviewed_by: null, reviewed_at: null,
      sent_at: trx.fn.now(), updated_at: trx.fn.now() }).returning('*');
    await trx('entry_media').where({ entry_id: row.entry_id }).whereNull('removed_at')
      .whereNotIn('client_uuid', payload.photoIds || []).update({ removed_at: trx.fn.now() });
    await audit.log(trx, workerId, 'field_entry', row.entry_id, 'updated', 'Changed on the phone and sent again');
    return { result: 'updated', record: phoneCopy(await describe(updated, trx)) };
  });
}

async function receivePhotoFromPhone(workerId, recordId, photo) {
  if (!validId(recordId)) return { result: 'not-found' };
  return db.transaction(async (trx) => {
    const row = await base(trx).where({ client_uuid: recordId }).forUpdate().first();
    if (!row) return { result: 'not-found' };
    if (Number(row.recorded_by) !== Number(workerId)) return { result: 'forbidden' };
    const previous = await trx('entry_media').where({ client_uuid: photo.id }).first();
    if (previous) return { result: Number(previous.entry_id) === Number(row.entry_id) && !previous.removed_at ? 'duplicate' : 'forbidden' };
    if (!row.expected_photo_ids.includes(photo.id)) return { result: 'invalid' };
    const { bytes, id, ...metadata } = photo;
    const [inserted] = await trx('entry_media').insert({ entry_id: row.entry_id, client_uuid: id, file_path: `database:${id}`,
      mime_type: 'image/jpeg', jpeg_bytes: bytes, metadata: JSON.stringify(metadata) }).onConflict('client_uuid').ignore().returning('media_id');
    return { result: inserted ? 'created' : 'forbidden' };
  });
}

async function getEvidence(id) {
  if (!validId(id)) return null;
  return db('entry_media').where({ client_uuid: id }).whereNull('removed_at').first('jpeg_bytes', 'mime_type');
}

async function getEvidenceThumbnail(id) {
  if (!validId(id)) return null;
  // Always check removal in the database, even on a cache hit.
  const row = await db('entry_media').where({ client_uuid: id }).whereNull('removed_at').first('media_id');
  if (!row) return null;
  return thumbnail(`${id}:${row.media_id}`, async () => (await getEvidence(id))?.jpeg_bytes);
}

async function edit(actorId, id, action, summary, change) {
  if (!validId(id)) return null;
  const updated = await db.transaction(async (trx) => {
    const row = await base(trx).where({ client_uuid: id }).forUpdate().first();
    if (!row) return null;
    const changes = await change(row, trx);
    if (!changes) return null;
    await trx('field_entry').where({ entry_id: row.entry_id }).update({ ...changes, updated_at: trx.fn.now() });
    await audit.log(trx, actorId, 'field_entry', row.entry_id, action, summary);
    return true;
  });
  return updated ? getRecord(id) : null;
}

const acceptRecord = (actorId, id) => edit(actorId, id, 'accepted', 'Accepted the record', async (row, trx) => {
  const count = await trx('entry_media').where({ entry_id: row.entry_id }).whereNull('removed_at').count('* as total').first();
  if (row.conflicts.some((item) => !item.resolvedAt) || Number(count.total) < row.photos_expected) return null;
  return { review_status: 'accepted', version: row.version + 1, review_note: null, reviewed_by: actorId, reviewed_at: trx.fn.now() };
});
const requestChange = (actorId, id, note) => edit(actorId, id, 'change-requested', 'Requested a change', (row, trx) =>
  ({ review_status: 'changes_requested', version: row.version + 1, review_note: note, reviewed_by: actorId, reviewed_at: trx.fn.now() }));
const correctRecord = (actorId, id, details) => edit(actorId, id, 'corrected', 'Office corrected the details', (row) =>
  ({ details: JSON.stringify({ ...row.details, ...details }), version: row.version + 1 }));
const resolveConflict = (actorId, id, conflictId, choice) => edit(actorId, id, 'conflict-resolved', 'Resolved record conflict', async (row, trx) => {
  const conflict = row.conflicts.find((item) => item.id === Number(conflictId));
  if (!conflict || conflict.resolvedAt) return null;
  Object.assign(conflict, { resolution: choice, resolvedBy: actorId, resolvedAt: new Date().toISOString() });
  const changes = { conflicts: JSON.stringify(row.conflicts), version: row.version + 1 };
  if (choice === 'used_phone') {
    Object.assign(changes, fields({ kind: row.entry_type, ...conflict.phoneCopy }), { review_status: 'submitted', review_note: null,
      reviewed_by: null, reviewed_at: null, client_revision: conflict.revision });
    await trx('entry_media').where({ entry_id: row.entry_id }).whereNull('removed_at')
      .whereNotIn('client_uuid', conflict.phoneCopy.photoIds || []).update({ removed_at: trx.fn.now() });
  }
  return changes;
});

async function summary() {
  const records = await base().select('review_status', 'conflicts');
  return { toCheck: records.filter((row) => row.review_status === 'submitted').length,
    needingChanges: records.filter((row) => row.review_status === 'changes_requested').length,
    openConflicts: records.reduce((count, row) => count + row.conflicts.filter((item) => !item.resolvedAt).length, 0) };
}

module.exports = { listRecords, checkedRecordsPage, waitingQueue, waitingCount, getRecord, recordsForWorker, deletedIdsForWorker, deleteRecord,
  receiveRecordFromPhone, receivePhotoFromPhone, getEvidence, getEvidenceThumbnail,
  acceptRecord, requestChange, correctRecord, resolveConflict, summary, kindLabel, title };
