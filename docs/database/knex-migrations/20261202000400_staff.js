/**
 * 04 Staff accounts and assigned field work (routes/office.js /office/staff,
 * data/mock/staff.js). Real sign-in, sessions and MFA are planned separately.
 *
 * Rollback: lossless for structure; titles, sign-in times and assignments are lost.
 */
const { run, assertNone } = require('../migration-helpers');

exports.up = async (knex) => {
  await assertNone(knex, `
    SELECT lower(email) FROM public.staff_user GROUP BY lower(email) HAVING count(*) > 1`,
  'staff_user emails that differ only by letter case; resolve them first');

  await run(knex,
    `ALTER TABLE public.staff_user
       ADD COLUMN title varchar(100),
       ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
       ADD COLUMN last_sign_in_at timestamptz,
       ADD COLUMN last_phone_contact_at timestamptz,
       ADD CONSTRAINT staff_user_name_not_blank CHECK (btrim(name) <> '')`,
    'ALTER TABLE public.staff_user DROP CONSTRAINT staff_user_email_key',
    'CREATE UNIQUE INDEX staff_user_email_lower_key ON public.staff_user (lower(email))',
  );

  await knex.schema.withSchema('public').createTable('staff_work_assignment', (t) => {
    t.bigInteger('staff_id').notNullable()
      .references('staff_id').inTable('public.staff_user').onDelete('CASCADE')
      .withKeyName('staff_work_assignment_staff_id_fkey');
    t.string('entry_type', 30).notNullable()
      .references('code').inTable('public.entry_type')
      .withKeyName('staff_work_assignment_entry_type_fkey');
    t.primary(['staff_id', 'entry_type']);
  });
};

exports.down = async (knex) => {
  await run(knex,
    'DROP TABLE public.staff_work_assignment',
    'DROP INDEX public.staff_user_email_lower_key',
    `ALTER TABLE public.staff_user
       ADD CONSTRAINT staff_user_email_key UNIQUE (email),
       DROP CONSTRAINT staff_user_name_not_blank,
       DROP COLUMN last_phone_contact_at,
       DROP COLUMN last_sign_in_at,
       DROP COLUMN created_at,
       DROP COLUMN title`,
  );
};
