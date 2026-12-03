/**
 * The local test database. Require this FIRST in every test file, before
 * ../app, so the app connects to TEST_DATABASE_URL and never to AWS.
 *
 * TEST_DATABASE_URL names a local database whose name ends in "_test", for
 * example postgres://postgres@127.0.0.1:5432/srca_test, as a superuser. The
 * first time a test file runs, this rebuilds that database's public schema
 * from sql/test/base-schema.sql plus every file in sql/migrations, exactly as
 * AWS was built. The app then connects as srca_app, so tests also prove the
 * app has every privilege the migrations grant it.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

require('dotenv').config({ quiet: true });

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) {
  throw new Error('Tests need a local PostgreSQL database. Set TEST_DATABASE_URL (see README.md, "Running the tests").');
}
const parsed = new URL(adminUrl);
if (!/_test$/.test(parsed.pathname.slice(1))) {
  throw new Error('TEST_DATABASE_URL must name a database ending in "_test". Tests wipe it.');
}

// Never let the app see the real database, Google or MFA settings from .env.
for (const key of ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'DB_SSL', 'DB_SSL_CA_FILE', 'DB_SSL_SERVERNAME',
  'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI']) {
  delete process.env[key];
}
// A fixed, test-only key for encrypting MFA secrets.
process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
const APP_PASSWORD = 'srca_app_local_test';
const appUrl = new URL(adminUrl);
appUrl.username = 'srca_app';
appUrl.password = APP_PASSWORD;
process.env.DATABASE_URL = appUrl.toString();

const knex = require('knex');
const { hashPassword } = require('../../lib/staff-password');

const admin = knex({ client: 'pg', connection: adminUrl, pool: { min: 0, max: 2 } });
const ROOT = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** Every password in the test staff accounts. */
const PASSWORD = 'correct horse battery staple';

// Fictional accounts, one per role plus extra field workers (as the
// prototype had). Ids are fixed so tests can name them.
const STAFF = [
  { id: 1, name: 'Grace T.', email: 'grace.t@example.org', role: 'admin', title: 'Office manager', kinds: ['school_payment', 'water_station', 'home_visit', 'business_update'] },
  { id: 2, name: 'Daniel M.', email: 'daniel.m@example.org', role: 'editor', title: 'Programs coordinator', kinds: [] },
  { id: 3, name: 'Esther L.', email: 'esther.l@example.org', role: 'viewer', title: 'Board member', kinds: [] },
  { id: 4, name: 'Joseph R.', email: 'joseph.r@example.org', role: 'field_worker', title: 'Field officer, Honiara', kinds: ['school_payment', 'home_visit'] },
  { id: 5, name: 'Mary A.', email: 'mary.a@example.org', role: 'field_worker', title: 'WASH crew lead', kinds: ['water_station', 'home_visit'] },
  { id: 6, name: 'Samuel K.', email: 'samuel.k@example.org', role: 'field_worker', title: 'Business mentor', kinds: ['business_update'], active: false },
];

let built = false;
let passwordHash;

async function buildSchema() {
  await admin.raw(`DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'srca_app') THEN CREATE ROLE srca_app LOGIN; END IF;
  END $$`);
  await admin.raw(`ALTER ROLE srca_app LOGIN PASSWORD '${APP_PASSWORD}'`);
  await admin.raw('DROP SCHEMA IF EXISTS public CASCADE');
  await admin.raw('CREATE SCHEMA public');
  await admin.raw('GRANT USAGE ON SCHEMA public TO srca_app');
  await admin.raw(read('sql/test/base-schema.sql'));
  // The grants AWS gave srca_app before the migrations (current-live-schema.md).
  await admin.raw(`
    GRANT SELECT, INSERT, UPDATE ON contact, organization TO srca_app;
    GRANT SELECT, INSERT ON inquiry TO srca_app;
    GRANT SELECT ON pillar, support_type TO srca_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO srca_app;
  `);
  // Lookup rows AWS already had; 001 adds the other two pillars.
  await admin('pillar').insert([
    { name: 'Education', description: 'School fees, supplies and mentoring.' },
    { name: 'Job creation', description: 'Local jobs and SR&C-owned businesses.' },
  ]);
  const migrations = fs.readdirSync(path.join(ROOT, 'sql', 'migrations')).filter((file) => file.endsWith('.sql')).sort();
  for (const file of migrations) await admin.raw(read(`sql/migrations/${file}`));
  // 006 grants SELECT only; AWS already had INSERT on the link tables.
  await admin.raw('GRANT INSERT ON inquiry_pillar, inquiry_support TO srca_app');
}

