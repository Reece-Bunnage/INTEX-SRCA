// Fictional examples are seeded only in the isolated test database.
const { randomUUID } = require('node:crypto');
const { workRecords } = require('../../data/mock/work-records');
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
async function seedWorkRecords(db) {
  for (const record of workRecords) {
    const photos = record.photos.map((photo) => ({ ...photo, id: randomUUID() }));
    const [row] = await db('field_entry').insert({
      client_uuid: record.id, client_revision: randomUUID(), recorded_by: record.workerId,
      reviewed_by: record.reviewedBy || null, entry_type: record.kind, entry_date: record.occurredOn,
      details: JSON.stringify(record.details), location_description: record.community || '',
      latitude: record.location?.lat, longitude: record.location?.lon, location_accuracy: record.location?.accuracy,
      review_status: record.status, version: record.version, review_note: record.reviewNote,
      photos_expected: photos.length, expected_photo_ids: JSON.stringify(photos.map((photo) => photo.id)),
      sent_at: record.sentAt, updated_at: record.updatedAt, reviewed_at: record.reviewedAt,
    }).returning('entry_id');
    for (const photo of photos) await db('entry_media').insert({ entry_id: row.entry_id, client_uuid: photo.id,
      file_path: `database:${photo.id}`, mime_type: 'image/jpeg', jpeg_bytes: JPEG,
      metadata: JSON.stringify({ kind: photo.kind, showsPerson: false }) });
  }
}
module.exports = { seedWorkRecords };
