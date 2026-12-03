// Staff sign-in and sign-out. Passwords are checked against scrypt hashes in
// staff_user; a session is kept in staff_session (lib/staff-session.js).
// Staff whose email is a Google account can also sign in with Google
// (lib/google-sign-in.js), which never creates an account.
//
// Two-step sign-in (data/mfa.js): when an administrator has turned it on for
// someone, the password or Google step only earns a short pending cookie.
// The session starts after they enter a code from their authenticator app,
// setting the app up first if they haven't yet.

const express = require('express');
const QRCode = require('qrcode');
const staff = require('../data/staff');
const mfa = require('../data/mfa');
const totp = require('../lib/totp');
const { ROLES } = require('../lib/permissions');
const { loadStaff, signIn, signOut, safeNext, readCookie, setPending, readPending, clearPending } = require('../lib/staff-session');
const googleSignIn = require('../lib/google-sign-in');

const router = express.Router();

const render = (res, view, data = {}) =>
  res.status(data.status || 200).render(`staff/auth/${view}`, { staffMode: 'auth', errors: {}, values: {}, googleSignIn: googleSignIn.isConfigured(), ...data });

const homeFor = (user) => ROLES[user.role].home;

// Slows down guessing: 5 wrong passwords for one email address, or 5 wrong
// codes for one account, lock it for 15 minutes. Kept in memory, so it
// resets when the server restarts.
const FAILURE_LIMIT = 5;
const LOCK_MS = 15 * 60 * 1000;
const failures = new Map();

function lockedUntil(key) {
  const entry = failures.get(key);
  if (!entry) return null;
  if (entry.until && entry.until > Date.now()) return entry.until;
  if (entry.until) failures.delete(key);
  return null;
}

function recordFailure(key) {
  const entry = failures.get(key) || { count: 0, until: null };
  entry.count += 1;
  if (entry.count >= FAILURE_LIMIT) Object.assign(entry, { count: 0, until: Date.now() + LOCK_MS });
  failures.set(key, entry);
}

async function startSession(req, res, user, next) {
  await signIn(req, res, user.id);
  const target = safeNext(next, homeFor(user));
  res.redirect(303, `${target}${target.includes('?') ? '&' : '?'}done=signed-in`);
}

/** After a good password or Google sign-in: ask for a code, or sign in. */
async function passedFirstStep(req, res, user, next) {
  if (!user.mfaEnabled) return startSession(req, res, user, next);
  if (!totp.isConfigured()) throw new Error('Two-step sign-in is on for a staff member, but MFA_ENCRYPTION_KEY is not set.');
  setPending(req, res, user.id, next);
  res.redirect(303, '/staff/sign-in/code');
}

router.use('/staff', loadStaff);

router.get('/staff', (req, res) => res.redirect(302, '/staff/sign-in'));

router.get('/staff/sign-in', (req, res) => {
  if (req.staffUser) return res.redirect(302, homeFor(req.staffUser));
  // Coming back here abandons a half-finished two-step sign-in.
  if (readCookie(req, 'srca_pending')) clearPending(req, res);
  render(res, 'sign-in', { pageTitle: 'Sign in', next: req.query.next || '', signedOut: req.query.signedOut === '1' });
});

router.post('/staff/sign-in', async (req, res) => {
  const email = String(req.body.email || '').trim().slice(0, 254);
  const password = String(req.body.password || '').slice(0, 1024);
  const next = String(req.body.next || '');
  const key = `email:${email.toLowerCase()}`;
  const errors = {};
  if (!email) errors.email = 'Enter your email address.';
  if (!password) errors.password = 'Enter your password.';

  let user = null;
  if (!Object.keys(errors).length) {
    if (lockedUntil(key)) {
      errors.email = 'Too many attempts. Wait 15 minutes, then try again, or ask the office administrator to reset your password.';
    } else {
      user = await staff.verifyCredentials(email, password);
      // One message for unknown emails and wrong passwords, so the form
      // doesn't reveal who has an account.
      if (!user) {
        recordFailure(key);
        errors.email = 'That email and password don’t match an active staff account.';
      }
    }
  }
  if (Object.keys(errors).length) {
    return render(res, 'sign-in', { status: 422, pageTitle: 'Sign in', errors, values: { email }, next });
  }

  failures.delete(key);
  await passedFirstStep(req, res, user, next);
});

