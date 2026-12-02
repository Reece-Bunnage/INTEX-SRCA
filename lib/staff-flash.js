/**
 * One-line confirmations after a staff action. Routes redirect with
 * ?done=<key> and the page shows the matching message (no session needed).
 * demo: true marks changes to data still kept only in memory.
 */

const MESSAGES = {
  'signed-in': { text: 'You’re signed in.' },
  accepted: { text: 'Record accepted. The worker will see “Record accepted”.', demo: true },
  'change-requested': { text: 'Change requested. The worker will see your message.', demo: true },
  corrected: { text: 'Details corrected. This is now a new version of the record.', demo: true },
  'conflict-resolved': { text: 'Conflict resolved.', demo: true },
  'note-added': { text: 'Note added.' },
  'inquiry-updated': { text: 'Changes saved to this message.' },
  'journey-updated': { text: 'Inquiry tracker and next steps updated.' },
  'contact-added': { text: 'Contact added.' },
  'contact-updated': { text: 'Contact details updated.' },
  'contact-deleted': { text: 'Contact and their messages deleted.' },
  'draft-saved': { text: 'Draft saved as a new version.' },
  published: { text: 'Published. The story is now on its Our Work page.' },
  unpublished: { text: 'Taken off the website.' },
  restored: { text: 'Old version restored as a new draft.' },
  'consent-added': { text: 'Consent recorded.' },
  'consent-withdrawn': { text: 'Consent withdrawn. Stories that rely on it are now off the website.' },
  'request-handled': { text: 'Withdrawal request updated, and a reply was added to the email outbox (not sent).', demo: true },
  'photo-withdrawn': { text: 'Photo marked withdrawn (demo). The public site still shows it until the backend exists.', demo: true },
  'staff-added': { text: 'Staff account added. Give them their password in person or by phone; no email is sent.' },
  'staff-updated': { text: 'Staff account updated.' },
  'password-set': { text: 'New password set. They have been signed out everywhere; give them the new password in person or by phone.' },
  'own-password-set': { text: 'Your password was changed. Sign in again with the new password.' },
  'last-admin': { text: 'There must always be at least one active office administrator.', tone: 'danger' },
};

function flashFromQuery(req, res, next) {
  const message = MESSAGES[req.query.done];
  if (message) res.locals.flash = { tone: 'success', ...message };
  next();
}

module.exports = { flashFromQuery };
