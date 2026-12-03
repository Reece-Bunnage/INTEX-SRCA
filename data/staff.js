/**
 * Staff accounts (staff_user, staff_role, staff_work_assignment).
 *
 * Passwords are stored only as scrypt hashes (lib/staff-password.js). Every
 * function returns plain objects in the shape the office views use:
 *   { id, name, email, role, roleLabel, title, active, assignedKinds,
 *     lastSignIn, lastPhoneContact, createdAt, mfaEnabled, mfaSetUp }
 *
 * The in-memory withdrawal requests look staff up
 * synchronously, so this module also keeps a small directory of names,
 * refreshed on every staff page request (see lib/staff-session.js).
 */

const db = require('../db/knex');
const { ROLES, roleLabel } = require('../lib/permissions');
const { MIN_LENGTH, hashPassword, verifyPassword } = require('../lib/staff-password');
const audit = require('./audit');

const RECORD_KINDS = ['school_payment', 'water_station', 'home_visit', 'business_update'];
const MIN_PASSWORD = MIN_LENGTH;

let directory = new Map();

function toStaff(row, kinds = []) {
  return {
    id: row.staff_id,
    name: row.name,
    email: row.email,
    role: row.role_name,
    roleLabel: roleLabel(row.role_name),
    title: row.title || '',
    active: row.active,
    assignedKinds: kinds,
    createdAt: row.created_at,
    lastSignIn: row.last_sign_in_at,
    lastPhoneContact: row.last_phone_contact_at,
    // Two-step sign-in: required at sign-in, and whether their app is set up.
    mfaEnabled: row.mfa_enabled,
    mfaSetUp: Boolean(row.mfa_confirmed_at),
  };
}

const baseQuery = (knex = db) => knex('staff_user as s')
  .join('staff_role as r', 'r.role_id', 's.role_id')
  .leftJoin('staff_mfa as m', 'm.staff_id', 's.staff_id')
  .select('s.staff_id', 's.name', 's.email', 's.title', 's.active', 's.created_at', 's.last_sign_in_at', 's.last_phone_contact_at', 'r.role_name',
    's.mfa_enabled', 'm.confirmed_at as mfa_confirmed_at');

async function kindsFor(ids, knex = db) {
  const rows = ids.length ? await knex('staff_work_assignment').whereIn('staff_id', ids).select('staff_id', 'entry_type') : [];
  const kinds = new Map(ids.map((id) => [id, []]));
  for (const row of rows) kinds.get(row.staff_id).push(row.entry_type);
  for (const list of kinds.values()) list.sort((a, b) => RECORD_KINDS.indexOf(a) - RECORD_KINDS.indexOf(b));
  return kinds;
}

async function withKinds(rows, knex = db) {
  const kinds = await kindsFor(rows.map((row) => row.staff_id), knex);
  return rows.map((row) => toStaff(row, kinds.get(row.staff_id)));
}

/** Everyone, active first, then by name. Also refreshes the name directory. */
async function listStaff() {
  const people = await withKinds(await baseQuery().orderBy([{ column: 's.active', order: 'desc' }, { column: 's.name' }]));
  directory = new Map(people.map((person) => [person.id, person]));
  return people;
}

async function getStaff(id) {
  if (!Number.isSafeInteger(Number(id))) return null;
  const row = await baseQuery().where('s.staff_id', Number(id)).first();
  return row ? (await withKinds([row]))[0] : null;
}

async function staffByEmail(email) {
  const row = await baseQuery().whereRaw('lower(s.email) = lower(?)', [String(email).trim()]).first();
  return row ? (await withKinds([row]))[0] : null;
}

/** The last-known copy of a staff member, for code that can't wait on the database. */
const cachedStaff = (id) => directory.get(Number(id)) || null;

/** Active staff who can own an inquiry (editors and administrators). */
async function reviewers() {
  return (await listStaff()).filter((person) => person.active && ['editor', 'admin'].includes(person.role));
}

// Checked against when an email has no account, so a wrong email takes as
// long as a wrong password and the form doesn't reveal who has an account.
let dummyHash;

/** The active staff member with this email and password, or null. */
async function verifyCredentials(email, password) {
  const row = await db('staff_user as s')
    .join('staff_role as r', 'r.role_id', 's.role_id')
    .whereRaw('lower(s.email) = lower(?)', [String(email).trim()])
    .first('s.staff_id', 's.password_hash', 's.active', 'r.role_name');
  dummyHash ||= await hashPassword('not-a-real-password-for-timing');
  const matches = await verifyPassword(password, row ? row.password_hash : dummyHash);
  if (!row || !matches || !row.active || !ROLES[row.role_name]) return null;
  return getStaff(row.staff_id);
}

