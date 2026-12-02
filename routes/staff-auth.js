// DEMONSTRATION staff sign-in: email and any nonempty password.
// Two-factor authentication is disabled for this frontend prototype.
// The TODO integration notes below describe future backend work only.
//
// TODO: Connect staff authentication and MFA:
//   - check the password against a slow hash (scrypt/argon2) on the server
//   - lock the account for 15 minutes after 5 failed attempts
//   - verify TOTP codes (RFC 6238) against the encrypted secret; refuse reuse
//   - store hashed recovery codes; each works once
//   - "remember this phone": a random token, stored hashed, for 30 days
//   - create the session only after both steps succeed

const express = require('express');
const demo = require('../data/office-demo');
const { ROLES } = require('../lib/permissions');
const { loadStaff, signIn, signOut, safeNext } = require('../lib/demo-session');

const router = express.Router();
const PENDING = 'srca_demo_pending';

const clearPending = (res) => res.append('Set-Cookie', `${PENDING}=; Path=/staff; HttpOnly; SameSite=Lax; Max-Age=0`);

const render = (res, view, data = {}) =>
  res.status(data.status || 200).render(`staff/auth/${view}`, { staffMode: 'auth', errors: {}, values: {}, ...data });

const homeFor = (user) => ROLES[user.role].home;

function finishSignIn(res, user, next) {
  signIn(res, user.id);
  clearPending(res);
  // TODO: Record the sign-in in the audit log; update last sign-in time.
  const target = safeNext(next, homeFor(user));
  res.redirect(303, `${target}${target.includes('?') ? '&' : '?'}done=signed-in`);
}

router.use('/staff', loadStaff);

router.get('/staff', (req, res) => res.redirect(302, '/staff/sign-in'));

router.get('/staff/sign-in', (req, res) => {
  if (req.staffUser) return res.redirect(302, homeFor(req.staffUser));
  render(res, 'sign-in', {
    pageTitle: 'Sign in',
    next: req.query.next || '',
    signedOut: req.query.signedOut === '1',
    demoAccounts: demo.listStaff(),
  });
});

router.post('/staff/sign-in', (req, res) => {
  const email = String(req.body.email || '').trim();
  const password = String(req.body.password || '');
  const next = String(req.body.next || '');
  const errors = {};
  if (!email) errors.email = 'Enter your email address.';
  if (!password) errors.password = 'Enter your password.';
  const user = email ? demo.staffByEmail(email) : null;
  if (!errors.email && !errors.password && (!user || !user.active)) {
    // One message for unknown emails and wrong passwords, so the form
    // doesn't reveal who has an account.
    errors.email = 'That email and password don’t match an active staff account.';
  }
  if (Object.keys(errors).length) {
    return render(res, 'sign-in', { status: 422, pageTitle: 'Sign in', errors, values: { email }, next, demoAccounts: demo.listStaff() });
  }
  finishSignIn(res, user, next);
});

// Retained integration TODOs; these steps are not part of demo login.
// TODO: Connect staff authentication and MFA: generate the secret on the server, show its QR code, and save it encrypted only after this code verifies.
// TODO: Connect staff authentication and MFA (verify the code; if
// "remember" is ticked, set a 30-day trusted-device cookie).
// TODO: Connect staff authentication and MFA (save the encrypted secret
// only after this code verifies; generate and hash recovery codes).
// Old bookmarks return to the single-step sign-in page.
router.all(['/staff/sign-in/code', '/staff/sign-in/setup', '/staff/sign-in/finish'], (req, res) => {
  clearPending(res);
  res.redirect(303, '/staff/sign-in');
});

router.post('/staff/sign-out', (req, res) => {
  // TODO: Destroy the server-side session.
  signOut(res);
  res.redirect(303, '/staff/sign-in?signedOut=1');
});

// ------------------------------------------------ Prototype-only controls

router.post('/staff/demo/role', (req, res) => {
  const user = demo.demoStaffForRole(req.body.role);
  if (!user) return res.redirect(303, '/staff/sign-in');
  signIn(res, user.id);
  const next = safeNext(req.body.next, homeFor(user));
  const workPage = next.startsWith('/work');
  const allowed = workPage ? ['field_worker', 'admin'].includes(user.role) : user.role !== 'field_worker';
  const target = allowed ? next.split('?')[0] : homeFor(user);
  res.redirect(303, `${target}?done=role-switched`);
});

router.post('/staff/demo/reset', (req, res) => {
  demo.resetDemo();
  const target = safeNext(req.body.next, '/office').split('?')[0];
  res.redirect(303, `${target}?done=reset`);
});

module.exports = router;
