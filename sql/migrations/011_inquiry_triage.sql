-- Inquiry triage: a suggested type, pillars, likely value and spam flag for
-- each new inquiry (from Google Gemini), plus a suggested owner (a fixed rule
-- in data/triage.js). Staff accept or change each suggestion; every decision
-- is logged in inquiry_triage_review so accuracy can be measured.
--
-- inquiry_triage         one row per inquiry: the suggestions and final choices
-- inquiry_triage_review  one row per field per review: suggested, chosen,
--                        accepted or not, by whom, with which model
--
-- Nothing here changes the inquiry itself; accepting an owner or confirming
-- spam does that through the normal inquiry update. Only adds things; safe to
-- run twice.

BEGIN;

CREATE TABLE IF NOT EXISTS public.inquiry_triage (
  inquiry_id bigint PRIMARY KEY REFERENCES public.inquiry(inquiry_id) ON DELETE CASCADE,
  status varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  model varchar(60),
  prompt_version smallint,
  suggested_type varchar(30),
  suggested_pillars text[] NOT NULL DEFAULT '{}',
  value_tier varchar(10) CHECK (value_tier IN ('high', 'medium', 'low')),
  value_reason varchar(300),
  spam boolean,
  spam_confidence numeric(3,2) CHECK (spam_confidence BETWEEN 0 AND 1),
  spam_reason varchar(300),
  suggested_owner_id bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  owner_reason varchar(300),
  error varchar(300),
  final_type varchar(30),
  final_pillars text[],
  final_value varchar(10) CHECK (final_value IN ('high', 'medium', 'low')),
  final_spam boolean,
  reviewed_by bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  triaged_at timestamptz
);

CREATE INDEX IF NOT EXISTS inquiry_triage_status_idx ON public.inquiry_triage (status);

CREATE TABLE IF NOT EXISTS public.inquiry_triage_review (
  review_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  inquiry_id bigint NOT NULL REFERENCES public.inquiry(inquiry_id) ON DELETE CASCADE,
  field varchar(10) NOT NULL CHECK (field IN ('type', 'pillars', 'value', 'spam', 'owner')),
  suggested varchar(200),
  chosen varchar(200),
  accepted boolean NOT NULL,
  model varchar(60),
  prompt_version smallint,
  staff_id bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inquiry_triage_review_inquiry_idx ON public.inquiry_triage_review (inquiry_id, field, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.inquiry_triage TO srca_app;
GRANT SELECT, INSERT, DELETE ON public.inquiry_triage_review TO srca_app;

COMMIT;
