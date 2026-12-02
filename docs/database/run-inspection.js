/**
 * Runs inspect-live-schema.sql with the app's own connection settings
 * (.env via db/knex.js), so no psql setup or connection string is needed.
 *
 *   node docs/database/run-inspection.js > inspect-output.txt
 *
 * Read-only: the SQL runs inside BEGIN TRANSACTION READ ONLY ... ROLLBACK.
 * Prints no credentials and no personal data. Requires whatever access the
 * app needs (for example an open tunnel if DB_HOST is 127.0.0.1) and a local
 * copy of the file DB_SSL_CA_FILE names (Amazon's RDS global-bundle.pem).
 */
const fs = require('node:fs');
const path = require('node:path');

const repo = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(repo, '.env'), quiet: true });

const sql = fs.readFileSync(path.join(__dirname, 'inspect-live-schema.sql'), 'utf8')
  .split('\n')
  .map((line) => (line.startsWith('\\echo ') ? `SELECT ${line.slice(6)} AS section;` : line))
  .join('\n');

const format = (value) => {
  if (value === null) return '∅';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

(async () => {
  const knex = require(path.join(repo, 'db', 'knex.js'));
  const { Client } = require('pg');
  const client = new Client({ ...knex.client.config.connection, connectionTimeoutMillis: 15000 });
  await knex.destroy();
  try {
    await client.connect();
    for (const result of [].concat(await client.query(sql))) {
      if (!result.fields?.length) continue;
      if (result.fields.length === 1 && result.fields[0].name === 'section') {
        console.log(`\n${result.rows[0].section}`);
        continue;
      }
      console.log(result.fields.map((field) => field.name).join(' | '));
      for (const row of result.rows) console.log(Object.values(row).map(format).join(' | '));
      console.log(`(${result.rows.length} rows)`);
    }
  } catch (error) {
    console.error(`Inspection failed: ${error.code || ''} ${error.message}`);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
})();
