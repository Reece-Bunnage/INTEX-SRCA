/**
 * Helpers shared by the proposed Knex migrations. Kept outside the migrations
 * folder so Knex doesn't try to load this file as a migration. When adopted,
 * move it to db/migration-helpers.js (the relative require path stays the same).
 */

/** Runs statements one at a time (clear errors; no multi-statement strings). */
async function run(knex, ...statements) {
  for (const statement of statements) await knex.raw(statement);
}

/**
 * Stops the migration when `sql` returns rows. Existing data that doesn't
 * match what the application writes is reported, never guessed at.
 */
async function assertNone(knex, sql, message) {
  const { rows } = await knex.raw(sql);
  if (rows.length) {
    const sample = rows.slice(0, 10).map((row) => Object.values(row).join(' ')).join(', ');
    throw new Error(`${message}: ${sample}`);
  }
}

/** The timestamp conversion assumes stored values are UTC; refuse otherwise. */
async function assertUtcSession(knex) {
  const { rows } = await knex.raw("SELECT current_setting('TimeZone') AS tz");
  if (!['UTC', 'Etc/UTC', 'GMT', 'Etc/GMT', 'Etc/Universal', 'Universal', 'Zulu'].includes(rows[0].tz)) {
    throw new Error(`Session TimeZone is ${rows[0].tz}, not UTC. Confirm how existing timestamps were written first.`);
  }
}

module.exports = { run, assertNone, assertUtcSession };
