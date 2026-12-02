-- =============================================================================
-- Read-only inspection of the live SRCA database, BEFORE any migration.
-- =============================================================================
-- Runs inside a READ ONLY transaction: PostgreSQL rejects any write. Output
-- contains counts and allowed-value checks only. It never selects names,
-- emails, messages or other personal details.
--
--   psql "host=$DB_HOST port=$DB_PORT dbname=$DB_NAME user=$DB_USER sslmode=verify-full sslrootcert=$DB_SSL_CA_FILE" \
--        -X -v ON_ERROR_STOP=1 -f docs/database/inspect-live-schema.sql > inspect-output.txt
--
-- (psql reads the password from PGPASSWORD or ~/.pgpass; never put it on the
-- command line or in this file.) Compare the output with the expectations in
-- docs/database/README.md, "Before migrating".
-- =============================================================================

BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '30s';

\echo '== 1. Server, session and privileges'
SELECT version();
SELECT current_setting('server_version_num') AS server_version_num,
       current_setting('TimeZone')           AS session_timezone,
       current_database()                    AS database,
       current_user                          AS connected_as;
-- Database- or role-level TimeZone overrides (affect how old timestamps were written).
SELECT coalesce(r.rolname, '(all roles)') AS role, coalesce(d.datname, '(all dbs)') AS db, s.setconfig
  FROM pg_db_role_setting s
  LEFT JOIN pg_roles r ON r.oid = s.setrole
  LEFT JOIN pg_database d ON d.oid = s.setdatabase;
-- Migrations need table ownership (ALTER TABLE) and CREATE on schema public.
SELECT tablename, tableowner, tableowner = current_user AS i_own_it
  FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
SELECT has_schema_privilege('public', 'CREATE') AS can_create_in_public;
SELECT extname, extversion FROM pg_extension ORDER BY extname;

\echo '== 2. Does the live schema match the snapshot? (tables, columns, constraints, indexes)'
SELECT table_name, count(*) AS columns
  FROM information_schema.columns WHERE table_schema = 'public'
 GROUP BY table_name ORDER BY table_name;
SELECT table_name, column_name, data_type, character_maximum_length AS len, is_nullable, column_default
  FROM information_schema.columns WHERE table_schema = 'public'
 ORDER BY table_name, ordinal_position;
SELECT conrelid::regclass AS table_name, conname, contype, pg_get_constraintdef(oid) AS definition
  FROM pg_constraint WHERE connamespace = 'public'::regnamespace
 ORDER BY 1, 2;
SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1, 2;
SELECT table_name AS views FROM information_schema.views WHERE table_schema = 'public';
SELECT event_object_table, trigger_name FROM information_schema.triggers WHERE trigger_schema = 'public';
-- Has anyone already started migration tracking?
SELECT to_regclass('public.knex_migrations') AS knex_migrations_table;

\echo '== 3. Row counts (the field and consent tables are expected to be empty)'
SELECT 'audit_event' AS t, count(*) FROM public.audit_event UNION ALL
SELECT 'business_profile', count(*) FROM public.business_profile UNION ALL
SELECT 'consent_record', count(*) FROM public.consent_record UNION ALL
SELECT 'contact', count(*) FROM public.contact UNION ALL
SELECT 'entry_media', count(*) FROM public.entry_media UNION ALL
SELECT 'entry_metric', count(*) FROM public.entry_metric UNION ALL
SELECT 'field_entry', count(*) FROM public.field_entry UNION ALL
SELECT 'inquiry', count(*) FROM public.inquiry UNION ALL
SELECT 'inquiry_note', count(*) FROM public.inquiry_note UNION ALL
SELECT 'inquiry_pillar', count(*) FROM public.inquiry_pillar UNION ALL
SELECT 'inquiry_support', count(*) FROM public.inquiry_support UNION ALL
SELECT 'metric_type', count(*) FROM public.metric_type UNION ALL
SELECT 'organization', count(*) FROM public.organization UNION ALL
SELECT 'pillar', count(*) FROM public.pillar UNION ALL
SELECT 'staff_role', count(*) FROM public.staff_role UNION ALL
SELECT 'staff_user', count(*) FROM public.staff_user UNION ALL
SELECT 'support_type', count(*) FROM public.support_type UNION ALL
SELECT 'work_item', count(*) FROM public.work_item
ORDER BY 1;

