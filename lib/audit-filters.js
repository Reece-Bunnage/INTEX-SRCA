const string = (value) => typeof value === 'string' ? value.trim() : '';
const validDay = (value) => /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
  && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

function auditFilters(query) {
  const filters = Object.fromEntries(['staff', 'action', 'type', 'from', 'to'].map((key) => [key, string(query[key])]));
  const errors = {};
  if (filters.staff && (!/^[1-9]\d{0,14}$/.test(filters.staff) || !Number.isSafeInteger(Number(filters.staff)))) errors.staff = 'Choose a staff member.';
  for (const field of ['action', 'type']) {
    if (filters[field] && !/^[a-z][a-z0-9_-]{0,49}$/.test(filters[field])) errors[field] = 'Choose a valid option.';
  }
  for (const field of ['from', 'to']) if (filters[field] && !validDay(filters[field])) errors[field] = 'Enter a valid date.';
  if (!errors.from && !errors.to && filters.from && filters.to && filters.to < filters.from) errors.to = 'End date must be on or after start date.';
  return { filters, errors };
}

// Free-text searches may contain personal information. Preserve the exact
// included record IDs instead of copying search text into long-lived history.
function exportDetails(view, filters, rows) {
  const { q, ...safeFilters } = filters;
  return { dataset: 'messages', view, filters: { ...safeFilters, searchApplied: Boolean(q) },
    recordCount: rows.length, recordIds: rows.map((row) => Number(row.id)) };
}

module.exports = { auditFilters, exportDetails };