// Sign in with Google: the email Google verifies must belong to an active
// staff account.
router.get('/staff/sign-in/google', (req, res) => {
  if (!googleSignIn.isConfigured()) return res.redirect(303, '/staff/sign-in');
  if (req.staffUser) return res.redirect(302, homeFor(req.staffUser));
  googleSignIn.start(req, res, req.query.next);
});

router.get(googleSignIn.CALLBACK_PATH, async (req, res) => {
  if (!googleSignIn.isConfigured()) return res.redirect(303, '/staff/sign-in');
  const result = await googleSignIn.finish(req, res, readCookie);
  const next = result ? result.next || '' : '';
  const refuse = (message) => render(res, 'sign-in', { status: 422, pageTitle: 'Sign in', errors: { google: message }, errorAnchors: { google: '#google-sign-in' }, next });
  if (!result) return refuse('Google sign-in didn’t work. Try again, or sign in with your email and password.');
  if (result.cancelled) return refuse('Google sign-in was cancelled. Try again, or sign in with your email and password.');

  const user = await staff.staffByEmail(result.email);
  if (!user || !user.active || !ROLES[user.role]) {
    return refuse(`The Google account ${result.email} isn’t linked to an active staff account. Sign in with your email and password, or ask the office administrator to add this email.`);
  }
  await passedFirstStep(req, res, user, next);
});

// ------------------------------------------------------ Two-step sign-in

/** The staff member partway through signing in, or null (and the cookie cleared). */
async function pendingUser(req, res) {
  const pending = readPending(req);
  const user = pending && await staff.getStaff(pending.staffId);
  if (!user || !user.active || !ROLES[user.role] || !user.mfaEnabled) {
    clearPending(req, res);
    return null;
  }
  return { user, next: pending.next };
}

/** The code page, or the set-up page (QR code and key) the first time. */
async function renderCodePage(res, user, data = {}) {
  const secret = user.mfaSetUp ? null : await mfa.setupSecret(user.id);
  if (!secret) return render(res, 'mfa-code', { pageTitle: 'Enter your code', ...data });
  const qrSvg = await QRCode.toString(totp.otpauthUrl(secret, user.email), { type: 'svg', margin: 2, errorCorrectionLevel: 'M', width: 220 });
  render(res, 'mfa-setup', { pageTitle: 'Set up two-step sign-in', qrSvg, setupKey: totp.displayKey(secret), ...data });
}

router.get('/staff/sign-in/code', async (req, res) => {
  const pending = await pendingUser(req, res);
  if (!pending) return res.redirect(303, '/staff/sign-in');
  await renderCodePage(res, pending.user);
});

router.post('/staff/sign-in/code', async (req, res) => {
  const pending = await pendingUser(req, res);
  if (!pending) return res.redirect(303, '/staff/sign-in');
  const { user, next } = pending;
  const key = `code:${user.id}`;
  const code = totp.cleanCode(req.body.code);
  let error = null;
  if (lockedUntil(key)) error = 'Too many wrong codes. Wait 15 minutes, then sign in again.';
  else if (!code) error = 'Enter the 6-digit code from your authenticator app.';
  else if (!/^\d{6}$/.test(code)) error = 'Enter the 6-digit code, numbers only.';
  else if (!await mfa.checkCode(user.id, code)) {
    recordFailure(key);
    error = 'That code didn’t work. Codes change every 30 seconds: enter the one your app shows now.';
  }
  if (error) return renderCodePage(res, user, { status: 422, errors: { code: error } });

  failures.delete(key);
  clearPending(req, res);
  await startSession(req, res, user, next);
});

router.post('/staff/sign-out', async (req, res) => {
  await signOut(req, res);
  res.redirect(303, '/staff/sign-in?signedOut=1');
});

// Old bookmarks from the two-step prototype return to the sign-in page.
router.all(['/staff/sign-in/setup', '/staff/sign-in/finish'], (req, res) => {
  res.redirect(303, '/staff/sign-in');
});

module.exports = router;
