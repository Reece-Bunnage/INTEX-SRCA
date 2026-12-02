// Presentation and journey rules shared by the contact hub and data/supporters.js.
const STAGES = [
  { value: 'received', label: 'Received', status: 'New' },
  { value: 'responded', label: 'Responded', status: 'Contacted' },
  { value: 'discussion', label: 'In discussion', status: 'In conversation' },
  { value: 'agreed', label: 'Agreed', status: 'Partner/Donor' },
  { value: 'completed', label: 'Completed', status: 'Partner/Donor' },
  { value: 'closed', label: 'Closed', status: 'Closed' },
];

function completionLabel(inquiry) {
  if (inquiry.supportType === 'financial') return 'Donation received';
  if (inquiry.supportType === 'equipment') return 'Equipment received';
  if (inquiry.inquiryType === 'university') return 'Collaboration completed';
  if (inquiry.inquiryType === 'volunteer' || inquiry.supportType === 'skills') return 'Support delivered';
  return 'Inquiry resolved';
}

function journey(inquiry) {
  // An existing Partner/Donor status is agreement, never proof of payment.
  const stage = STAGES.find((item) => item.value === inquiry.journeyStage)
    || STAGES.find((item) => item.status === inquiry.status) || STAGES[0];
  const stages = STAGES.map((item) => ({ ...item, label: item.value === 'completed' ? completionLabel(inquiry) : item.value === 'received' && inquiry.sourcePage === 'Added by staff' ? 'Contact added' : item.label }));
  return {
    stage: stage.value, label: stages.find((item) => item.value === stage.value).label,
    index: stages.findIndex((item) => item.value === stage.value), stages,
    terminal: ['completed', 'closed'].includes(stage.value),
    version: inquiry.journeyVersion || 0,
    events: inquiry.journeyEvents || [],
    source: inquiry.journeyStage ? 'Recorded by staff' : 'Based on existing inquiry status',
  };
}

function contactRows(contacts, inquiries) {
  return contacts.map((contact) => {
    const associated = inquiries.filter((item) => item.contactId === contact.id)
      .map((item) => ({ ...item, journey: journey(item) }));
    const active = associated.filter((item) => !item.journey.terminal);
    const due = active.filter((item) => ['overdue', 'today'].includes(item.followUpState));
    const next = [...active].filter((item) => item.followUpOn).sort((a, b) => a.followUpOn.localeCompare(b.followUpOn))[0];
    return {
      ...contact, inquiries: associated, activeCount: active.length, dueCount: due.length,
      completedCount: associated.filter((item) => item.journey.stage === 'completed').length,
      next, latest: associated[0] || null,
      owners: [...new Map(associated.filter((item) => item.assignee).map((item) => [item.assignee.id, item.assignee])).values()],
      lastActivity: [contact.createdAt, ...associated.flatMap((item) => [item.createdAt, item.updatedAt, ...(item.notes || []).map((note) => note.createdAt), ...(item.history || []).map((event) => event.createdAt)])].filter(Boolean).sort().at(-1),
    };
  });
}

/** A contact's page: their inquiries, the selected one's journey, and a timeline. */
async function profile(supporters, contactId, selectedId, includeEmails) {
  const contact = await supporters.getContact(contactId);
  if (!contact) return null;
  const listed = (await supporters.listInquiries()).filter((item) => item.contactId === contact.id);
  const inquiries = await Promise.all(listed.map((item) => supporters.getInquiry(item.id)));
  const selected = selectedId === undefined
    ? inquiries.find((item) => !journey(item).terminal) || inquiries[0] || null
    : inquiries.find((item) => String(item.id) === String(selectedId));
  if (selectedId !== undefined && !selected) return null;
  const timeline = [];
  const notes = new Map();
  for (const inquiry of inquiries) {
    timeline.push({ id: `received-${inquiry.id}`, kind: 'inquiry', title: inquiry.sourcePage === 'Added by staff' ? 'Contact added by staff' : 'Inquiry received', body: inquiry.message, createdAt: inquiry.createdAt, inquiryId: inquiry.id, author: inquiry.sourcePage });
    for (const note of inquiry.notes) notes.set(note.id, note);
    for (const entry of inquiry.history.filter((entry) => entry.action !== 'note')) timeline.push({ id: `change-${entry.id}`, kind: 'update', title: 'Inquiry updated', body: entry.summary, author: entry.authorName, createdAt: entry.createdAt, inquiryId: inquiry.id });
    if (includeEmails) for (const email of inquiry.emails) timeline.push({ id: `email-${email.id}`, kind: 'email', title: `${email.kind} (not sent: demo)`, body: email.subject, author: email.to, createdAt: email.createdAt, inquiryId: inquiry.id });
  }
  for (const note of notes.values()) timeline.push({ id: `note-${note.id}`, kind: 'note', title: 'Staff note', body: note.body, author: note.authorName, createdAt: note.createdAt, inquiryId: note.inquiryId });
  return {
    contact: { ...contact }, inquiries, selected,
    journey: selected ? journey(selected) : null,
    activeCount: inquiries.filter((item) => !journey(item).terminal).length,
    timeline: timeline.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)),
  };
}

module.exports = { STAGES, completionLabel, journey, contactRows, profile };
