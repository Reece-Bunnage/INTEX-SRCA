-- =============================================================================
-- SRCA: proposed schema changes (SQL equivalent of docs/database/knex-migrations)
-- =============================================================================
--
-- REVIEW ONLY. Do not run this against the AWS database without explicit
-- authorization, a fresh cluster snapshot, and the read-only inspection in
-- docs/database/inspect-live-schema.sql. Each section matches one Knex
-- migration file and starts with checks that stop the migration, instead of
-- guessing, when existing data doesn't match what the application writes.
--
-- Baseline: the attached srca_schema.sql snapshot (PostgreSQL 17.9) with
-- sql/migrations/001 and 002 applied. PostgreSQL 13+ is required for
-- gen_random_uuid() without an extension.
--
-- Tested only on a throwaway local PostgreSQL 17 cluster loaded from that
-- snapshot plus fixture rows. See docs/database/README.md, "Validation".
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 01 timestamps_to_timestamptz
-- Existing timestamp columns have no time zone. node-postgres reads them as the
-- Node process's LOCAL time, so the same row shows different times on a laptop
-- in Utah and on a UTC server. Convert them, assuming the stored values are UTC
-- (the RDS/Aurora default). The check below refuses to run otherwise.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF current_setting('TimeZone') NOT IN ('UTC', 'Etc/UTC', 'GMT', 'Etc/GMT', 'Etc/Universal', 'Universal', 'Zulu') THEN
    RAISE EXCEPTION 'Session TimeZone is %, not UTC. Confirm how existing timestamps were written before converting them.', current_setting('TimeZone');
  END IF;
END $$;

ALTER TABLE public.audit_event    ALTER COLUMN created_at   TYPE timestamptz USING created_at   AT TIME ZONE 'UTC';
ALTER TABLE public.consent_record ALTER COLUMN withdrawn_at TYPE timestamptz USING withdrawn_at AT TIME ZONE 'UTC';
ALTER TABLE public.entry_media    ALTER COLUMN uploaded_at  TYPE timestamptz USING uploaded_at  AT TIME ZONE 'UTC';
ALTER TABLE public.field_entry    ALTER COLUMN created_at   TYPE timestamptz USING created_at   AT TIME ZONE 'UTC',
                                  ALTER COLUMN reviewed_at  TYPE timestamptz USING reviewed_at  AT TIME ZONE 'UTC';
ALTER TABLE public.inquiry        ALTER COLUMN created_at   TYPE timestamptz USING created_at   AT TIME ZONE 'UTC';
ALTER TABLE public.inquiry_note   ALTER COLUMN created_at   TYPE timestamptz USING created_at   AT TIME ZONE 'UTC';

-- -----------------------------------------------------------------------------
-- 02 reference_data
-- -----------------------------------------------------------------------------
DO $$
DECLARE unknown text;
BEGIN
  SELECT string_agg(name, ', ') INTO unknown FROM public.pillar
   WHERE name NOT IN ('Education', 'Basic human needs', 'Job creation', 'Not sure yet');
  IF unknown IS NOT NULL THEN
    RAISE EXCEPTION 'pillar rows the app does not know: %. Add their slugs to this migration.', unknown;
  END IF;
  IF (SELECT count(*) FROM public.pillar) <> 4 THEN
    RAISE EXCEPTION 'Expected the four pillar rows data/inquiries.js looks up. Run sql/migrations/001 first.';
  END IF;
  SELECT string_agg(role_name, ', ') INTO unknown FROM public.staff_role
   WHERE role_name NOT IN ('field_worker', 'viewer', 'editor', 'admin');
  IF unknown IS NOT NULL THEN
    RAISE EXCEPTION 'staff_role rows that lib/permissions.js does not know: %. Map them first.', unknown;
  END IF;
END $$;

-- Pillars: the app works with slugs (/our-work/:pillar, form values).
ALTER TABLE public.pillar ADD COLUMN slug varchar(40);
UPDATE public.pillar SET slug = CASE name
  WHEN 'Education' THEN 'education'
  WHEN 'Basic human needs' THEN 'basic-needs'
  WHEN 'Job creation' THEN 'job-creation'
  WHEN 'Not sure yet' THEN 'not-sure'
END;
ALTER TABLE public.pillar
  ALTER COLUMN slug SET NOT NULL,
  ADD CONSTRAINT pillar_slug_key UNIQUE (slug),
  ADD CONSTRAINT pillar_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- Roles: the codes lib/permissions.js checks.
INSERT INTO public.staff_role (role_name)
VALUES ('field_worker'), ('viewer'), ('editor'), ('admin')
ON CONFLICT (role_name) DO NOTHING;
ALTER TABLE public.staff_role
  ADD CONSTRAINT staff_role_name_check CHECK (role_name IN ('field_worker', 'viewer', 'editor', 'admin'));

