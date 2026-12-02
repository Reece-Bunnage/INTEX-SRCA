/**
 * The office's history lines ("Assigned to Grace T."), kept in audit_event.
 *
 * Only staff actions are logged: audit_event.staff_id is required. A summary
 * must never hold a deleted contact's personal details, because history
 * outlives the records it describes.
 */

const db = require('../db/knex');

/** Adds a history line, inside the caller's transaction when given one. */
async function log(knex, staffId, recordType, recordId, action, summary) {
  if (!staffId) return;
  await (knex || db)('audit_event').insert({
    staff_id: staffId, record_type: recordType, record_id: recordId,
    action: action.slice(0, 50), summary: summary.slice(0, 500),
  });
}

const toEntry = (row) => ({
  id: `audit-${row.audit_event_id}`,
  userId: row.staff_id,
  authorName: row.author_name || 'Unknown',
  entityType: row.record_type,
  entityId: String(row.record_id),
  action: row.action,
  summary: row.summary || row.action,
  createdAt: row.created_at,
});

const baseQuery = () => db('audit_event as a')
  .leftJoin('staff_user as s', 's.staff_id', 'a.staff_id')
  .select('a.audit_event_id', 'a.staff_id', 'a.record_type', 'a.record_id', 'a.action', 'a.summary', 'a.created_at', 's.name as author_name');

/** History for one record, or several of the same type, newest first. */
async function historyFor(recordType, recordIds) {
  const ids = [].concat(recordIds).map(Number).filter(Number.isSafeInteger);
  if (!ids.length) return [];
  const rows = await baseQuery().where('a.record_type', recordType).whereIn('a.record_id', ids)
    .orderBy([{ column: 'a.created_at', order: 'desc' }, { column: 'a.audit_event_id', order: 'desc' }]);
  return rows.map(toEntry);
}

async function recent(limit = 8) {
  const rows = await baseQuery().orderBy([{ column: 'a.created_at', order: 'desc' }, { column: 'a.audit_event_id', order: 'desc' }]).limit(limit);
  return rows.map(toEntry);
}

module.exports = { log, historyFor, recent };
