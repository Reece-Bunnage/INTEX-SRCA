/**
 * 01 Convert existing timestamp columns to timestamptz.
 *
 * node-postgres reads `timestamp without time zone` as the Node process's local
 * time, so a laptop in Utah and a UTC server show different times for the same
 * row. Stored values are assumed to be UTC (RDS/Aurora's default TimeZone);
 * the migration refuses to run in a non-UTC session.
 *
 * Rollback: lossless (converts back to UTC wall-clock values).
 */
const { assertUtcSession } = require('../migration-helpers');

const COLUMNS = [
  ['audit_event', 'created_at'],
  ['consent_record', 'withdrawn_at'],
  ['entry_media', 'uploaded_at'],
  ['field_entry', 'created_at'],
  ['field_entry', 'reviewed_at'],
  ['inquiry', 'created_at'],
  ['inquiry_note', 'created_at'],
];

exports.up = async (knex) => {
  await assertUtcSession(knex);
  for (const [table, column] of COLUMNS) {
    await knex.raw(`ALTER TABLE public.?? ALTER COLUMN ?? TYPE timestamptz USING ?? AT TIME ZONE 'UTC'`, [table, column, column]);
  }
};

exports.down = async (knex) => {
  for (const [table, column] of COLUMNS) {
    await knex.raw(`ALTER TABLE public.?? ALTER COLUMN ?? TYPE timestamp USING ?? AT TIME ZONE 'UTC'`, [table, column, column]);
  }
};
