// Read-only AWS catalog comparison. The expected schema is rebuilt in a new,
// isolated local PostgreSQL cluster, never in the configured application DB.
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Client } = require('pg');
const root = path.resolve(__dirname, '..');
const bin = process.env.VERIFY_PG_BIN || 'C:/Program Files/PostgreSQL/17/bin';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'srca-schema-check-'));
const port = 55439;
const run = (name, args) => execFileSync(path.join(bin, `${name}.exe`), args, { windowsHide: true, stdio: 'ignore' });
const queries = {
  relations: `SELECT c.relname AS name,c.relkind,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f') ORDER BY 1`,
  columns: `SELECT c.relname AS table_name,a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS not_null,pg_get_expr(d.adbin,d.adrelid) AS default_value,a.attidentity AS identity,a.attgenerated AS generated FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f') AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,2`,
  constraints: `SELECT c.relname AS table_name,k.contype AS type,pg_get_constraintdef(k.oid) AS definition,k.convalidated AS validated FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid WHERE k.connamespace='public'::regnamespace ORDER BY 1,2,3`,
  indexes: `SELECT tablename AS table_name,indexname AS name,indexdef AS definition FROM pg_indexes WHERE schemaname='public' ORDER BY 1,2`,
  table_permissions: `SELECT c.relname AS table_name,p.permission,has_table_privilege('srca_app',c.oid,p.permission) AS allowed FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(permission) WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f') ORDER BY 1,2`,
  sequence_permissions: `SELECT c.relname AS name,p.permission,has_sequence_privilege('srca_app',c.oid,p.permission) AS allowed FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN (VALUES ('USAGE'),('SELECT'),('UPDATE')) p(permission) WHERE n.nspname='public' AND c.relkind='S' ORDER BY 1,2`,
  triggers: `SELECT c.relname AS table_name,pg_get_triggerdef(t.oid) AS definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY 1,2`,
  policies: `SELECT tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' ORDER BY 1,2`,
};
async function catalog(client) {
  const out = {};
  await client.query('BEGIN READ ONLY');
  await client.query("SET LOCAL statement_timeout='20s'");
  await client.query('SET LOCAL search_path=public,pg_catalog');
  try { for (const [key, sql] of Object.entries(queries)) out[key] = (await client.query(sql)).rows; }
  finally { await client.query('ROLLBACK'); }
  return out;
}
async function main() {
  let started = false;
  const live = new Client({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true, servername: process.env.DB_SSL_SERVERNAME, ca: fs.readFileSync(process.env.DB_SSL_CA_FILE, 'utf8') } : undefined, connectionTimeoutMillis: 10000 });
  const expected = new Client({ host: '127.0.0.1', port, database: 'postgres', user: 'schema_verifier', connectionTimeoutMillis: 10000 });
  try {
    await live.connect();
    const identity = (await live.query('SELECT current_database() AS database,current_user AS connection_role,version() AS version')).rows[0];
    run('initdb', ['-D', temp, '-U', 'schema_verifier', '-A', 'trust', '--encoding=UTF8', '--no-locale']);
    run('pg_ctl', ['-D', temp, '-l', path.join(temp, 'server.log'), '-o', `-p ${port} -h 127.0.0.1`, '-w', 'start']);
    started = true;
    await expected.connect();
    const combined = process.argv.includes('--combined');
    if (!combined) await expected.query('CREATE ROLE srca_app');
    const files = combined ? ['sql/srca-complete-schema.sql'] : ['sql/test/base-schema.sql', ...fs.readdirSync(path.join(root, 'sql/migrations')).filter(f => f.endsWith('.sql')).sort().map(f => `sql/migrations/${f}`)];
    for (const file of files) await expected.query(fs.readFileSync(path.join(root, file), 'utf8'));
    const actual = await catalog(live);
    const wanted = await catalog(expected);
    const differences = {};
    for (const key of Object.keys(queries)) {
      const a = new Set(actual[key].map(JSON.stringify));
      const w = new Set(wanted[key].map(JSON.stringify));
      differences[key] = { missing_or_different_in_aws: wanted[key].filter(r => !a.has(JSON.stringify(r))), extra_or_different_in_aws: actual[key].filter(r => !w.has(JSON.stringify(r))) };
    }
    const report = { checked_at: new Date().toISOString(), identity, files, scope: 'Catalog metadata only; no application rows read or AWS changes made. Constraint names and column order excluded; definitions compared.', differences, actual, expected: wanted };
    const output = path.join(root, `docs/database/${combined ? 'combined-schema-verification' : 'schema-verification'}.json`);
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ output, identity, counts: Object.fromEntries(Object.keys(queries).map(k => [k, { aws: actual[k].length, expected: wanted[k].length, missing: differences[k].missing_or_different_in_aws.length, extra: differences[k].extra_or_different_in_aws.length }])) }, null, 2));
  } finally {
    await live.end().catch(() => {});
    await expected.end().catch(() => {});
    if (started) run('pg_ctl', ['-D', temp, '-m', 'fast', '-w', 'stop']);
    // Retain the isolated temporary cluster for inspection; never remove a DB path.
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
