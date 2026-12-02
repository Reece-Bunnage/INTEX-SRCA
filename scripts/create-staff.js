/**
 * Adds a staff account to the database in .env. Use it once for the first
 * office administrator; after that, administrators add staff in the office
 * (Staff accounts).
 *
 *   npm run staff:create -- --name "Grace T." --email grace@example.org --role admin
 *
 * Roles: admin, editor, viewer, field_worker. Field workers also need
 * --work school_payment,home_visit (any of school_payment, water_station,
 * home_visit, business_update).
 *
 * The password is typed at a hidden prompt (or read from STAFF_PASSWORD) and
 * stored only as a scrypt hash. Needs sql/migrations/007 to have been run.
 */

require('dotenv').config({ quiet: true });
const readline = require('node:readline');
const { parseArgs } = require('node:util');
const { ROLES } = require('../lib/permissions');

const { values } = parseArgs({
  options: {
    name: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string' },
    title: { type: 'string' },
    work: { type: 'string' },
  },
});

function fail(message) {
  console.error(message);
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (text) => { if (text.includes(question)) rl.output.write(text); };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  if (!values.name || !values.email || !values.role) fail('Give --name, --email and --role (admin, editor, viewer or field_worker).');
  if (!ROLES[values.role]) fail(`Unknown role "${values.role}". Use one of: ${Object.keys(ROLES).join(', ')}.`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) fail('That email address doesn’t look right.');

  const staff = require('../data/staff');
  const assignedKinds = (values.work || '').split(',').map((kind) => kind.trim()).filter(Boolean);
  const unknown = assignedKinds.filter((kind) => !staff.RECORD_KINDS.includes(kind));
  if (unknown.length) fail(`Unknown kind of work: ${unknown.join(', ')}.`);
  if (values.role === 'field_worker' && !assignedKinds.length) fail('A field worker needs --work with at least one kind of work.');
  if (await staff.staffByEmail(values.email)) fail('Someone already has an account with that email.');

  const password = process.env.STAFF_PASSWORD || await askHidden(`Password (at least ${staff.MIN_PASSWORD} characters): `);
  const problem = staff.passwordProblem(password);
  if (problem) fail(problem);

  const id = await staff.addStaff(null, { name: values.name, email: values.email, role: values.role, title: values.title, assignedKinds, password });
  console.log(`Added ${values.name} (${ROLES[values.role].label}), staff id ${id}. They can sign in at /staff/sign-in.`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => require('../db/knex').destroy());
