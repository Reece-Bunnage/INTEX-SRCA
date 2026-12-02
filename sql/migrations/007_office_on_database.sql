-- Moves the staff office onto PostgreSQL: staff sign-in, the inquiry inbox and
-- contacts, the website editor, stories and the consent register.
--
-- Run once as the schema owner (the account that ran 003-005), after 001-006:
--   psql ... -v ON_ERROR_STOP=1 -f sql/migrations/007_office_on_database.sql
-- Everything is in one transaction: if any statement fails, nothing changes.
-- It only adds tables, columns and rows; it never drops or rewrites data.
BEGIN;

-- ------------------------------------------------------------------ Staff

-- The four roles the app checks (lib/permissions.js).
INSERT INTO public.staff_role (role_name)
SELECT names.role_name
FROM (VALUES ('field_worker'), ('viewer'), ('editor'), ('admin')) AS names(role_name)
WHERE NOT EXISTS (
  SELECT 1 FROM public.staff_role existing WHERE existing.role_name = names.role_name
);

ALTER TABLE public.staff_user
  ADD COLUMN IF NOT EXISTS title varchar(100),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS last_sign_in_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_phone_contact_at timestamptz;

-- Which kinds of field record each worker may add (school payment, etc.).
CREATE TABLE IF NOT EXISTS public.staff_work_assignment (
  staff_id bigint NOT NULL REFERENCES public.staff_user(staff_id) ON DELETE CASCADE,
  entry_type varchar(30) NOT NULL
    CHECK (entry_type IN ('school_payment', 'water_station', 'home_visit', 'business_update')),
  PRIMARY KEY (staff_id, entry_type)
);

-- --------------------------------------------------- Inquiries and contacts

ALTER TABLE public.inquiry
  ADD COLUMN IF NOT EXISTS journey_stage varchar(20)
    CHECK (journey_stage IN ('received', 'responded', 'discussion', 'agreed', 'completed', 'closed')),
  ADD COLUMN IF NOT EXISTS journey_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;

-- Each stage change staff record on the contact page.
CREATE TABLE IF NOT EXISTS public.inquiry_journey_event (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  inquiry_id bigint NOT NULL REFERENCES public.inquiry(inquiry_id) ON DELETE CASCADE,
  stage varchar(20) NOT NULL
    CHECK (stage IN ('received', 'responded', 'discussion', 'agreed', 'completed', 'closed')),
  note text,
  staff_id bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inquiry_journey_event_inquiry_idx
  ON public.inquiry_journey_event (inquiry_id);

CREATE INDEX IF NOT EXISTS inquiry_contact_idx ON public.inquiry (contact_id);
CREATE INDEX IF NOT EXISTS inquiry_note_inquiry_idx ON public.inquiry_note (inquiry_id);

-- History lines shown in the office ("Assigned to Grace T."). Summaries never
-- hold a deleted contact's personal details.
ALTER TABLE public.audit_event
  ADD COLUMN IF NOT EXISTS summary varchar(500);
CREATE INDEX IF NOT EXISTS audit_event_record_idx
  ON public.audit_event (record_type, record_id);

-- ------------------------------------------------------- Consent register

-- Consent recorded in the office isn't tied to a field entry, and records
-- what it covers so stories can be checked before publishing.
ALTER TABLE public.consent_record
  ALTER COLUMN entry_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS subject_name varchar(150),
  ADD COLUMN IF NOT EXISTS subject_is_child boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS guardian_name varchar(150),
  ADD COLUMN IF NOT EXISTS method varchar(30),
  ADD COLUMN IF NOT EXISTS covers_photo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS covers_story boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS covers_name boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notes varchar(500),
  ADD COLUMN IF NOT EXISTS recorded_by bigint REFERENCES public.staff_user(staff_id),
  ADD COLUMN IF NOT EXISTS withdrawn_by bigint REFERENCES public.staff_user(staff_id),
  ADD COLUMN IF NOT EXISTS withdrawal_reason varchar(300),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- ----------------------------------------------------------------- Stories

-- The "where this comes from" line under a public story.
ALTER TABLE public.story_revision
  ADD COLUMN IF NOT EXISTS source_note varchar(300);

-- ------------------------------------------------- Privileges for the app

GRANT SELECT ON public.staff_role TO srca_app;
GRANT SELECT, INSERT, UPDATE ON public.staff_user TO srca_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_session TO srca_app;
GRANT SELECT, INSERT, DELETE ON public.staff_work_assignment TO srca_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact TO srca_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inquiry TO srca_app;
GRANT SELECT, INSERT, DELETE ON public.inquiry_pillar, public.inquiry_support TO srca_app;
GRANT SELECT, INSERT, DELETE ON public.inquiry_note TO srca_app;
GRANT SELECT, INSERT, DELETE ON public.inquiry_journey_event TO srca_app;
GRANT SELECT, INSERT ON public.audit_event TO srca_app;

GRANT SELECT, INSERT ON public.site_page_revision TO srca_app;
GRANT SELECT, INSERT, UPDATE ON public.story TO srca_app;
GRANT SELECT, INSERT ON public.story_revision TO srca_app;
GRANT SELECT, INSERT, UPDATE ON public.consent_record TO srca_app;

GRANT USAGE, SELECT ON SEQUENCE
  public.story_story_id_seq,
  public.inquiry_journey_event_event_id_seq
TO srca_app;

COMMIT;
