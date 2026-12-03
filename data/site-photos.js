const db = require('../db/knex');
const audit = require('./audit');
const { photos } = require('./photos');

const base = (knex = db) => knex('site_photo as p')
  .leftJoin('staff_user as e', 'e.staff_id', 'p.updated_by')
  .leftJoin('staff_user as w', 'w.staff_id', 'p.withdrawn_by')
  .select('p.*', 'e.name as editor_name', 'w.name as withdrawn_name');
const toPhoto = row => ({ key: row.photo_key, version: row.version, alt: row.alt_text, caption: row.caption, notes: row.notes,
  src: `/office/consent/photos/${row.photo_key}/image/640`, large: `/office/consent/photos/${row.photo_key}/image/1280`,
  children: row.includes_children, consent: { status: row.approved ? 'approved' : 'pending', confirmedBy: row.confirmed_by,
    confirmedOn: String(row.confirmed_on).slice(0, 10), guardianConsent: row.guardian_consent, guardianName: row.guardian_name },
  editedBy: row.editor_name, editedAt: row.updated_at,
  withdrawal: row.withdrawn_at ? { reason: row.withdrawal_reason, withdrawnAt: row.withdrawn_at, withdrawnBy: row.withdrawn_name || 'Former staff member' } : null });
async function list() { return (await base().orderBy('p.photo_key')).filter(row => photos[row.photo_key]).map(toPhoto); }
async function get(key) { if (!Object.hasOwn(photos, key)) return null; const row = await base().where('p.photo_key', key).first(); return row ? toPhoto(row) : null; }
async function permissions() { return new Map((await db('site_photo').select('*')).map(row => [row.photo_key, row])); }
function allowed(row) {
  return Boolean(row && row.approved && !row.withdrawn_at && row.confirmed_by?.trim()
    && String(row.confirmed_on).slice(0, 10) <= new Date().toISOString().slice(0, 10)
    && (!row.includes_children || row.guardian_consent));
}
async function change(actorId, key, version, action, fields = {}) {
  return db.transaction(async trx => {
    const previous = await trx('site_photo').where({ photo_key: key }).forUpdate().first();
    if (!previous) return 'missing';
    if (previous.version !== version) return 'conflict';
    let values;
    if (action === 'edited') {
      values = { caption: fields.caption, alt_text: fields.alt, notes: fields.notes,
        confirmed_by: fields.confirmedBy, confirmed_on: fields.confirmedOn, includes_children: fields.children,
        guardian_consent: fields.children && fields.guardianConsent, guardian_name: fields.children ? fields.guardianName : '' };
    } else if (action === 'withdrawn') {
      values = { withdrawn_at: trx.fn.now(), withdrawn_by: actorId, withdrawal_reason: fields.reason || null };
    } else {
      if (!allowed({ ...previous, withdrawn_at: null })) return 'permission';
      values = { withdrawn_at: null, withdrawn_by: null, withdrawal_reason: null };
    }
    await trx('site_photo').where({ photo_key: key }).update({ ...values, version: version + 1, updated_by: actorId, updated_at: trx.fn.now() });
    await audit.log(trx, actorId, 'site_photo', previous.site_photo_id, action,
      `${action === 'edited' ? 'Updated details for' : action === 'withdrawn' ? 'Removed' : 'Restored'} website photo.`, { photoKey: key, version: version + 1 });
    return 'saved';
  });
}
module.exports = { list, get, permissions, allowed, change };
