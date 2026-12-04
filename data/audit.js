/**
 * The office's history lines ("Assigned to Grace T."), kept in audit_event.
 *
 * Only staff actions are logged: audit_event.staff_id is required. A summary
 * must never hold a deleted contact's personal details, because history
 * outlives the records it describes.
 */

const db = require('../db/knex');
const { pagination } = require('../lib/pagination');

/** Adds a history line, inside the caller's transaction when given one. */
async function log(knex, staffId, recordType, recordId, action, summary, details = {}) {
  if (!staffId) return;
  await (knex || db)('audit_event').insert({
    staff_id: staffId, record_type: recordType, record_id: recordId,
    action: action.slice(0, 50), summary: summary.slice(0, 500), details: JSON.stringify(details),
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
  details: row.details || {},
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

/** Admin listing: filter and paginate in PostgreSQL, not in the browser. */
async function eventsPage(filters, pageNumber) {
  const filtered = () => db('audit_event as a').modify((query) => {
    if (filters.staff) query.where('a.staff_id', Number(filters.staff));
    if (filters.action) query.where('a.action', filters.action);
    if (filters.type) query.where('a.record_type', filters.type);
    if (filters.from) query.where('a.created_at', '>=', `${filters.from}T00:00:00Z`);
    if (filters.to) query.whereRaw("a.created_at < CAST(? AS date) + interval '1 day'", [filters.to]);
  });
  const { total } = await filtered().count('* as total').first();
  const paging = pagination(pageNumber, Number(total));
  const rows = await filtered().leftJoin('staff_user as s', 's.staff_id', 'a.staff_id')
    .select('a.*', 's.name as author_name').orderBy('a.created_at', 'desc').orderBy('a.audit_event_id', 'desc')
    .limit(paging.size).offset(paging.offset);
  const fieldIds = rows.filter((row) => row.record_type === 'field_entry').map((row) => row.record_id);
  const fields = fieldIds.length ? await db('field_entry').whereIn('entry_id', fieldIds).whereNull('deleted_at').select('entry_id', 'client_uuid') : [];
  const fieldLinks = new Map(fields.map((row) => [String(row.entry_id), row.client_uuid]));
  const events = rows.map((row) => {
    const event = toEntry(row);
    const paths = { inquiry: '/office/messages/', contact: '/office/contacts/', staff: '/office/staff',
      story: '/office/stories/', consent: '/office/consent', donor_update: '/office/updates/', university_review: '/office/university/reviews/' };
    const prefix = paths[event.entityType];
    event.href = prefix ? prefix + (['staff', 'consent'].includes(event.entityType) ? '' : event.entityId) : null;
    if (event.entityType === 'field_entry' && fieldLinks.get(event.entityId)) event.href = `/office/checks/${fieldLinks.get(event.entityId)}`;
    if (event.entityType === 'site_photo' && /^[a-z0-9-]+$/.test(event.details.photoKey || '')) event.href = `/office/consent/photos/${event.details.photoKey}`;
    if (event.entityType === 'site_page' && typeof event.details.pageKey === 'string') {
      const key = event.details.pageKey;
      if (/^(home|about|accountability|education|basic-needs|job-creation)$/.test(key)) event.href = `/office/website/${key}`;
      else if (/^(business|results):[a-z0-9-]+$/.test(key)) {
        const [kind, id] = key.split(':');
        event.href = `/office/website/${kind === 'business' ? 'businesses' : 'results'}/${id}`;
      }
    }
    return event;
  });
  return { events, pagination: paging };
}

async function filterOptions() {
  const [people, actions, types] = await Promise.all([
    db('staff_user').select('staff_id as id', 'name').orderBy('name'),
    db('audit_event').distinct('action').orderBy('action'),
    db('audit_event').distinct('record_type').orderBy('record_type'),
  ]);
  return { people, actions: actions.map((row) => row.action), types: types.map((row) => row.record_type) };
}

module.exports = { log, historyFor, recent, eventsPage, filterOptions };
