/**
 * Authenticator-app codes (TOTP, RFC 6238: HMAC-SHA1, 6 digits, 30 seconds),
 * the otpauth:// link a QR code carries, and encryption of the secrets at
 * rest (AES-256-GCM with MFA_ENCRYPTION_KEY, a base64 32-byte key).
 *
 * Any standard authenticator app works: Google or Microsoft Authenticator,
 * Authy, 1Password, Bitwarden, Apple Passwords and others.
 */

const crypto = require('node:crypto');

const STEP_MS = 30 * 1000;
const DIGITS = 6;
const ISSUER = 'SR&C Staff';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** A new random 160-bit secret. */
const newSecret = () => crypto.randomBytes(20);

function base32(buffer) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** The secret as people type it into an app by hand, in groups of four. */
const displayKey = (secret) => base32(secret).match(/.{1,4}/g).join(' ');

/** The link the QR code holds. The label shows in the app's list of accounts. */
function otpauthUrl(secret, accountName) {
  const label = encodeURIComponent(`${ISSUER}:${accountName}`);
  const params = new URLSearchParams({ secret: base32(secret), issuer: ISSUER, algorithm: 'SHA1', digits: String(DIGITS), period: '30' });
  return `otpauth://totp/${label}?${params}`;
}

function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', secret).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const number = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(number).padStart(DIGITS, '0');
}

const currentStep = (now = Date.now()) => Math.floor(now / STEP_MS);

/** The code an app shows right now (used by tests). */
const currentCode = (secret, now = Date.now()) => codeAt(secret, currentStep(now));

/** Digits only: people often type "123 456". */
const cleanCode = (value) => String(value || '').replace(/[\s-]/g, '').slice(0, 12);

/**
 * Checks a code, allowing one step either side for a phone clock that's a
 * little off. Codes from lastUsedStep or earlier are refused, so each code
 * works once. Returns the matching step, or null.
 */
function verify(secret, code, lastUsedStep = 0, now = Date.now()) {
  const typed = cleanCode(code);
  if (!/^\d{6}$/.test(typed)) return null;
  const step = currentStep(now);
  for (const candidate of [step - 1, step, step + 1]) {
    if (candidate <= lastUsedStep) continue;
    if (crypto.timingSafeEqual(Buffer.from(codeAt(secret, candidate)), Buffer.from(typed))) return candidate;
  }
  return null;
}

// --------------------------------------------------------------- Encryption

function encryptionKey() {
  const key = Buffer.from(process.env.MFA_ENCRYPTION_KEY || '', 'base64');
  if (key.length !== 32) throw new Error('MFA_ENCRYPTION_KEY must be set to a base64-encoded 32-byte key to use two-step sign-in.');
  return key;
}

const isConfigured = () => Buffer.from(process.env.MFA_ENCRYPTION_KEY || '', 'base64').length === 32;

/** Encrypts a secret for one staff member; the id is bound in, so rows can't be swapped. */
function encryptSecret(secret, staffId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(`staff:${staffId}`));
  const body = Buffer.concat([cipher.update(secret), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), body].map((part) => (typeof part === 'string' ? part : part.toString('base64url'))).join('.');
}

function decryptSecret(encoded, staffId) {
  const [version, iv, tag, body] = String(encoded).split('.');
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('Unreadable MFA secret.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(`staff:${staffId}`));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]);
}

/** A key for signing short-lived cookies, derived from the same secret key. */
const signingKey = (purpose) => Buffer.from(crypto.hkdfSync('sha256', encryptionKey(), Buffer.alloc(0), `srca:${purpose}`, 32));

module.exports = {
  newSecret, base32, displayKey, otpauthUrl, currentCode, currentStep, cleanCode, verify,
  isConfigured, encryptSecret, decryptSecret, signingKey,
};
