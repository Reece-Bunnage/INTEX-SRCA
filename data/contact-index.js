// Summary queries for the contact list. Bodies, notes and history are only
// loaded on the contact's detail page; filtering and pagination happen in SQL.
const db = require('../db/knex');
const { journey } = require('../lib/crm');
const { pagination } = require('../lib/pagination');
const { SUPPORT_LABELS } = require('./inquiries');

const supportSlugs = Object.fromEntries(Object.entries(SUPPORT_LABELS).map(([slug, label]) => [label, slug]));
const states = `WITH inquiry_state AS (
  SELECT inquiry_id, contact_id, assigned_staff_id, follow_up_on, inquiry_type,
    created_at, updated_at, source_page,
    COALESCE(journey_stage, CASE status WHEN 'Contacted' THEN 'responded'
      WHEN 'In conversation' THEN 'discussion' WHEN 'Partner/Donor' THEN 'agreed'
      WHEN 'Closed' THEN 'closed' ELSE 'received' END) AS stage
  FROM inquiry
), contact_stats AS (
  SELECT c.contact_id, c.name, c.email, c.phone, o.organization_name AS organization,
    count(i.inquiry_id)::int AS inquiry_count,
    count(i.inquiry_id) FILTER (WHERE i.stage NOT IN ('completed', 'closed'))::int AS active_count,
    count(i.inquiry_id) FILTER (WHERE i.stage = 'completed')::int AS completed_count,
    count(i.inquiry_id) FILTER (WHERE i.stage NOT IN ('completed', 'closed')
      AND i.follow_up_on <= CAST(:today AS date))::int AS due_count,
    COALESCE(bool_or(i.assigned_staff_id = :userId AND i.stage NOT IN ('completed', 'closed')), false) AS mine,
    max(GREATEST(i.created_at, i.updated_at)) AS last_inquiry_activity
  FROM contact c LEFT JOIN organization o ON o.organization_id = c.organization_id
  LEFT JOIN inquiry_state i ON i.contact_id = c.contact_id
  GROUP BY c.contact_id, o.organization_name
)`;

async function contactsPage(filters, userId, pageNumber) {
  const bindings = { today: new Date().toISOString().slice(0, 10), userId,
    q: filters.q.toLowerCase(), type: filters.type, stage: filters.stage };
  const queue = { all: 'true', mine: 's.mine', due: 's.due_count > 0',
    active: 's.active_count > 0', completed: 's.completed_count > 0' }[filters.queue] || 'true';
  const filtered = `SELECT s.* FROM contact_stats s WHERE ${queue}
    AND (:q = '' OR strpos(lower(concat_ws(' ', s.name, s.email, s.phone, s.organization)), :q) > 0)
    AND ((:type = '' AND :stage = '') OR EXISTS (
      SELECT 1 FROM inquiry_state i WHERE i.contact_id = s.contact_id
        AND (:type = '' OR i.inquiry_type = :type) AND (:stage = '' OR i.stage = :stage)))`;
  const { rows: [counts] } = await db.raw(`${states}, filtered AS (${filtered})
    SELECT count(*)::int AS contacts, COALESCE(sum(inquiry_count), 0)::int AS inquiries,
      count(*) FILTER (WHERE due_count > 0)::int AS due,
      count(*) FILTER (WHERE completed_count > 0)::int AS completed,
      count(*) FILTER (WHERE active_count > 0)::int AS active,
      count(*) FILTER (WHERE mine)::int AS mine,
      (SELECT count(*)::int FROM filtered) AS total FROM contact_stats`, bindings);
  const paging = pagination(pageNumber, counts.total);
  const { rows } = await db.raw(`${states}, filtered AS (${filtered}), selected AS (
    SELECT * FROM filtered ORDER BY lower(name), contact_id LIMIT :limit OFFSET :offset
  ) SELECT s.*, row_to_json(latest) AS latest,
    row_to_json(next_inquiry) AS next,
    COALESCE((SELECT jsonb_agg(owner ORDER BY owner.name, owner.id) FROM (
      SELECT DISTINCT person.staff_id AS id, person.name FROM inquiry i
      JOIN staff_user person ON person.staff_id = i.assigned_staff_id
      WHERE i.contact_id = s.contact_id) owner), '[]'::jsonb) AS owners,
    GREATEST(s.last_inquiry_activity,
      (SELECT max(n.created_at) FROM inquiry_note n JOIN inquiry i ON i.inquiry_id = n.inquiry_id
        WHERE i.contact_id = s.contact_id),
      (SELECT max(a.created_at) FROM audit_event a JOIN inquiry i ON i.inquiry_id = a.record_id
        WHERE a.record_type = 'inquiry' AND i.contact_id = s.contact_id)) AS last_activity
  FROM selected s
  LEFT JOIN LATERAL (
    SELECT i.stage, i.inquiry_type, i.source_page,
      (SELECT t.support_name FROM inquiry_support support
        JOIN support_type t ON t.support_type_id = support.support_type_id
        WHERE support.inquiry_id = i.inquiry_id ORDER BY support.support_type_id LIMIT 1) AS support_name
    FROM inquiry_state i WHERE i.contact_id = s.contact_id
    ORDER BY i.created_at DESC, i.inquiry_id DESC LIMIT 1
  ) latest ON true
  LEFT JOIN LATERAL (
    SELECT i.inquiry_id AS id, to_char(i.follow_up_on, 'YYYY-MM-DD') AS "followUpOn"
    FROM inquiry_state i WHERE i.contact_id = s.contact_id AND i.stage NOT IN ('completed', 'closed')
      AND i.follow_up_on IS NOT NULL
    ORDER BY i.follow_up_on, i.created_at DESC, i.inquiry_id DESC LIMIT 1
  ) next_inquiry ON true
  ORDER BY lower(s.name), s.contact_id`, { ...bindings, limit: paging.size, offset: paging.offset });
  return {
    rows: rows.map((row) => ({ id: row.contact_id, name: row.name, email: row.email, phone: row.phone,
      organization: row.organization, inquiryCount: row.inquiry_count, activeCount: row.active_count,
      dueCount: row.due_count, completedCount: row.completed_count, owners: row.owners,
      next: row.next, lastActivity: row.last_activity,
      latest: row.latest ? { journey: journey({ journeyStage: row.latest.stage,
        inquiryType: row.latest.inquiry_type, sourcePage: row.latest.source_page,
        supportType: supportSlugs[row.latest.support_name] || 'not-sure' }) } : null })),
    pagination: paging,
    summary: { contacts: counts.contacts, inquiries: counts.inquiries, due: counts.due, completed: counts.completed },
    queueCounts: { all: counts.contacts, mine: counts.mine, due: counts.due, active: counts.active, completed: counts.completed },
  };
}

module.exports = { contactsPage };