-- Record kinds: field_entry.entry_type and staff work assignments both use them.
CREATE TABLE public.entry_type (
  code  varchar(30) PRIMARY KEY CONSTRAINT entry_type_code_format CHECK (code ~ '^[a-z]+(_[a-z]+)*$'),
  label varchar(80) NOT NULL CONSTRAINT entry_type_label_key UNIQUE
);
INSERT INTO public.entry_type (code, label) VALUES
  ('school_payment',  'School payment'),
  ('water_station',   'Water station work'),
  ('home_visit',      'Home visit'),
  ('business_update', 'Business update'),
  ('program_report',  'Program report');

-- Metric types: a stable code for queries, and how values combine.
-- 'latest' = a snapshot (employees); 'sum' = a running total (stations built).
ALTER TABLE public.metric_type
  ADD COLUMN code varchar(40),
  ADD COLUMN aggregation varchar(10) NOT NULL DEFAULT 'sum';
UPDATE public.metric_type
   SET code = trim(both '_' from lower(regexp_replace(metric_name, '[^A-Za-z0-9]+', '_', 'g')));
ALTER TABLE public.metric_type
  ALTER COLUMN code SET NOT NULL,
  ADD CONSTRAINT metric_type_code_key UNIQUE (code),
  ADD CONSTRAINT metric_type_name_key UNIQUE (metric_name),
  ADD CONSTRAINT metric_type_aggregation_check CHECK (aggregation IN ('sum', 'latest'));
INSERT INTO public.metric_type (code, metric_name, unit, aggregation) VALUES
  ('children_in_school', 'Children and youth kept in school', 'children', 'sum'),
  ('wash_stations',      'WASH stations built',              'stations', 'sum'),
  ('people_served',      'People served by WASH stations',   'people',   'sum'),
  ('local_employees',    'Local employees',                  'people',   'latest'),
  ('business_employees', 'People employed by a business',    'people',   'latest'),
  ('costs_covered_pct',  'Share of operating costs covered', 'percent',  'latest')
-- A row with the same name may already exist: give it the canonical code.
-- (code is new in this migration, so nothing depends on the derived value.)
ON CONFLICT (metric_name) DO UPDATE SET code = EXCLUDED.code, aggregation = EXCLUDED.aggregation;

-- -----------------------------------------------------------------------------
-- 03 contacts_inquiries
-- -----------------------------------------------------------------------------
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(DISTINCT lower(email), ', ') INTO bad FROM public.contact
   GROUP BY lower(email) HAVING count(*) > 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'contact emails that differ only by letter case: %. Merge these contacts first.', bad;
  END IF;
  SELECT string_agg(DISTINCT status, ', ') INTO bad FROM public.inquiry
   WHERE status NOT IN ('New', 'Contacted', 'In conversation', 'Partner/Donor', 'Closed');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'inquiry.status values the app does not use: %', bad; END IF;
  SELECT string_agg(DISTINCT inquiry_type, ', ') INTO bad FROM public.inquiry
   WHERE inquiry_type NOT IN ('donor', 'funder', 'university', 'business', 'volunteer', 'other');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'inquiry.inquiry_type values the app does not use: %', bad; END IF;
  SELECT string_agg(DISTINCT giving_range, ', ') INTO bad FROM public.inquiry
   WHERE giving_range NOT IN ('discuss', 'under-100', '100-499', '500-1999', '2000-9999', '10000-plus');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'inquiry.giving_range values the app does not use: %', bad; END IF;
END $$;

-- contact: staff may add a contact with only a phone number (routes/office.js
-- contactFields), country is optional on the public form, and the newsletter
-- preference belongs to the person (office contact form) as well as to each
-- submission (inquiry.newsletter_opt_in records what was ticked that time).
ALTER TABLE public.contact
  ALTER COLUMN email DROP NOT NULL,
  ALTER COLUMN country_region DROP NOT NULL,
  ADD COLUMN newsletter_opt_in boolean NOT NULL DEFAULT false,
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.contact SET country_region = NULL WHERE btrim(country_region) = '';

-- Backfill from the contact's inquiries. Opted in on any submission counts as
-- opted in: leaving the box unticked on a later form is not an unsubscribe
-- (the office demo keeps the first answer; unsubscribing is a staff edit).
UPDATE public.contact c
   SET newsletter_opt_in = s.any_opt_in,
       created_at = s.first_at,
       updated_at = s.latest_at
  FROM (
    SELECT contact_id,
           bool_or(newsletter_opt_in) AS any_opt_in,
           min(created_at) AS first_at,
           max(created_at) AS latest_at
      FROM public.inquiry
     GROUP BY contact_id
  ) s
 WHERE s.contact_id = c.contact_id;