const passwordProblem = (password) =>
  typeof password !== 'string' || password.length < MIN_PASSWORD
    ? `Use at least ${MIN_PASSWORD} characters.`
    : Buffer.byteLength(password) > 1024 ? 'Use a shorter password.' : null;

async function roleId(knex, role) {
  const row = await knex('staff_role').where({ role_name: role }).first('role_id');
  if (!row) throw new Error(`The staff_role table has no "${role}" role. Run sql/migrations/007_office_on_database.sql.`);
  return row.role_id;
}

/** Adds an account with a password the administrator gives the person. */
async function addStaff(actorId, { name, email, role, title, assignedKinds = [], password }) {
  const passwordHash = await hashPassword(password);
  return db.transaction(async (trx) => {
    const [row] = await trx('staff_user').insert({
      role_id: await roleId(trx, role), name, email: email.trim(), title: title || null,
      password_hash: passwordHash, mfa_enabled: false, active: true,
    }).returning('staff_id');
    const kinds = assignedKinds.filter((kind) => RECORD_KINDS.includes(kind));
    if (kinds.length) await trx('staff_work_assignment').insert(kinds.map((kind) => ({ staff_id: row.staff_id, entry_type: kind })));
    await audit.log(trx, actorId, 'staff', row.staff_id, 'added', `Added ${name} as ${roleLabel(role)}`);
    return row.staff_id;
  });
}

/**
 * Role, active flag and assigned work. Refuses to demote or deactivate the
 * last active administrator. Returns { person } or { error }.
 */
async function updateStaff(actorId, id, changes) {
  return db.transaction(async (trx) => {
    // Lock every admin row so two administrators demoting each other at the
    // same moment can't both succeed.
    const admins = await trx('staff_user as s').join('staff_role as r', 'r.role_id', 's.role_id')
      .where({ 'r.role_name': 'admin', 's.active': true }).forUpdate('s').select('s.staff_id');
    const row = await baseQuery(trx).where('s.staff_id', Number(id)).first();
    if (!row) return { error: 'not-found' };
    const person = (await withKinds([row], trx))[0];
    const losingAdmin = person.role === 'admin' && person.active && ((changes.role && changes.role !== 'admin') || changes.active === false);
    if (losingAdmin && !admins.some((admin) => admin.staff_id !== person.id)) return { error: 'last-admin' };

    const update = {};
    if (changes.role && changes.role !== person.role) {
      update.role_id = await roleId(trx, changes.role);
      await audit.log(trx, actorId, 'staff', person.id, 'role', `Changed ${person.name}’s role to ${roleLabel(changes.role)}`);
    }
    if (changes.active !== undefined && changes.active !== person.active) {
      update.active = changes.active;
      await audit.log(trx, actorId, 'staff', person.id, changes.active ? 'reactivated' : 'deactivated', `${changes.active ? 'Reactivated' : 'Deactivated'} ${person.name}’s account`);
      // A deactivated account is signed out everywhere at once.
      if (!changes.active) await trx('staff_session').where({ staff_id: person.id }).delete();
    }
    if (Object.keys(update).length) await trx('staff_user').where({ staff_id: person.id }).update(update);
    if (changes.assignedKinds) {
      await trx('staff_work_assignment').where({ staff_id: person.id }).delete();
      const kinds = changes.assignedKinds.filter((kind) => RECORD_KINDS.includes(kind));
      if (kinds.length) await trx('staff_work_assignment').insert(kinds.map((kind) => ({ staff_id: person.id, entry_type: kind })));
      await audit.log(trx, actorId, 'staff', person.id, 'work', `Updated ${person.name}’s assigned work`);
    }
    return { person };
  });
}

/** Sets a new password (by an administrator) and signs the person out everywhere. */
async function setPassword(actorId, id, password) {
  const passwordHash = await hashPassword(password);
  return db.transaction(async (trx) => {
    const person = await trx('staff_user').where({ staff_id: Number(id) }).first('staff_id', 'name');
    if (!person) return false;
    await trx('staff_user').where({ staff_id: person.staff_id }).update({ password_hash: passwordHash });
    await trx('staff_session').where({ staff_id: person.staff_id }).delete();
    await audit.log(trx, actorId, 'staff', person.staff_id, 'password', `Set a new password for ${person.name}`);
    return true;
  });
}

const recordSignIn = (id) => db('staff_user').where({ staff_id: id }).update({ last_sign_in_at: db.fn.now() });
const recordPhoneContact = (id) => db('staff_user').where({ staff_id: id }).update({ last_phone_contact_at: db.fn.now() });

module.exports = {
  RECORD_KINDS, MIN_PASSWORD, passwordProblem,
  listStaff, getStaff, staffByEmail, cachedStaff, reviewers, verifyCredentials,
  addStaff, updateStaff, setPassword, recordSignIn, recordPhoneContact,
};
