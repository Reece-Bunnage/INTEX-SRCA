/**
 * Emails written for staff to send from Gmail or their own email app. The
 * site never sends email itself: a message page's "Email" buttons open one of
 * these, filled in and signed by the staff member, and they check it and send
 * it. Staff read every email first, so the templates can use what the person
 * told us.
 *
 * Templates return { subject, body }; composeLinks() adds the signature and
 * makes the Gmail and email-app links.
 */

const content = require('./content');

const label = (options, value) => options.find((option) => option.value === value)?.label || '';
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** How to greet someone: an organization by its name, a person by first name. */
function greetingName({ name, organization }) {
  const full = String(name || '').trim();
  if (!full) return 'there';
  return organization && organization === full ? full : full.split(/\s+/)[0];
}

// What the person offered, in a paragraph of its own.
const OFFER = {
  financial: (record) => {
    const range = record.givingRange && record.givingRange !== 'discuss' ? ` (${label(content.givingRanges, record.givingRange)})` : '';
    return `Thank you for wanting to give${range}. We'll follow up with the ways to give and exactly where your gift would go, so you can choose what feels right.`;
  },
  equipment: (record) => record.equipmentDescription
    ? `Thank you for offering ${record.equipmentDescription.replace(/[.\s]+$/, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}. We'll let you know what would be most useful right now and how to get it to us in the Solomon Islands.`
    : 'Thank you for offering phones or equipment. We’ll let you know what would be most useful right now and how to get it to us in the Solomon Islands.',
  skills: () => 'Thank you for offering your time and expertise. We’ll be in touch about where your skills could help most, whether that’s mentoring, training or remote support.',
  partnership: (record) => record.inquiryType === 'university'
    ? `Thank you for your interest in working with SR&C${record.university ? ` through ${record.university}` : ''}. We'd be glad to talk about projects your students could take on.`
    : 'Thank you for your interest in working together. We’d be glad to set up a call to talk about what a partnership could look like.',
  proposal: () => 'Thank you for considering SR&C for funding. We’ll be in touch about your proposal and what information would help.',
  'not-sure': () => 'We’d be happy to share the different ways people help SR&C, and find one that suits you.',
};

/**
 * The first reply to a message from the website's form. `record` has the
 * person's name and organization and the inquiry's fields (supportType,
 * pillars, givingRange, equipmentDescription, inquiryType, university).
 */
function thankYou(record) {
  // In the site's own order (education, basic human needs, job creation).
  const pillars = content.pillarInterests.filter((option) => option.value !== 'not-sure' && (record.pillars || []).includes(option.value))
    .map((option) => option.label.toLowerCase());
  const interest = pillars.length ? `, and for your interest in ${list(pillars)}` : '';
  return {
    subject: 'Thank you for contacting Solomon Rise & Care',
    body: [
      `Hello ${greetingName(record)},`,
      `Thank you for getting in touch with Solomon Rise & Care Association (SR&C)${interest}. We received your message and we're glad you reached out.`,
      (OFFER[record.supportType] || OFFER['not-sure'])(record),
      'If you have any questions, just reply to this email.',
    ].join('\n\n'),
  };
}

/** Any later email to the same person: a greeting to write under. */
function followUp(record) {
  return { subject: 'Your message to Solomon Rise & Care', body: `Hello ${greetingName(record)},\n\n` };
}

/** The reply to someone who asked for a story or photo to come off the website. */
function withdrawalOutcome(request) {
  const item = request.itemDescription ? `"${request.itemDescription}"` : 'the item you asked about';
  return {
    subject: 'Your request to Solomon Rise & Care',
    body: [
      `Hello ${greetingName(request)},`,
      request.status === 'withdrawn'
        ? `Thank you for letting us know. We have removed ${item} from our website.`
        : `Thank you for your message about ${item}. ${request.outcomeNote || 'We’d like to talk it through with you.'}`,
      'If you have any questions, just reply to this email.',
    ].join('\n\n'),
  };
}

/** The sign-off: the staff member's name and SR&C's contact details. */
function signature(staffName) {
  const phone = content.contactDetails.find((item) => item.label === 'Phone')?.lines.map((line) => line.text).join(' · ');
  const email = content.contactDetails.find((item) => item.label === 'Email')?.lines[0]?.text;
  return ['With thanks,', staffName || 'The SR&C team', 'Solomon Rise & Care Association', [email, phone].filter(Boolean).join(' · ')].join('\n');
}

/**
 * Links that open an email ready to send, signed by `staffName`: `gmail` (a
 * compose window in whichever Gmail account is signed in) and `mailto` (the
 * computer's email app), plus the full `text` to show first.
 */
function composeLinks({ to, subject, body }, staffName) {
  const text = `${body.trimEnd()}\n\n${signature(staffName)}`;
  const gmail = `https://mail.google.com/mail/?${new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body: text })}`;
  // mailto: wants %20 rather than + for spaces, and CRLF line breaks.
  const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
  return { gmail, mailto, text, subject };
}

module.exports = { greetingName, thankYou, followUp, withdrawalOutcome, signature, composeLinks };