/**
 * Empties every table and adds the test staff accounts, the public site's
 * stories and, with { office: true }, the fictional supporters, consent and
 * stories in test/fixtures/office.js. Call it in before() or beforeEach().
 */
async function resetDatabase({ stories = true, office = false } = {}) {
  sessions.clear();
  if (!built) {
    await buildSchema();
    built = true;
  }
  passwordHash ||= await hashPassword(PASSWORD);
  const tables = [
    'entry_media', 'field_entry', 'staff_session', 'staff_work_assignment', 'audit_event', 'inquiry_journey_event', 'inquiry_note',
    'inquiry_pillar', 'inquiry_support', 'inquiry', 'contact', 'organization', 'site_page_revision',
    'story_revision', 'story', 'consent_record', 'university_application', 'staff_user',
  ];
  // story.published_version refers back to story_revision, so clear it first.
  await admin.raw('UPDATE story SET published_version = NULL');
  await admin.raw(`TRUNCATE ${tables.join(', ')} RESTART IDENTITY CASCADE`);

  const roles = Object.fromEntries((await admin('staff_role').select('role_id', 'role_name')).map((row) => [row.role_name, row.role_id]));
  await admin('staff_user').insert(STAFF.map((person) => ({
    staff_id: person.id, role_id: roles[person.role], name: person.name, email: person.email, title: person.title,
    password_hash: passwordHash, mfa_enabled: false, active: person.active !== false,
  })));
  await admin.raw(`SELECT setval(pg_get_serial_sequence('staff_user', 'staff_id'), ${STAFF.length})`);
  const assignments = STAFF.flatMap((person) => person.kinds.map((kind) => ({ staff_id: person.id, entry_type: kind })));
  await admin('staff_work_assignment').insert(assignments);

  if (stories) await require('../../data/stories').importPublicStories();
  if (office) {
    await require('../fixtures/office').seedOffice(admin);
    await require('../fixtures/work-records').seedWorkRecords(admin);
  }
}

// One signed-in session per role (or staff id) until the next reset.
const ROLE_ACCOUNTS = { admin: 1, editor: 2, viewer: 3, field_worker: 4 };
const sessions = new Map();

/** A Cookie header for a session of the test account with this role or id. */
async function sessionCookie(roleOrId) {
  const staffId = typeof roleOrId === 'number' ? roleOrId : ROLE_ACCOUNTS[roleOrId];
  if (!sessions.has(staffId)) {
    const token = crypto.randomBytes(32).toString('base64url');
    await admin('staff_session').insert({
      token_hash: crypto.createHash('sha256').update(token).digest(),
      staff_id: staffId,
      expires_at: new Date(Date.now() + 60 * 60 * 1000),
    });
    sessions.set(staffId, `srca_session=${token}`);
  }
  return sessions.get(staffId);
}

/** Runs SQL as the superuser, for checks the app itself can't make. */
const query = (sql, bindings) => admin.raw(sql, bindings).then((result) => result.rows);

async function closeDatabase() {
  await admin.destroy();
  await require('../../db/knex').destroy();
}

module.exports = { resetDatabase, closeDatabase, sessionCookie, query, PASSWORD, STAFF };
