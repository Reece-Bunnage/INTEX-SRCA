/**
 * Staff sign-in sessions (staff_session).
 *
 * The browser holds a random token in an HttpOnly cookie; the database holds
 * only its SHA-256 hash, so a copy of the table can't be used to sign in.
 * A session ends after 12 hours, after 2 hours without use, at sign-out, or
 * when an administrator deactivates the account or sets a new password.
 *
 * Staff with two-step sign-in on get a session only after their code is
 * checked (routes/staff-auth.js); until then they hold a pending cookie.
 *
 * Every office and field-work route checks the signed-in user's role on the
 * server with requireStaff(permission).
 */

const crypto = require('node:crypto');
const db = require('../db/knex');
const staff = require('../data/staff');
const { can, ROLES } = require('./permissions');
const totp = require('./totp');

const COOKIE = 'srca_session';
const MAX_AGE_SECONDS = 12 * 60 * 60;
const IDLE_MS = 2 * 60 * 60 * 1000;
const TOUCH_EVERY_MS = 5 * 60 * 1000;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest();

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

// Secure cookies only travel over HTTPS. Behind a load balancer that ends
// HTTPS, the original protocol arrives in X-Forwarded-Proto.
const isHttps = (req) => req.secure || req.get('x-forwarded-proto') === 'https';

function setCookie(req, res, value, maxAge) {
  res.append('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`);
}

/** Starts a new session for this staff member, ending the browser's old one. */
async function signIn(req, res, staffId) {
  const old = readCookie(req, COOKIE);
  if (old) await db('staff_session').where({ token_hash: hashToken(old) }).delete();
  const token = crypto.randomBytes(32).toString('base64url');
  await db('staff_session').insert({
    token_hash: hashToken(token),
    staff_id: staffId,
    expires_at: new Date(Date.now() + MAX_AGE_SECONDS * 1000),
  });
  await staff.recordSignIn(staffId);
  setCookie(req, res, token, MAX_AGE_SECONDS);
}

// Between the first step of signing in (password or Google) and the code
// from an authenticator app, the browser holds a short signed cookie naming
// the staff member. It is not a session: it only opens the code page.
const PENDING = 'srca_pending';
const PENDING_MAX_AGE = 10 * 60;
const sign = (payload) => crypto.createHmac('sha256', totp.signingKey('pending-sign-in')).update(payload).digest('base64url');

function setPending(req, res, staffId, next) {
  const payload = Buffer.from(JSON.stringify({ s: staffId, n: String(next || '').slice(0, 500), e: Date.now() + PENDING_MAX_AGE * 1000 })).toString('base64url');
  res.append('Set-Cookie', `${PENDING}=${payload}.${sign(payload)}; Path=/staff/sign-in; HttpOnly; SameSite=Lax; Max-Age=${PENDING_MAX_AGE}${isHttps(req) ? '; Secure' : ''}`);
}

/** { staffId, next } from a valid, unexpired pending cookie, or null. */
function readPending(req) {
  const [payload, mac] = String(readCookie(req, PENDING) || '').split('.');
  if (!payload || !mac || !totp.isConfigured()) return null;
  const expected = Buffer.from(sign(payload));
  if (expected.length !== Buffer.byteLength(mac) || !crypto.timingSafeEqual(expected, Buffer.from(mac))) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number.isSafeInteger(value.s) && value.e > Date.now() ? { staffId: value.s, next: value.n || '' } : null;
  } catch {
    return null;
  }
}

function clearPending(req, res) {
  res.append('Set-Cookie', `${PENDING}=; Path=/staff/sign-in; HttpOnly; SameSite=Lax; Max-Age=0${isHttps(req) ? '; Secure' : ''}`);
}

async function signOut(req, res) {
  const token = readCookie(req, COOKIE);
  if (token) await db('staff_session').where({ token_hash: hashToken(token) }).delete();
  setCookie(req, res, '', 0);
}

async function userFromSession(req) {
  const token = readCookie(req, COOKIE);
  if (!token || token.length > 100) return null;
  const tokenHash = hashToken(token);
  const session = await db('staff_session').where({ token_hash: tokenHash }).first('staff_id', 'expires_at', 'last_seen_at');
  if (!session) return null;
  const lastSeen = Date.parse(session.last_seen_at);
  if (Date.parse(session.expires_at) <= Date.now() || Date.now() - lastSeen > IDLE_MS) {
    await db('staff_session').where({ token_hash: tokenHash }).delete();
    return null;
  }
  if (Date.now() - lastSeen > TOUCH_EVERY_MS) {
    await db('staff_session').where({ token_hash: tokenHash }).update({ last_seen_at: db.fn.now() });
  }
  const user = await staff.getStaff(session.staff_id);
  return user && user.active && ROLES[user.role] ? user : null;
}

/** Loads the signed-in staff member (or null) and helpers every staff view uses. */
async function loadStaff(req, res, next) {
  if (req.staffUser === undefined) {
    req.staffUser = await userFromSession(req);
    // Refresh names for the remaining office previews.
    if (req.staffUser) await staff.listStaff();
  }
  res.locals.staffUser = req.staffUser;
  res.locals.can = (permission) => can(req.staffUser, permission);
  res.locals.roles = ROLES;
  res.locals.currentPath = req.originalUrl;
  next();
}

/** Sends people who aren't signed in to sign in, and blocks pages their role can't use. */
function requireStaff(permission) {
  return (req, res, next) => {
    if (!req.staffUser) return res.redirect(303, `/staff/sign-in?next=${encodeURIComponent(req.originalUrl)}`);
    if (permission && !can(req.staffUser, permission)) {
      return res.status(403).render('staff/no-access', { pageTitle: 'Not available for your role', permission });
    }
    next();
  };
}

/** Only allow redirects to staff pages on this site. */
const safeNext = (value, fallback) =>
  typeof value === 'string' && /^\/(office|work)(\/|$|\?)/.test(value) ? value : fallback;

module.exports = { loadStaff, requireStaff, signIn, signOut, safeNext, readCookie, setPending, readPending, clearPending };
