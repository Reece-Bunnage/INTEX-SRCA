/**
 * DEMONSTRATION sign-in for the staff prototype. NOT SECURE.
 *
 * A cookie remembers which fictional staff member is "signed in" (chosen on
 * the demo sign-in page or with the role switcher). Anyone can change it.
 *
 * TODO: Connect staff authentication and MFA. Replace this with a
 * server-side session created only after the password and a one-time code
 * are verified (session cookie: HttpOnly, Secure, SameSite=Lax; rotate the id
 * at sign-in; expire after inactivity). Add CSRF protection to every form.
 *
 * TODO: Enforce role permissions on the server. `requireStaff()` below shows
 * where each check belongs; the real version must use the verified session.
 */

const demo = require('../data/office-demo');
const { can, ROLES } = require('./permissions');

const COOKIE = 'srca_demo_staff';
// Field-worker simulation settings live in the browser (see public/js/work/).

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function signIn(res, staffId) {
  res.append('Set-Cookie', `${COOKIE}=${staffId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 12}`);
}

function signOut(res) {
  res.append('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

/** Loads the demo staff member and helpers every staff view uses. */
function loadStaff(req, res, next) {
  const id = readCookie(req, COOKIE);
  const user = id ? demo.getStaff(id) : null;
  req.staffUser = user && user.active ? user : null;
  res.locals.staffUser = req.staffUser;
  res.locals.can = (permission) => can(req.staffUser, permission);
  res.locals.roles = ROLES;
  res.locals.currentPath = req.originalUrl;
  next();
}

/** Sends people who aren't signed in to the demo sign-in page, and blocks pages their role can't use. */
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

module.exports = { loadStaff, requireStaff, signIn, signOut, safeNext, readCookie };
