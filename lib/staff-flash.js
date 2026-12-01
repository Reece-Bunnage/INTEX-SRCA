/**
 * One-line confirmations after a staff action. Routes redirect with
 * ?done=<key> and the page shows the matching message (no session needed).
 */

const MESSAGES = {
  'signed-in': { text: 'You’re signed in.', demo: false },
  'role-switched': { text: 'Now viewing the prototype as this role.', demo: false },
  reset: { text: 'Demo data reset to the starting examples.', demo: false },
  accepted: { text: 'Record accepted. The worker will see “Record accepted”.' },
  'change-requested': { text: 'Change requested. The worker will see your message.' },
  corrected: { text: 'Details corrected. This is now a new version of the record.' },
  'conflict-resolved': { text: 'Conflict resolved.' },
  'note-added': { text: 'Note added.' },
  'inquiry-updated': { text: 'Changes saved to this message.' },
  'contact-added': { text: 'Contact added.' },
  'contact-updated': { text: 'Contact details updated.' },
  'contact-deleted': { text: 'Contact and their messages deleted.' },
  'draft-saved': { text: 'Draft saved as a new version.' },
  published: { text: 'Published (demo). The public site is not changed in this prototype.' },
  unpublished: { text: 'Taken off the site (demo). The public site is not changed in this prototype.' },
  restored: { text: 'Old version restored as a new draft.' },
  'consent-added': { text: 'Consent recorded.' },
  'consent-withdrawn': { text: 'Consent withdrawn. Stories that rely on it are now off the site (demo).' },
  'request-handled': { text: 'Withdrawal request updated, and a reply was added to the email outbox (not sent).' },
  'photo-withdrawn': { text: 'Photo marked withdrawn (demo). The public site still shows it until the backend exists.' },
  'staff-added': { text: 'Staff account added (demo). No invitation email is sent.' },
  'staff-updated': { text: 'Staff account updated.' },
  'mfa-reset': { text: 'Two-step sign-in reset. They will set it up again next time they sign in (demo).' },
  'last-admin': { text: 'There must always be at least one active office administrator.', tone: 'danger', demo: false },
};

function flashFromQuery(req, res, next) {
  const message = MESSAGES[req.query.done];
  if (message) res.locals.flash = { tone: 'success', ...message };
  next();
}

module.exports = { flashFromQuery };
