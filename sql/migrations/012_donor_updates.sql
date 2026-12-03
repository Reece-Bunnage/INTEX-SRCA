-- Donor updates: drafts built from approved field entries and published
-- stories for a period (data/donor-updates.js).
--
-- donor_update         the draft: period, title, editable body and a snapshot
--                      of every figure (value and label) and story it uses.
--                      The body refers to figures by key, as {{key}}, so each
--                      number in it stays linked to its sources.
-- donor_update_source  which field entries each figure was calculated from.
--
-- Field entries are never deleted, so a plain foreign key keeps every source.
-- Only adds things; safe to run twice.

BEGIN;

CREATE TABLE IF NOT EXISTS public.donor_update (
  update_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title varchar(150) NOT NULL CHECK (btrim(title) <> ''),
  period_start date NOT NULL,
  period_end date NOT NULL,
  body text NOT NULL,
  figures jsonb NOT NULL DEFAULT '[]'::jsonb,
  stories jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end >= period_start)
);

CREATE TABLE IF NOT EXISTS public.donor_update_source (
  update_id bigint NOT NULL REFERENCES public.donor_update(update_id) ON DELETE CASCADE,
  figure_key varchar(60) NOT NULL,
  entry_id bigint NOT NULL REFERENCES public.field_entry(entry_id),
  PRIMARY KEY (update_id, figure_key, entry_id)
);

CREATE INDEX IF NOT EXISTS donor_update_source_entry_idx ON public.donor_update_source (entry_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.donor_update TO srca_app;
GRANT SELECT, INSERT, DELETE ON public.donor_update_source TO srca_app;

COMMIT;
