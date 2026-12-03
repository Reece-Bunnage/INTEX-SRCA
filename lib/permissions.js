/**
 * Staff roles and what each one may do.
 *
 * The prototype uses this to decide which navigation items and buttons each
 * role sees, and which pages it can open. Hiding a link is NOT access
 * control.
 *
 * TODO: Enforce role permissions on the server. When staff sign-in exists,
 * every office/work route and backend API endpoint must check `can()` against
 * the signed-in user loaded from the session, never against anything the
 * browser sends (such as the prototype's role switcher cookie).
 */

const ROLES = {
  field_worker: {
    label: 'Field worker',
    description: 'Adds work records from a phone. Sees only their own records.',
    home: '/work',
  },
  viewer: {
    label: 'Viewer',
    description: 'Read-only office access. Cannot see receipts or private evidence.',
    home: '/office',
  },
  editor: {
    label: 'Staff editor',
    description: 'Checks reports, manages supporters, edits and publishes stories, records consent.',
    home: '/office',
  },
  admin: {
    label: 'Office administrator',
    description: 'Everything editors can do, plus staff accounts and CSV exports.',
    home: '/office',
  },
};

const PERMISSIONS = {
  'work.use': ['field_worker', 'admin'],
  'office.use': ['viewer', 'editor', 'admin'],
  'records.view': ['viewer', 'editor', 'admin'],
  'records.evidence': ['editor', 'admin'],   // receipts and personal payment details
  'records.review': ['editor', 'admin'],
  'supporters.view': ['viewer', 'editor', 'admin'],
  'supporters.edit': ['editor', 'admin'],
  'supporters.delete': ['admin'],
  'content.view': ['viewer', 'editor', 'admin'],
  'content.edit': ['editor', 'admin'],
  'content.publish': ['editor', 'admin'],
  'content.delete': ['editor', 'admin'],
  'consent.view': ['viewer', 'editor', 'admin'],
  'consent.edit': ['editor', 'admin'],
  'staff.manage': ['admin'],
  'exports.csv': ['admin'],
};

const roleLabel = (role) => ROLES[role]?.label || role;

/** True if this (active) staff member's role allows the permission. */
function can(user, permission) {
  if (!user || !user.active) return false;
  const allowed = PERMISSIONS[permission];
  if (!allowed) throw new Error(`Unknown permission: ${permission}`);
  return allowed.includes(user.role);
}

module.exports = { ROLES, PERMISSIONS, roleLabel, can };
