/**
 * Inquiry storage.
 *
 * For now inquiries live in memory and are lost when the server restarts.
 * Routes only talk to this module, so moving to PostgreSQL means rewriting
 * these functions (e.g. with Knex) without touching routes or views.
 * The functions are already async so callers won't need to change.
 */

const INQUIRY_STATUSES = ['New', 'Contacted', 'In conversation', 'Partner/Donor', 'Closed'];

const inquiries = [];
let nextId = 1;

async function createInquiry(data) {
  const record = {
    id: nextId++,
    status: 'New',
    owner: null,
    createdAt: new Date().toISOString(),
    ...data,
  };
  inquiries.push(record);
  return { ...record };
}

async function listInquiries() {
  return inquiries.map((record) => ({ ...record }));
}

module.exports = { INQUIRY_STATUSES, createInquiry, listInquiries };
