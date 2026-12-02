/**
 * 02 Reference data the application depends on.
 *   pillar.slug          the slugs routes and forms use (education, basic-needs, ...)
 *   staff_role rows      the role codes lib/permissions.js checks
 *   entry_type           record kinds (field_entry.entry_type, staff work assignments)
 *   metric_type.code     stable codes for result queries; aggregation sum|latest
 *
 * Rollback: drops what this added. Role and metric rows inserted here are left
 * in place (other rows may reference them).
 */
const { run, assertNone } = require('../migration-helpers');

exports.up = async (knex) => {
  await assertNone(knex, `
    SELECT name FROM public.pillar
     WHERE name NOT IN ('Education', 'Basic human needs', 'Job creation', 'Not sure yet')`,
  'pillar rows the app does not know; add their slugs to this migration');
  const { rows: [{ n }] } = await knex.raw('SELECT count(*)::int AS n FROM public.pillar');
  if (n !== 4) throw new Error('Expected the four pillar rows data/inquiries.js looks up. Run sql/migrations/001 first.');
  await assertNone(knex, `
    SELECT role_name FROM public.staff_role
     WHERE role_name NOT IN ('field_worker', 'viewer', 'editor', 'admin')`,
  'staff_role rows that lib/permissions.js does not know; map them first');

  await run(knex,
    'ALTER TABLE public.pillar ADD COLUMN slug varchar(40)',
    `UPDATE public.pillar SET slug = CASE name
       WHEN 'Education' THEN 'education'
       WHEN 'Basic human needs' THEN 'basic-needs'
       WHEN 'Job creation' THEN 'job-creation'
       WHEN 'Not sure yet' THEN 'not-sure' END`,
    `ALTER TABLE public.pillar
       ALTER COLUMN slug SET NOT NULL,
       ADD CONSTRAINT pillar_slug_key UNIQUE (slug),
       ADD CONSTRAINT pillar_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')`,
    `INSERT INTO public.staff_role (role_name)
     VALUES ('field_worker'), ('viewer'), ('editor'), ('admin')
     ON CONFLICT (role_name) DO NOTHING`,
    `ALTER TABLE public.staff_role
       ADD CONSTRAINT staff_role_name_check CHECK (role_name IN ('field_worker', 'viewer', 'editor', 'admin'))`,
  );

  await knex.schema.withSchema('public').createTable('entry_type', (t) => {
    t.string('code', 30).primary();
    t.string('label', 80).notNullable().unique({ indexName: 'entry_type_label_key' });
    t.check("code ~ '^[a-z]+(_[a-z]+)*$'", [], 'entry_type_code_format');
  });
  await knex('entry_type').insert([
    { code: 'school_payment', label: 'School payment' },
    { code: 'water_station', label: 'Water station work' },
    { code: 'home_visit', label: 'Home visit' },
    { code: 'business_update', label: 'Business update' },
    { code: 'program_report', label: 'Program report' },
  ]);

  await run(knex,
    `ALTER TABLE public.metric_type
       ADD COLUMN code varchar(40),
       ADD COLUMN aggregation varchar(10) NOT NULL DEFAULT 'sum'`,
    `UPDATE public.metric_type
        SET code = trim(both '_' from lower(regexp_replace(metric_name, '[^A-Za-z0-9]+', '_', 'g')))`,
    `ALTER TABLE public.metric_type
       ALTER COLUMN code SET NOT NULL,
       ADD CONSTRAINT metric_type_code_key UNIQUE (code),
       ADD CONSTRAINT metric_type_name_key UNIQUE (metric_name),
       ADD CONSTRAINT metric_type_aggregation_check CHECK (aggregation IN ('sum', 'latest'))`,
  );
  await knex('metric_type')
    .insert([
      { code: 'children_in_school', metric_name: 'Children and youth kept in school', unit: 'children', aggregation: 'sum' },
      { code: 'wash_stations', metric_name: 'WASH stations built', unit: 'stations', aggregation: 'sum' },
      { code: 'people_served', metric_name: 'People served by WASH stations', unit: 'people', aggregation: 'sum' },
      { code: 'local_employees', metric_name: 'Local employees', unit: 'people', aggregation: 'latest' },
      { code: 'business_employees', metric_name: 'People employed by a business', unit: 'people', aggregation: 'latest' },
      { code: 'costs_covered_pct', metric_name: 'Share of operating costs covered', unit: 'percent', aggregation: 'latest' },
    ])
    // A row with the same name may already exist (seeded earlier or left by a
    // rollback): give it the canonical code. `code` is new in this migration,
    // so nothing depends on the value the backfill above derived.
    .onConflict('metric_name')
    .merge(['code', 'aggregation']);
};

exports.down = async (knex) => {
  await run(knex,
    `ALTER TABLE public.metric_type
       DROP CONSTRAINT metric_type_aggregation_check,
       DROP CONSTRAINT metric_type_name_key,
       DROP CONSTRAINT metric_type_code_key,
       DROP COLUMN aggregation,
       DROP COLUMN code`,
    'DROP TABLE public.entry_type',
    'ALTER TABLE public.staff_role DROP CONSTRAINT staff_role_name_check',
    'ALTER TABLE public.pillar DROP COLUMN slug',
  );
};
