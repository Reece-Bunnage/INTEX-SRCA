/**
 * 09 Projects, businesses and calculated public results (data/impact.js).
 *
 *   work_item         slug for URLs and map data; start_date optional (businesses
 *                     not yet open) with start_note; item type and coordinates checked
 *   business_profile  narrative becomes optional; numbers come from approved reports
 *   approved_result   view: typed program-report metrics from ACCEPTED entries.
 *                     Phone records are not counted until SR&C decides what counts
 *                     (their work may already be in the slide totals).
 *
 * Rollback limits: refuses while a work item has no start date.
 */
const { run, assertNone } = require('../migration-helpers');

const APPROVED_RESULT = `
CREATE VIEW public.approved_result AS
SELECT e.entry_id, e.work_item_id, e.entry_date, mt.code AS metric_code, mt.aggregation, m.metric_value
  FROM public.field_entry e
  JOIN public.entry_metric m ON m.entry_id = e.entry_id
  JOIN public.metric_type mt ON mt.metric_type_id = m.metric_type_id
 WHERE e.review_status = 'accepted'`;

exports.up = async (knex) => {
  await assertNone(knex, "SELECT DISTINCT item_type FROM public.work_item WHERE item_type NOT IN ('project', 'business')",
    'work_item.item_type values the app does not use');

  await run(knex,
    `ALTER TABLE public.work_item
       ADD COLUMN slug varchar(60),
       ADD COLUMN start_note varchar(150),
       ALTER COLUMN start_date DROP NOT NULL`,
    "UPDATE public.work_item SET slug = trim(both '-' from lower(regexp_replace(name, '[^A-Za-z0-9]+', '-', 'g')))",
    `ALTER TABLE public.work_item
       ALTER COLUMN slug SET NOT NULL,
       ADD CONSTRAINT work_item_slug_key UNIQUE (slug),
       ADD CONSTRAINT work_item_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
       ADD CONSTRAINT work_item_type_check CHECK (item_type IN ('project', 'business')),
       ADD CONSTRAINT work_item_latitude_range CHECK (latitude BETWEEN -90 AND 90),
       ADD CONSTRAINT work_item_longitude_range CHECK (longitude BETWEEN -180 AND 180)`,
    'CREATE INDEX work_item_pillar_id_idx ON public.work_item (pillar_id)',
    `ALTER TABLE public.business_profile
       ALTER COLUMN self_sustainability_progress DROP NOT NULL,
       DROP CONSTRAINT business_profile_work_item_id_fkey,
       ADD CONSTRAINT business_profile_work_item_id_fkey FOREIGN KEY (work_item_id)
         REFERENCES public.work_item (work_item_id) ON DELETE CASCADE`,
    APPROVED_RESULT,
  );
};

exports.down = async (knex) => {
  await assertNone(knex, 'SELECT slug FROM public.work_item WHERE start_date IS NULL',
    'Cannot restore work_item.start_date NOT NULL for these items');
  await assertNone(knex, 'SELECT work_item_id FROM public.business_profile WHERE self_sustainability_progress IS NULL',
    'Cannot restore business_profile.self_sustainability_progress NOT NULL for these rows');
  await run(knex,
    'DROP VIEW public.approved_result',
    `ALTER TABLE public.business_profile
       DROP CONSTRAINT business_profile_work_item_id_fkey,
       ADD CONSTRAINT business_profile_work_item_id_fkey FOREIGN KEY (work_item_id) REFERENCES public.work_item (work_item_id),
       ALTER COLUMN self_sustainability_progress SET NOT NULL`,
    'DROP INDEX public.work_item_pillar_id_idx',
    `ALTER TABLE public.work_item
       DROP CONSTRAINT work_item_longitude_range,
       DROP CONSTRAINT work_item_latitude_range,
       DROP CONSTRAINT work_item_type_check,
       DROP CONSTRAINT work_item_slug_format,
       DROP CONSTRAINT work_item_slug_key,
       DROP COLUMN start_note,
       DROP COLUMN slug,
       ALTER COLUMN start_date SET NOT NULL`,
  );
};
