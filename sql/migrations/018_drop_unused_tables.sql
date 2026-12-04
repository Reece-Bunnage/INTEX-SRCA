-- Drops five tables the app never used. Apply as schema owner (postgres).
--
--   work_item, business_profile    projects and businesses from the original
--                                   design; the app keeps these in content
--   metric_type, entry_metric      per-entry metrics; results are calculated
--                                   from field_entry.details instead
--   university_application         migration 003; teams now email their pitch
--
-- All five were empty on AWS when this was written (3 December 2026), and no
-- field_entry pointed at a work_item. The check below stops the migration,
-- changing nothing, if any of them has gained a row since.
-- field_entry.work_item_id goes too: its only purpose was the link to work_item.
-- No CASCADE: if anything else depends on these tables, the drop fails and
-- nothing changes.
BEGIN;
DO $$
DECLARE
  t text;
  has_rows boolean;
BEGIN
  FOREACH t IN ARRAY ARRAY['work_item', 'business_profile', 'metric_type', 'entry_metric', 'university_application'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I)', t) INTO has_rows;
      IF has_rows THEN
        RAISE EXCEPTION 'public.% has rows; not dropping it', t;
      END IF;
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'field_entry' AND column_name = 'work_item_id') THEN
    IF EXISTS (SELECT 1 FROM public.field_entry WHERE work_item_id IS NOT NULL) THEN
      RAISE EXCEPTION 'field_entry rows link to work_item; not dropping it';
    END IF;
  END IF;
END
$$;
ALTER TABLE public.field_entry DROP COLUMN IF EXISTS work_item_id;
DROP TABLE IF EXISTS public.entry_metric, public.business_profile, public.metric_type,
  public.work_item, public.university_application;
COMMIT;
