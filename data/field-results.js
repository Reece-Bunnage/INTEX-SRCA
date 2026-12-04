// Public headline results from the field app. The latest published results
// report (SR&C's program totals, November 2026 to start) is the baseline;
// field entries staff ACCEPTED that are dated after that report's month are
// added on top, so approving an entry visibly moves the public numbers while
// the site keeps SR&C's real totals. See getHeadlineResults in data/impact.js.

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

/** Today's date in Honiara, as YYYY-MM-DD. */
const siteToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Guadalcanal', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** The last day of a report's month ("2026-11" → "2026-11-30"): entries after it are new. */
function reportEnd(report) {
  if (!report || !/^\d{4}-\d{2}$/.test(report.period || '')) return null;
  const [year, month] = report.period.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/**
 * The additions for the public pages: approved entries dated after the given
 * report's month and up to today. Only aggregate numbers and dates leave this
 * module; evidence and identities stay private.
 */
async function publicFieldResults(report) {
  const today = siteToday();
  const since = reportEnd(report);
  const query = require('../db/knex')('field_entry').whereNull('deleted_at').where('review_status', 'accepted').where('entry_date', '<=', today)
    .whereIn('entry_type', ['school_payment', 'water_station', 'business_update']);
  if (since) query.where('entry_date', '>', since);
  const rows = await query.orderBy('entry_date').orderBy('entry_id').select('entry_id', 'entry_type', 'entry_date', 'review_status', 'details');
  return calculateFieldResults(rows, today, since);
}

/**
 * Totals from approved entries dated after `since` (exclusive, optional) and
 * up to `today`. Each figure's date is its newest contributing entry.
 */
function calculateFieldResults(input, today, since = null) {
  const rows = input.filter((r) => r.review_status === 'accepted' && r.entry_date <= today && (!since || r.entry_date > since))
    .map((r) => ({ ...r, details: r.details || {} }))
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date) || a.entry_id - b.entry_id);
  const school = rows.filter((r) => r.entry_type === 'school_payment' && key(r.details.student) && key(r.details.school));
  const students = new Set(school.map((r) => JSON.stringify([key(r.details.school), key(r.details.student)])));
  const water = latestBy(rows.filter((r) => r.entry_type === 'water_station'), 'household');
  const finished = water.filter((r) => r.details.stage === 'Finished and working');
  const business = latestBy(rows.filter((r) => r.entry_type === 'business_update'), 'business');
  return {
    since,
    entries: [
      { place: 'school-fees', metric: 'children-in-school', count: students.size, date: latestDate(school), fromField: true },
      { place: 'wash-stations', metric: 'wash-stations', count: finished.length, peopleServed: finished.reduce((sum, r) => sum + count(r.details.peopleServed), 0), date: latestDate(finished), fromField: true },
      { place: null, metric: 'local-employees', count: business.reduce((sum, r) => sum + count(r.details.employees), 0), date: latestDate(business), fromField: true },
    ],
    source: 'field entries approved by SR&C staff',
  };
}

module.exports = { publicFieldResults, calculateFieldResults, reportEnd, siteToday };