\echo '== 4. Lookup tables (labels only, no personal data)'
SELECT pillar_id, name FROM public.pillar ORDER BY pillar_id;
SELECT support_type_id, support_name FROM public.support_type ORDER BY support_type_id;
SELECT role_id, role_name FROM public.staff_role ORDER BY role_id;
SELECT metric_type_id, metric_name, unit FROM public.metric_type ORDER BY metric_type_id;

\echo '== 5. Values the new CHECK constraints will require (expect zero rows each)'
SELECT 'inquiry.status' AS col, status AS value, count(*) FROM public.inquiry
 WHERE status NOT IN ('New', 'Contacted', 'In conversation', 'Partner/Donor', 'Closed') GROUP BY status
UNION ALL
SELECT 'inquiry.inquiry_type', inquiry_type, count(*) FROM public.inquiry
 WHERE inquiry_type NOT IN ('donor', 'funder', 'university', 'business', 'volunteer', 'other') GROUP BY inquiry_type
UNION ALL
SELECT 'inquiry.giving_range', giving_range, count(*) FROM public.inquiry
 WHERE giving_range NOT IN ('discuss', 'under-100', '100-499', '500-1999', '2000-9999', '10000-plus') GROUP BY giving_range
UNION ALL
SELECT 'field_entry.entry_type', entry_type, count(*) FROM public.field_entry
 WHERE entry_type NOT IN ('school_payment', 'water_station', 'home_visit', 'business_update', 'program_report') GROUP BY entry_type
UNION ALL
SELECT 'field_entry.review_status', review_status, count(*) FROM public.field_entry
 WHERE review_status NOT IN ('submitted', 'accepted', 'changes_requested') GROUP BY review_status
UNION ALL
SELECT 'work_item.item_type', item_type, count(*) FROM public.work_item
 WHERE item_type NOT IN ('project', 'business') GROUP BY item_type
UNION ALL
SELECT 'entry_media.mime_type', mime_type, count(*) FROM public.entry_media
 WHERE mime_type <> 'image/jpeg' GROUP BY mime_type;

\echo '== 6. Duplicates and gaps the migration would stop on (counts only)'
SELECT 'contact emails differing only by case' AS issue, count(*) FROM (
  SELECT lower(email) FROM public.contact GROUP BY lower(email) HAVING count(*) > 1) d
UNION ALL
SELECT 'staff emails differing only by case', count(*) FROM (
  SELECT lower(email) FROM public.staff_user GROUP BY lower(email) HAVING count(*) > 1) d
UNION ALL
SELECT 'contacts with blank country (will become NULL)', count(*) FROM public.contact WHERE btrim(country_region) = ''
UNION ALL
SELECT 'consent rows without a photo', count(*) FROM public.consent_record WHERE media_id IS NULL
UNION ALL
SELECT 'consent rows whose photo is on another entry', count(*)
  FROM public.consent_record c JOIN public.entry_media m ON m.media_id = c.media_id WHERE m.entry_id <> c.entry_id
UNION ALL
SELECT 'organizations sharing a name across types', count(*) FROM (
  SELECT lower(organization_name) FROM public.organization GROUP BY 1 HAVING count(DISTINCT organization_type) > 1) d
UNION ALL
SELECT 'inquiries without a support row', count(*) FROM public.inquiry i
 WHERE NOT EXISTS (SELECT 1 FROM public.inquiry_support s WHERE s.inquiry_id = i.inquiry_id)
UNION ALL
SELECT 'inquiries without a pillar row', count(*) FROM public.inquiry i
 WHERE NOT EXISTS (SELECT 1 FROM public.inquiry_pillar p WHERE p.inquiry_id = i.inquiry_id);

\echo '== 7. Timestamp sanity (were stored values written as UTC?)'
SELECT min(created_at) AS first_inquiry, max(created_at) AS latest_inquiry, now() AS server_now FROM public.inquiry;

ROLLBACK;
