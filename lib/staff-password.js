// Passwords are encoded with parameters and a random salt so hashes can be
// verified without storing plaintext credentials.
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const N = 16384;
const r = 8;
const p = 1;
const keyLength = 64;
// The shortest password staff may set. Passwords are hashed, so this can be
// raised later without affecting existing accounts until they change theirs.
const MIN_LENGTH = 8;

async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_LENGTH || Buffer.byteLength(password) > 1024) {
    throw new Error(`Password must be at least ${MIN_LENGTH} characters and at most 1024 bytes.`);
  }
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, keyLength, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

async function verifyPassword(password, encoded) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 1024 || typeof encoded !== 'string') return false;
  const parts = encoded.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt' || parts[1] !== String(N) || parts[2] !== String(r) || parts[3] !== String(p)) return false;
  if (!/^[A-Za-z0-9_-]{22}$/.test(parts[4]) || !/^[A-Za-z0-9_-]{86}$/.test(parts[5])) return false;
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  if (salt.length !== 16 || expected.length !== keyLength) return false;
  const actual = await scrypt(password, salt, keyLength, { N, r, p });
  return crypto.timingSafeEqual(actual, expected);
}

module.exports = { MIN_LENGTH, hashPassword, verifyPassword };
