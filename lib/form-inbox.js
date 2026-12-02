// Presentation groups for the temporary office inbox; no persistent storage.
const CATEGORIES = [
  { value: '', label: 'All inquiries', icon: 'inbox', description: 'Every website inquiry and staff-added contact.' },
  { value: 'giving', label: 'Donors & funders', icon: 'heart', description: 'Individuals, foundations and funding partners.' },
  { value: 'universities', label: 'Universities', icon: 'cap', description: 'University and student-group inquiries.' },
  { value: 'businesses', label: 'Businesses', icon: 'briefcase', description: 'Business partnerships and offers of support.' },
  { value: 'volunteers', label: 'Volunteers & mentors', icon: 'people', description: 'People offering their time and expertise.' },
  { value: 'general', label: 'General inquiries', icon: 'mail', description: 'Other questions and messages.' },
  { value: 'contacts', label: 'Staff-added contacts', icon: 'user', description: 'Contacts recorded directly by your team.' },
];

const QUEUES = [
  { value: '', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'mine', label: 'Assigned to me' },
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'due', label: 'Follow-up due' },
  { value: 'closed', label: 'Closed' },
];

function categoryFor(inquiry) {
  if (inquiry.sourcePage === 'Added by staff') return 'contacts';
  return { donor: 'giving', funder: 'giving', university: 'universities', business: 'businesses', volunteer: 'volunteers' }[inquiry.inquiryType] || 'general';
}

function inQueue(inquiry, queue, userId) {
  const terminal = require('./crm').journey(inquiry).terminal;
  if (queue === 'new') return inquiry.status === 'New';
  if (queue === 'closed') return inquiry.status === 'Closed';
  if (queue === 'mine') return inquiry.assignedTo === userId && !terminal;
  if (queue === 'unassigned') return !inquiry.assignedTo && !terminal;
  if (queue === 'due') return ['overdue', 'today'].includes(inquiry.followUpState) && !terminal;
  return true;
}

module.exports = { CATEGORIES, QUEUES, categoryFor, inQueue };