ALTER TABLE public.contact DROP CONSTRAINT contact_email_key;
CREATE UNIQUE INDEX contact_email_lower_key ON public.contact (lower(email)) WHERE email IS NOT NULL;
ALTER TABLE public.contact
  ADD CONSTRAINT contact_email_or_phone CHECK (email IS NOT NULL OR phone IS NOT NULL),
  ADD CONSTRAINT contact_email_format CHECK (email IS NULL OR email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  ADD CONSTRAINT contact_name_not_blank CHECK (btrim(name) <> '');
CREATE INDEX contact_organization_id_idx ON public.contact (organization_id);

-- inquiry: follow-ups, closing, change tracking, and the values the forms allow.
ALTER TABLE public.inquiry
  ADD COLUMN follow_up_on date,
  ADD COLUMN follow_up_note varchar(300),
  ADD COLUMN closed_at timestamptz,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
UPDATE public.inquiry SET updated_at = created_at;
ALTER TABLE public.inquiry
  ADD CONSTRAINT inquiry_status_check
    CHECK (status IN ('New', 'Contacted', 'In conversation', 'Partner/Donor', 'Closed')),
  ADD CONSTRAINT inquiry_type_check
    CHECK (inquiry_type IN ('donor', 'funder', 'university', 'business', 'volunteer', 'other')),
  ADD CONSTRAINT inquiry_giving_range_check
    CHECK (giving_range IN ('discuss', 'under-100', '100-499', '500-1999', '2000-9999', '10000-plus')),
  ADD CONSTRAINT inquiry_closed_at_check CHECK (closed_at IS NULL OR status = 'Closed'),
  ADD CONSTRAINT inquiry_message_not_blank CHECK (btrim(message) <> '');

-- Child rows go with their inquiry (erasure requests delete inquiries).
ALTER TABLE public.inquiry_note
  DROP CONSTRAINT inquiry_note_inquiry_id_fkey,
  ADD CONSTRAINT inquiry_note_inquiry_id_fkey FOREIGN KEY (inquiry_id)
    REFERENCES public.inquiry (inquiry_id) ON DELETE CASCADE,
  ADD CONSTRAINT inquiry_note_text_not_blank CHECK (btrim(note_text) <> '');
ALTER TABLE public.inquiry_pillar
  DROP CONSTRAINT inquiry_pillar_inquiry_id_fkey,
  ADD CONSTRAINT inquiry_pillar_inquiry_id_fkey FOREIGN KEY (inquiry_id)
    REFERENCES public.inquiry (inquiry_id) ON DELETE CASCADE;
ALTER TABLE public.inquiry_support
  DROP CONSTRAINT inquiry_support_inquiry_id_fkey,
  ADD CONSTRAINT inquiry_support_inquiry_id_fkey FOREIGN KEY (inquiry_id)
    REFERENCES public.inquiry (inquiry_id) ON DELETE CASCADE;
ALTER TABLE public.inquiry
  DROP CONSTRAINT inquiry_assigned_staff_id_fkey,
  ADD CONSTRAINT inquiry_assigned_staff_id_fkey FOREIGN KEY (assigned_staff_id)
    REFERENCES public.staff_user (staff_id) ON DELETE SET NULL;

-- Indexes for the office inbox: a contact's other inquiries, newest first,
-- "assigned to me" / "unassigned", "follow-up due", and a note thread.
CREATE INDEX inquiry_contact_id_idx       ON public.inquiry (contact_id);
CREATE INDEX inquiry_created_at_idx       ON public.inquiry (created_at DESC);
CREATE INDEX inquiry_open_assignee_idx    ON public.inquiry (assigned_staff_id) WHERE status <> 'Closed';
CREATE INDEX inquiry_follow_up_due_idx    ON public.inquiry (follow_up_on) WHERE follow_up_on IS NOT NULL AND status <> 'Closed';
CREATE INDEX inquiry_note_inquiry_id_idx  ON public.inquiry_note (inquiry_id, created_at DESC);
CREATE INDEX inquiry_pillar_pillar_id_idx ON public.inquiry_pillar (pillar_id);
CREATE INDEX inquiry_support_type_idx     ON public.inquiry_support (support_type_id);

-- -----------------------------------------------------------------------------
-- 04 staff
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.staff_user GROUP BY lower(email) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'staff_user emails that differ only by letter case. Resolve them first.';
  END IF;
END $$;

ALTER TABLE public.staff_user
  ADD COLUMN title varchar(100),
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN last_sign_in_at timestamptz,
  ADD COLUMN last_phone_contact_at timestamptz,
  ADD CONSTRAINT staff_user_name_not_blank CHECK (btrim(name) <> '');
ALTER TABLE public.staff_user DROP CONSTRAINT staff_user_email_key;
CREATE UNIQUE INDEX staff_user_email_lower_key ON public.staff_user (lower(email));

-- Which kinds of record each field worker may add (staff.assignedKinds).
CREATE TABLE public.staff_work_assignment (
  staff_id   bigint      NOT NULL REFERENCES public.staff_user (staff_id) ON DELETE CASCADE,
  entry_type varchar(30) NOT NULL REFERENCES public.entry_type (code),
  PRIMARY KEY (staff_id, entry_type)
);

-- -----------------------------------------------------------------------------
-- 05 field_entries
-- -----------------------------------------------------------------------------
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(DISTINCT entry_type, ', ') INTO bad FROM public.field_entry
   WHERE entry_type NOT IN ('school_payment', 'water_station', 'home_visit', 'business_update', 'program_report');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'field_entry.entry_type values the app does not use: %', bad; END IF;
  SELECT string_agg(DISTINCT review_status, ', ') INTO bad FROM public.field_entry
   WHERE review_status NOT IN ('submitted', 'accepted', 'changes_requested');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'field_entry.review_status values the app does not use: %', bad; END IF;
  SELECT string_agg(DISTINCT mime_type, ', ') INTO bad FROM public.entry_media WHERE mime_type <> 'image/jpeg';
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'entry_media types the upload route does not accept: %', bad; END IF;
END $$;

ALTER TABLE public.field_entry
  ADD COLUMN client_uuid uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN version integer NOT NULL DEFAULT 1,
  ADD COLUMN client_revision uuid,
  ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN location_accuracy_m numeric(8,1),
  ADD COLUMN photos_expected smallint NOT NULL DEFAULT 0,
  ADD COLUMN review_note text,
  ADD COLUMN sent_at timestamptz,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ALTER COLUMN work_item_id DROP NOT NULL,
  ALTER COLUMN location_description DROP NOT NULL;

UPDATE public.field_entry SET sent_at = created_at, updated_at = coalesce(reviewed_at, created_at);

ALTER TABLE public.field_entry
  ADD CONSTRAINT field_entry_client_uuid_key UNIQUE (client_uuid),
  ADD CONSTRAINT field_entry_entry_type_fkey FOREIGN KEY (entry_type) REFERENCES public.entry_type (code),
  ADD CONSTRAINT field_entry_review_status_check
    CHECK (review_status IN ('submitted', 'accepted', 'changes_requested')),
  ADD CONSTRAINT field_entry_reviewed_check
    CHECK (review_status = 'submitted' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
  ADD CONSTRAINT field_entry_review_note_check
    CHECK (review_status <> 'changes_requested' OR nullif(btrim(review_note), '') IS NOT NULL),
  ADD CONSTRAINT field_entry_work_item_check
    CHECK (work_item_id IS NOT NULL OR entry_type IN ('home_visit', 'program_report')),
  ADD CONSTRAINT field_entry_coordinates_pair CHECK ((latitude IS NULL) = (longitude IS NULL)),
  ADD CONSTRAINT field_entry_latitude_range   CHECK (latitude BETWEEN -90 AND 90),
  ADD CONSTRAINT field_entry_longitude_range  CHECK (longitude BETWEEN -180 AND 180),
  ADD CONSTRAINT field_entry_place_check
    CHECK (latitude IS NOT NULL OR nullif(btrim(location_description), '') IS NOT NULL
           OR entry_type = 'program_report'),
  ADD CONSTRAINT field_entry_accuracy_check
    CHECK (location_accuracy_m IS NULL OR (location_accuracy_m >= 0 AND latitude IS NOT NULL)),
  ADD CONSTRAINT field_entry_version_check CHECK (version >= 1),
  ADD CONSTRAINT field_entry_photos_expected_check CHECK (photos_expected BETWEEN 0 AND 20),
  ADD CONSTRAINT field_entry_details_object CHECK (jsonb_typeof(details) = 'object'),
  ADD CONSTRAINT field_entry_details_size CHECK (octet_length(details::text) <= 5000),
  -- routes/work.js recordProblems(): a school payment needs an amount above zero.
  ADD CONSTRAINT field_entry_school_amount_check CHECK (
    entry_type <> 'school_payment'
    OR CASE WHEN jsonb_typeof(details -> 'amount') = 'number'
            THEN (details ->> 'amount')::numeric > 0 ELSE false END);

-- The review queue (oldest first), a worker's own records, accepted entries per place.
CREATE INDEX field_entry_review_queue_idx ON public.field_entry (sent_at) WHERE review_status = 'submitted';
CREATE INDEX field_entry_recorded_by_idx  ON public.field_entry (recorded_by, updated_at DESC);
CREATE INDEX field_entry_accepted_idx     ON public.field_entry (work_item_id, entry_date) WHERE review_status = 'accepted';

-- Both copies of a record when a phone edited an older version.
CREATE TABLE public.field_entry_conflict (
  conflict_id     bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  entry_id        bigint NOT NULL REFERENCES public.field_entry (entry_id) ON DELETE CASCADE,
  base_version    integer NOT NULL,
  server_version  integer NOT NULL,
  client_revision uuid NOT NULL,
  office_copy     jsonb NOT NULL,
  phone_copy      jsonb NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  resolution      varchar(20),
  resolved_by     bigint REFERENCES public.staff_user (staff_id),
  resolved_at     timestamptz,
  CONSTRAINT field_entry_conflict_revision_key UNIQUE (entry_id, client_revision),
  CONSTRAINT field_entry_conflict_versions CHECK (base_version >= 0 AND base_version < server_version),
  CONSTRAINT field_entry_conflict_resolution_check CHECK (resolution IN ('kept_office', 'used_phone')),
  CONSTRAINT field_entry_conflict_resolved_check CHECK (
    (resolution IS NULL) = (resolved_by IS NULL) AND (resolution IS NULL) = (resolved_at IS NULL))
);
CREATE INDEX field_entry_conflict_open_idx ON public.field_entry_conflict (entry_id) WHERE resolved_at IS NULL;

-- Receipts and photos: PRIVATE evidence. Never served by the public site.
ALTER TABLE public.entry_media
  ADD COLUMN client_uuid uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN kind varchar(10) NOT NULL DEFAULT 'photo',
  ADD COLUMN shows_person boolean,
  ADD COLUMN subject_is_child boolean,
  ADD COLUMN byte_size integer,
  ADD COLUMN removed_at timestamptz;
ALTER TABLE public.entry_media
  ADD CONSTRAINT entry_media_client_uuid_key UNIQUE (client_uuid),
  ADD CONSTRAINT entry_media_file_path_key UNIQUE (file_path),
  -- Target for consent_record's (media_id, entry_id) foreign key.
  ADD CONSTRAINT entry_media_media_entry_key UNIQUE (media_id, entry_id),
  ADD CONSTRAINT entry_media_kind_check CHECK (kind IN ('receipt', 'photo')),
  ADD CONSTRAINT entry_media_receipt_check
    CHECK (kind = 'photo' OR (shows_person IS NOT TRUE AND subject_is_child IS NOT TRUE)),
  ADD CONSTRAINT entry_media_child_check CHECK (subject_is_child IS NOT TRUE OR shows_person IS TRUE),
  ADD CONSTRAINT entry_media_mime_check CHECK (mime_type = 'image/jpeg'),
  ADD CONSTRAINT entry_media_size_check CHECK (byte_size BETWEEN 1 AND 1200000);
CREATE INDEX entry_media_entry_id_idx ON public.entry_media (entry_id) WHERE removed_at IS NULL;

ALTER TABLE public.entry_metric
  DROP CONSTRAINT entry_metric_entry_id_fkey,
  ADD CONSTRAINT entry_metric_entry_id_fkey FOREIGN KEY (entry_id)
    REFERENCES public.field_entry (entry_id) ON DELETE CASCADE,
  ADD CONSTRAINT entry_metric_value_check CHECK (metric_value >= 0);
CREATE INDEX entry_metric_metric_type_id_idx ON public.entry_metric (metric_type_id);

-- -----------------------------------------------------------------------------
-- 06 consent
-- One consent register for both sources: consent the office records directly
-- (subject, method, what it covers) and agreement given on the phone for one
-- photo (entry + media). Status is derived: withdrawn_at IS NULL means active.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.consent_record WHERE media_id IS NULL) THEN
    RAISE EXCEPTION 'consent_record rows without a photo: decide their subject and what they cover before migrating.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.consent_record c JOIN public.entry_media m ON m.media_id = c.media_id
     WHERE m.entry_id <> c.entry_id) THEN
    RAISE EXCEPTION 'consent_record rows whose photo belongs to a different field entry. Fix them first.';
  END IF;
