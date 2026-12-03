const key = (value) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLowerCase() : '';
const latestDate = (rows) => rows.reduce((date, row) => row.entry_date > (date || '') ? row.entry_date : date, null);
const latestBy = (rows, field) => {
  const entities = new Map();
  // Input is ordered by date then entry id, so a same-day correction wins.
  for (const row of rows) {
    const identity = key(row.details[field]);
    if (identity) entities.set(identity, row);
  }
  return [...entities.values()];
};
const count = (value) => value !== '' && value != null && Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : 0;

/** Only aggregate numbers and dates leave this module; evidence and identities stay private. */
async function publicFieldResults() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Guadalcanal', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const rows = await require('../db/knex')('field_entry').where('review_status', 'accepted').where('entry_date', '<=', today)
    .whereIn('entry_type', ['school_payment', 'water_station', 'business_update'])
    .orderBy('entry_date').orderBy('entry_id').select('entry_id', 'entry_type', 'entry_date', 'review_status', 'details');
  return calculateFieldResults(rows, today);
}

function calculateFieldResults(input, today) {
  const rows = input.filter((r) => r.review_status === 'accepted' && r.entry_date <= today)
    .map((r) => ({ ...r, details: r.details || {} }))
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date) || a.entry_id - b.entry_id);
  const school = rows.filter((r) => r.entry_type === 'school_payment' && r.entry_date.slice(0, 4) === today.slice(0, 4));
  const students = new Set(school.filter((r) => key(r.details.student) && key(r.details.school))
    .map((r) => JSON.stringify([key(r.details.school), key(r.details.student)])));
  const water = latestBy(rows.filter((r) => r.entry_type === 'water_station'), 'household');
  const finished = water.filter((r) => r.details.stage === 'Finished and working');
  const business = latestBy(rows.filter((r) => r.entry_type === 'business_update'), 'business');
  return {
    entries: [
      { place: 'school-fees', metric: 'children-in-school', count: students.size, date: latestDate(school) },
      { place: 'wash-stations', metric: 'wash-stations', count: finished.length, peopleServed: finished.reduce((sum, r) => sum + count(r.details.peopleServed), 0), date: latestDate(water) },
      { place: null, metric: 'local-employees', count: business.reduce((sum, r) => sum + count(r.details.employees), 0), date: latestDate(business) },
    ],
    source: 'From field entries approved by SR&C staff',
  };
}

module.exports = { publicFieldResults, calculateFieldResults };
