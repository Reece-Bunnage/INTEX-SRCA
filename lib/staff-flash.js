/**
 * One-line confirmations after a staff action. Routes redirect with
 * ?done=<key> and the page shows the matching message (no session needed).
 * demo: true marks changes to data still kept only in memory.
 */

const MESSAGES = {
  'signed-in': { text: 'You’re signed in.' },
  accepted: { text: 'Report approved. The worker will be told.' },
  'change-requested': { text: 'Sent back to the worker with your note.' },
  corrected: { text: 'Your fix was saved.' },
  'conflict-resolved': { text: 'Saved. The report now has one copy.' },
  'note-added': { text: 'Note added.' },
  replied: { text: 'Marked as replied. It is now in “My messages” (unless someone else was already looking after it).' },
  'inquiry-updated': { text: 'Saved.' },
  'journey-updated': { text: 'Inquiry tracker and next steps updated.' },
  'contact-added': { text: 'Contact added.' },
  'contact-updated': { text: 'Contact details updated.' },
  'contact-deleted': { text: 'Contact and their messages deleted.' },
  'record-deleted': { text: 'Report deleted. Its photos were erased.' },
  'draft-saved': { text: 'Draft saved as a new version.' },
  published: { text: 'Published. The story is now on its Our Work page.' },
  unpublished: { text: 'Taken off the website.' },
  restored: { text: 'Old version restored as a new draft.' },
  'consent-added': { text: 'Saved. They are now on the list of people who said yes.' },
  'consent-linked': { text: 'Consent recorded and linked to this story (saved as a new version).' },
  'story-deleted': { text: 'Story deleted. It is off the website and out of this list.' },
  'consent-withdrawn': { text: 'Permission taken back. Stories that used it are now off the website.' },
  'request-handled': { text: 'Done. Now use the Email button to let the person know.', demo: true },
  'photo-withdrawn': { text: 'Photo removed from public pages and image delivery.' },
  'photo-restored': { text: 'Photo put back on the site.' },
  'photo-saved': { text: 'Photo details saved.' },
  'score-saved': { text: 'Score saved. It is now on the Scored teams list.' },
  'score-deleted': { text: 'Score deleted.' },
  'staff-added': { text: 'Staff account added. Give them their password in person or by phone; no email is sent.' },
  'staff-updated': { text: 'Staff account updated.' },
  'password-set': { text: 'New password set. They have been signed out everywhere; give them the new password in person or by phone.' },
  'own-password-set': { text: 'Your password was changed. Sign in again with the new password.' },
  'update-created': { text: 'Draft created from approved field reports. Every number links to the reports it came from.' },
  'update-saved': { text: 'Donor update saved.' },
  'update-ai-used': { text: 'Now using Gemini’s wording. Every number is still linked to its reports; edit anything you like below.' },
  'update-deleted': { text: 'Donor update deleted.' },
  'triage-run': { text: 'Triage suggestions are ready below. Check them, change anything that’s wrong, then save.' },
  'triage-failed': { text: 'Triage didn’t work this time. Try again in a minute.', tone: 'danger' },
  'triage-reviewed': { text: 'Triage saved. Your choices are logged to measure how accurate the suggestions are.' },
  'mfa-on': { text: 'Two-step sign-in turned on. At their next sign-in they scan a QR code with an authenticator app.' },
  'mfa-off': { text: 'Two-step sign-in turned off. They sign in with their password or Google only.' },
  'mfa-reset': { text: 'Two-step sign-in reset. At their next sign-in they set up their authenticator app again.' },
  'last-admin': { text: 'There must always be at least one active office administrator.', tone: 'danger' },
};

function flashFromQuery(req, res, next) {
  const message = MESSAGES[req.query.done];
  if (message) res.locals.flash = { tone: 'success', ...message };
  next();
}

module.exports = { flashFromQuery };