END $$;

ALTER TABLE public.consent_record
  ALTER COLUMN entry_id DROP NOT NULL,
  ADD COLUMN subject_name varchar(120),
  ADD COLUMN subject_is_child boolean NOT NULL DEFAULT false,
  ADD COLUMN method varchar(30),
  ADD COLUMN covers_photo boolean NOT NULL DEFAULT false,
  ADD COLUMN covers_story boolean NOT NULL DEFAULT false,
  ADD COLUMN covers_name boolean NOT NULL DEFAULT false,
  ADD COLUMN notes varchar(500),
  ADD COLUMN recorded_by bigint REFERENCES public.staff_user (staff_id),
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN withdrawn_by bigint REFERENCES public.staff_user (staff_id),
  ADD COLUMN withdrawal_reason varchar(300);

-- Existing rows can only have come from photos on field entries.
UPDATE public.consent_record c
   SET covers_photo = true,
       method = 'Recorded on phone',
       subject_is_child = c.is_guardian,
       recorded_by = e.recorded_by
  FROM public.field_entry e
 WHERE e.entry_id = c.entry_id;

ALTER TABLE public.consent_record
  ALTER COLUMN method SET NOT NULL,
  ALTER COLUMN recorded_by SET NOT NULL,
  DROP CONSTRAINT consent_record_media_id_fkey,
  -- The photo must belong to the same field entry as the consent.
  ADD CONSTRAINT consent_record_media_entry_fkey FOREIGN KEY (media_id, entry_id)
    REFERENCES public.entry_media (media_id, entry_id),
  ADD CONSTRAINT consent_record_media_needs_entry CHECK (media_id IS NULL OR entry_id IS NOT NULL),
  ADD CONSTRAINT consent_record_media_covers_photo CHECK (media_id IS NULL OR covers_photo),
  ADD CONSTRAINT consent_record_subject_check CHECK (subject_name IS NOT NULL OR media_id IS NOT NULL),
  ADD CONSTRAINT consent_record_covers_check CHECK (covers_photo OR covers_story OR covers_name),
  ADD CONSTRAINT consent_record_child_check CHECK (NOT subject_is_child OR is_guardian),
  ADD CONSTRAINT consent_record_method_check
    CHECK (method IN ('Signed form', 'Verbal, witnessed', 'Online form', 'Other', 'Recorded on phone')),
  ADD CONSTRAINT consent_record_withdrawal_check
    CHECK (withdrawn_at IS NOT NULL OR (withdrawn_by IS NULL AND withdrawal_reason IS NULL)),
  ADD CONSTRAINT consent_record_given_by_not_blank CHECK (btrim(consented_by_name) <> '');
