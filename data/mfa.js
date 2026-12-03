/**
 * Two-step sign-in (staff_mfa, staff_user.mfa_enabled).
 *
 * An administrator turns it on for a staff member. At their next sign-in they
 * scan a QR code with any authenticator app and enter a first code; after
 * that, every sign-in needs a code. Turning it off, or resetting it (a lost
 * phone), deletes the secret.
 */

const db = require('../db/knex');
const totp = require('../lib/totp');
const audit = require('./audit');

/**
 * The secret to show while someone sets up their app. Keeps the same one
 * until they finish, so reloading the page doesn't change the QR code.
 * Returns null once setup is done.
 */
async function setupSecret(staffId) {
  const row = await db('staff_mfa').where({ staff_id: staffId }).first('secret_encrypted', 'confirmed_at');
  if (row && row.confirmed_at) return null;
  if (row) return totp.decryptSecret(row.secret_encrypted, staffId);
  const secret = totp.newSecret();
  await db('staff_mfa').insert({ staff_id: staffId, secret_encrypted: totp.encryptSecret(secret, staffId) }).onConflict('staff_id').ignore();
  // Another tab may have won the race; use whatever is stored.
  const stored = await db('staff_mfa').where({ staff_id: staffId }).first('secret_encrypted');
  return totp.decryptSecret(stored.secret_encrypted, staffId);
}

/** Whether this staff member has finished setting up their app. */
async function isSetUp(staffId) {
  const row = await db('staff_mfa').where({ staff_id: staffId }).first('confirmed_at');
  return Boolean(row && row.confirmed_at);
}

/**
 * Checks a code. During setup the first good code also finishes setup. Each
 * code works once: the row is only updated if no later code was accepted in
 * the meantime. Returns true or false.
 */
async function checkCode(staffId, code) {
  const row = await db('staff_mfa').where({ staff_id: staffId }).first('secret_encrypted', 'confirmed_at', 'last_used_step');
  if (!row) return false;
  const step = totp.verify(totp.decryptSecret(row.secret_encrypted, staffId), code, Number(row.last_used_step));
  if (step === null) return false;
  const changes = { last_used_step: step };
  if (!row.confirmed_at) changes.confirmed_at = db.fn.now();
  const updated = await db('staff_mfa').where({ staff_id: staffId }).where('last_used_step', '<', step).update(changes);
  if (updated && !row.confirmed_at) await audit.log(db, staffId, 'staff', staffId, 'mfa', 'Set up two-step sign-in');
  return updated === 1;
}

/**
 * An administrator turns two-step sign-in on or off, or resets it so the
 * person sets up their app again. Returns the person's name, or null.
 */
async function setMfa(actorId, staffId, action) {
  return db.transaction(async (trx) => {
    const person = await trx('staff_user').where({ staff_id: Number(staffId) }).first('staff_id', 'name');
    if (!person) return null;
    if (action === 'on') {
      await trx('staff_user').where({ staff_id: person.staff_id }).update({ mfa_enabled: true });
      await audit.log(trx, actorId, 'staff', person.staff_id, 'mfa', `Turned on two-step sign-in for ${person.name}`);
    } else {
      if (action === 'off') await trx('staff_user').where({ staff_id: person.staff_id }).update({ mfa_enabled: false });
      await trx('staff_mfa').where({ staff_id: person.staff_id }).delete();
      await audit.log(trx, actorId, 'staff', person.staff_id, 'mfa', action === 'off'
        ? `Turned off two-step sign-in for ${person.name}`
        : `Reset two-step sign-in for ${person.name}; they set up their app again at next sign-in`);
    }
    return person.name;
  });
}

module.exports = { setupSecret, isSetUp, checkCode, setMfa };