CREATE INDEX consent_record_entry_id_idx ON public.consent_record (entry_id) WHERE entry_id IS NOT NULL;
CREATE INDEX consent_record_media_id_idx ON public.consent_record (media_id) WHERE media_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 07 site_photos_stories_withdrawals
-- -----------------------------------------------------------------------------

-- The public photo register (data/photos.js). Only photos approved for the
-- site are registered; photos of children without a guardian's consent stay
-- out of it (photos/withheld/), so the CHECK below matches the README rule.
CREATE TABLE public.site_photo (
  photo_key            varchar(80) PRIMARY KEY CONSTRAINT site_photo_key_format CHECK (photo_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  width                smallint NOT NULL CONSTRAINT site_photo_width_check CHECK (width > 0),
  height               smallint NOT NULL CONSTRAINT site_photo_height_check CHECK (height > 0),
  alt_text             varchar(400) NOT NULL CONSTRAINT site_photo_alt_not_blank CHECK (btrim(alt_text) <> ''),
  caption              varchar(200),
  pillar_id            smallint REFERENCES public.pillar (pillar_id),
  shows_people         boolean NOT NULL DEFAULT true,
  includes_children    boolean NOT NULL DEFAULT false,
  guardian_consent     boolean NOT NULL DEFAULT false,
  consent_id           bigint REFERENCES public.consent_record (consent_id),
  consent_confirmed_by varchar(200) NOT NULL,
  consent_confirmed_on date NOT NULL,
  consent_note         text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  withdrawn_at         timestamptz,
  withdrawn_by         bigint REFERENCES public.staff_user (staff_id),
  withdrawal_reason    varchar(300),
  CONSTRAINT site_photo_children_check CHECK (NOT includes_children OR (guardian_consent AND shows_people)),
  CONSTRAINT site_photo_withdrawal_check
    CHECK (withdrawn_at IS NOT NULL OR (withdrawn_by IS NULL AND withdrawal_reason IS NULL))
);
CREATE INDEX site_photo_pillar_id_idx ON public.site_photo (pillar_id) WHERE withdrawn_at IS NULL;

CREATE VIEW public.public_site_photo AS
SELECT p.photo_key, p.width, p.height, p.alt_text, p.caption, p.pillar_id, p.shows_people, p.includes_children
  FROM public.site_photo p
  LEFT JOIN public.consent_record c ON c.consent_id = p.consent_id
 WHERE p.withdrawn_at IS NULL
   AND (NOT p.includes_children OR p.guardian_consent)
   AND (p.consent_id IS NULL OR c.withdrawn_at IS NULL);

-- Stories: every save is a new version; one version may be published.
CREATE TABLE public.story (
  story_id             bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  slug                 varchar(80) NOT NULL CONSTRAINT story_slug_key UNIQUE
                         CONSTRAINT story_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  published_version_no integer,
  published_at         timestamptz,
  published_by         bigint REFERENCES public.staff_user (staff_id),
  hidden_reason        varchar(30) CONSTRAINT story_hidden_reason_check CHECK (hidden_reason IN ('withdrawal_request')),
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT story_published_check CHECK (
    (published_version_no IS NULL) = (published_at IS NULL)
    AND (published_version_no IS NOT NULL OR published_by IS NULL))
);

CREATE TABLE public.story_version (
  story_id     bigint NOT NULL REFERENCES public.story (story_id) ON DELETE CASCADE,
  version_no   integer NOT NULL CONSTRAINT story_version_no_check CHECK (version_no >= 1),
  title        varchar(150) NOT NULL CONSTRAINT story_version_title_not_blank CHECK (btrim(title) <> ''),
  pillar_id    smallint NOT NULL REFERENCES public.pillar (pillar_id),
  body         text NOT NULL CONSTRAINT story_version_body_check CHECK (btrim(body) <> '' AND char_length(body) <= 3000),
  person_label varchar(80),
  consent_id   bigint REFERENCES public.consent_record (consent_id),
  photo_key    varchar(80) REFERENCES public.site_photo (photo_key),
  source_note  varchar(300),
  change_note  varchar(200),
  is_demo      boolean NOT NULL DEFAULT false,
  created_by   bigint NOT NULL REFERENCES public.staff_user (staff_id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, version_no)
);
ALTER TABLE public.story
  ADD CONSTRAINT story_published_version_fkey FOREIGN KEY (story_id, published_version_no)
    REFERENCES public.story_version (story_id, version_no);
CREATE INDEX story_version_consent_id_idx ON public.story_version (consent_id) WHERE consent_id IS NOT NULL;
CREATE INDEX story_version_photo_key_idx  ON public.story_version (photo_key) WHERE photo_key IS NOT NULL;

-- What the public pillar pages may show, checked on every read, so withdrawing
-- consent or a photo takes effect at once (office-demo.js publishProblem).
CREATE VIEW public.public_story AS
SELECT s.story_id,
       s.slug,
       pl.slug AS pillar_slug,
       v.version_no,
       v.title,
       v.body,
       v.person_label,
       v.source_note,
       v.is_demo,
       s.published_at,
       -- Every registered photo carries its own consent confirmation (children
       -- need a guardian's), so a photo shows while the register allows it.
       -- A withdrawn photo is dropped; the story stays.
       CASE WHEN ph.photo_key IS NOT NULL THEN v.photo_key END AS photo_key
  FROM public.story s
  JOIN public.story_version v ON v.story_id = s.story_id AND v.version_no = s.published_version_no
  JOIN public.pillar pl ON pl.pillar_id = v.pillar_id
  LEFT JOIN public.consent_record c ON c.consent_id = v.consent_id
  LEFT JOIN public.public_site_photo ph ON ph.photo_key = v.photo_key
 WHERE s.hidden_reason IS NULL
   AND (v.consent_id IS NULL OR (c.withdrawn_at IS NULL AND c.covers_story))
   AND (v.person_label IS NULL OR (c.consent_id IS NOT NULL AND c.withdrawn_at IS NULL AND c.covers_name));

-- Requests to take a story or photo down. Staff log them (from an email,
-- call or visit); there is no public form. The outcome email is queued only
-- when the person gave an email address.
CREATE TABLE public.withdrawal_request (
  request_id       bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  requester_name   varchar(120) NOT NULL,
  requester_email  varchar(254),
  logged_by        bigint NOT NULL REFERENCES public.staff_user (staff_id),
  story_id         bigint REFERENCES public.story (story_id) ON DELETE SET NULL,
  photo_key        varchar(80) REFERENCES public.site_photo (photo_key) ON DELETE SET NULL,
  item_description varchar(300) NOT NULL,
  details          text,
  status           varchar(20) NOT NULL DEFAULT 'open',
  outcome_note     varchar(500),
  handled_by       bigint REFERENCES public.staff_user (staff_id),
  handled_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT withdrawal_request_status_check CHECK (status IN ('open', 'withdrawn', 'declined')),
  CONSTRAINT withdrawal_request_handled_check
    CHECK ((status = 'open') = (handled_at IS NULL) AND (status = 'open') = (handled_by IS NULL))
);
CREATE INDEX withdrawal_request_open_idx ON public.withdrawal_request (created_at) WHERE status = 'open';

-- -----------------------------------------------------------------------------
-- 08 email_outbox_and_audit
-- -----------------------------------------------------------------------------

-- Emails the system will send. Written in the same transaction as the change
-- that causes them; a separate sender delivers them later (not built yet).
CREATE TABLE public.email_outbox (
  email_id              bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  to_address            varchar(254) NOT NULL,
  subject               varchar(200) NOT NULL,
  body                  text NOT NULL,
  kind                  varchar(30) NOT NULL,
  inquiry_id            bigint REFERENCES public.inquiry (inquiry_id) ON DELETE CASCADE,
  withdrawal_request_id bigint REFERENCES public.withdrawal_request (request_id) ON DELETE CASCADE,
  status                varchar(10) NOT NULL DEFAULT 'queued',
  attempts              smallint NOT NULL DEFAULT 0,
  last_error            text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  sent_at               timestamptz,
  CONSTRAINT email_outbox_kind_check CHECK (kind IN ('acknowledgment', 'staff_notification', 'withdrawal_outcome')),
  CONSTRAINT email_outbox_status_check CHECK (status IN ('queued', 'sent', 'failed')),
  CONSTRAINT email_outbox_sent_check CHECK ((status = 'sent') = (sent_at IS NOT NULL)),
  CONSTRAINT email_outbox_attempts_check CHECK (attempts >= 0),
  CONSTRAINT email_outbox_one_subject CHECK (num_nonnulls(inquiry_id, withdrawal_request_id) <= 1)
);
CREATE INDEX email_outbox_queued_idx      ON public.email_outbox (created_at) WHERE status = 'queued';
CREATE INDEX email_outbox_created_at_idx  ON public.email_outbox (created_at DESC);
CREATE INDEX email_outbox_inquiry_id_idx  ON public.email_outbox (inquiry_id) WHERE inquiry_id IS NOT NULL;
CREATE INDEX email_outbox_withdrawal_idx  ON public.email_outbox (withdrawal_request_id) WHERE withdrawal_request_id IS NOT NULL;

-- Audit: public-form events have no staff actor; field entries are keyed by
-- UUID and site photos by key, so record_id becomes text. summary holds the
-- plain-language line the office shows ("Changed status from New to Contacted").
ALTER TABLE public.audit_event
  ALTER COLUMN staff_id DROP NOT NULL,
  ALTER COLUMN record_id TYPE varchar(64) USING record_id::text,
  ADD COLUMN summary text,
  ADD COLUMN ip_address inet;
CREATE INDEX audit_event_record_idx     ON public.audit_event (record_type, record_id, created_at DESC);
CREATE INDEX audit_event_created_at_idx ON public.audit_event (created_at DESC);
CREATE INDEX audit_event_staff_id_idx   ON public.audit_event (staff_id) WHERE staff_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 09 work_items_and_results
-- -----------------------------------------------------------------------------
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(DISTINCT item_type, ', ') INTO bad FROM public.work_item
   WHERE item_type NOT IN ('project', 'business');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'work_item.item_type values the app does not use: %', bad; END IF;
END $$;

ALTER TABLE public.work_item
  ADD COLUMN slug varchar(60),
  ADD COLUMN start_note varchar(150),
  ALTER COLUMN start_date DROP NOT NULL;
UPDATE public.work_item
   SET slug = trim(both '-' from lower(regexp_replace(name, '[^A-Za-z0-9]+', '-', 'g')));
ALTER TABLE public.work_item
  ALTER COLUMN slug SET NOT NULL,
  ADD CONSTRAINT work_item_slug_key UNIQUE (slug),
  ADD CONSTRAINT work_item_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD CONSTRAINT work_item_type_check CHECK (item_type IN ('project', 'business')),
  ADD CONSTRAINT work_item_latitude_range CHECK (latitude BETWEEN -90 AND 90),
  ADD CONSTRAINT work_item_longitude_range CHECK (longitude BETWEEN -180 AND 180);
CREATE INDEX work_item_pillar_id_idx ON public.work_item (pillar_id);

-- Business progress numbers come from approved reports; this stays a narrative.
ALTER TABLE public.business_profile
  ALTER COLUMN self_sustainability_progress DROP NOT NULL,
  DROP CONSTRAINT business_profile_work_item_id_fkey,
  ADD CONSTRAINT business_profile_work_item_id_fkey FOREIGN KEY (work_item_id)
    REFERENCES public.work_item (work_item_id) ON DELETE CASCADE;

-- Public results, derived on read from ACCEPTED entries only. For now these
-- are the figures staff type into program reports (today's come from SR&C's
-- slides). Phone records are NOT counted: their stations and people served
-- may already be inside the slide totals, and SR&C hasn't decided what counts.
-- Adding phone measures later is a view change only (README section 8).
CREATE VIEW public.approved_result AS
SELECT e.entry_id, e.work_item_id, e.entry_date, mt.code AS metric_code, mt.aggregation, m.metric_value
  FROM public.field_entry e
  JOIN public.entry_metric m ON m.entry_id = e.entry_id
  JOIN public.metric_type mt ON mt.metric_type_id = m.metric_type_id
 WHERE e.review_status = 'accepted';

-- -----------------------------------------------------------------------------
-- 10 university_projects
-- Applications are currently held in memory and lost on restart
-- (data/university-projects.js). Scoring, approval, milestone funding and
-- progress reports are planned and NOT included here.
-- -----------------------------------------------------------------------------
CREATE TABLE public.project_problem (
  problem_id  bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  slug        varchar(80) NOT NULL CONSTRAINT project_problem_slug_key UNIQUE
                CONSTRAINT project_problem_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  pillar_id   smallint NOT NULL REFERENCES public.pillar (pillar_id),
  title       varchar(150) NOT NULL,
  summary     varchar(300) NOT NULL,
  background  text NOT NULL,
  deliverables text[] NOT NULL DEFAULT '{}',
  skills      text[] NOT NULL DEFAULT '{}',
  funding_usd numeric(10,2) NOT NULL CONSTRAINT project_problem_funding_check CHECK (funding_usd > 0),
  timeline    varchar(60) NOT NULL,
  apply_by    date NOT NULL,
  status      varchar(20) NOT NULL DEFAULT 'Open' CONSTRAINT project_problem_status_check CHECK (status IN ('Open', 'Closed')),
  is_demo     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.project_milestone (
  problem_id  bigint NOT NULL REFERENCES public.project_problem (problem_id) ON DELETE CASCADE,
  position    smallint NOT NULL CONSTRAINT project_milestone_position_check CHECK (position >= 1),
  title       varchar(150) NOT NULL,
  release_pct numeric(5,2) NOT NULL CONSTRAINT project_milestone_release_check CHECK (release_pct > 0 AND release_pct <= 100),
  PRIMARY KEY (problem_id, position)
);

CREATE TABLE public.project_application (
  application_id      bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  problem_id          bigint NOT NULL REFERENCES public.project_problem (problem_id),
  team_name           varchar(120) NOT NULL,
  university          varchar(150) NOT NULL,
  program             varchar(150) NOT NULL,
  contact_name        varchar(100) NOT NULL,
  email               varchar(254) NOT NULL CONSTRAINT project_application_email_format
                        CHECK (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  team_size           smallint NOT NULL CONSTRAINT project_application_team_size_check CHECK (team_size BETWEEN 1 AND 12),
  advisor             varchar(100),
  approach            text NOT NULL CONSTRAINT project_application_approach_check CHECK (char_length(approach) <= 3000),
  experience          text CONSTRAINT project_application_experience_check CHECK (char_length(experience) <= 2000),
  availability        varchar(150) NOT NULL,
  milestone_agreement boolean NOT NULL CONSTRAINT project_application_agreement_check CHECK (milestone_agreement),
  contact_consent     boolean NOT NULL CONSTRAINT project_application_consent_check CHECK (contact_consent),
  status              varchar(20) NOT NULL DEFAULT 'Submitted' CONSTRAINT project_application_status_check CHECK (status IN ('Submitted')),
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_application_problem_idx ON public.project_application (problem_id, created_at DESC);

COMMIT;
