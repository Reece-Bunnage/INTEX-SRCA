const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateFieldResults } = require('../data/field-results');
const impact = require('../data/impact');
const today = '2026-12-03';
let id = 0;
const row = (entry_type, entry_date, details, review_status = 'accepted') => ({ entry_id: ++id, entry_type, entry_date, details, review_status });

test('headlines count approved entities, latest reports and current-year students only', () => {
  const input = [
    row('school_payment', '2026-02-01', { student: ' Ana  P ', school: 'School A' }),
    row('school_payment', '2026-03-01', { student: 'ana p', school: 'school a' }),
    row('school_payment', '2026-04-01', { student: 'Ana P', school: 'School B' }),
    row('school_payment', '2025-12-01', { student: 'Old', school: 'School A' }),
    row('school_payment', '2026-12-04', { student: 'Future', school: 'School A' }),
    row('school_payment', '2026-12-02', { student: 'Pending', school: 'School A' }, 'submitted'),
    row('water_station', '2026-01-01', { household: 'Family A', stage: 'Started work', peopleServed: 9 }),
    row('water_station', '2026-02-01', { household: ' family a ', stage: 'Finished and working', peopleServed: 6 }),
    row('water_station', '2026-03-01', { household: 'Family B', stage: 'Tank installed', peopleServed: 7 }),
    row('water_station', '2026-04-01', { household: 'Family C', stage: 'Finished and working', peopleServed: 3 }, 'changes_requested'),
    row('business_update', '2026-01-01', { business: 'Bakery', employees: 4 }),
    row('business_update', '2026-11-30', { business: ' bakery ', employees: 5 }),
    row('business_update', '2026-11-30', { business: 'Bakery', employees: 0 }),
    row('business_update', '2025-11-30', { business: 'Farm', employees: 2 }),
  ];
  const fieldResults = calculateFieldResults(input.reverse(), today);
  const results = impact.getHeadlineResults({ fieldResults, report: impact.baselineReport() });
  assert.deepEqual(results.stats.map((s) => s.value), [2, 1, 2]);
  assert.deepEqual(results.stats.map((s) => s.asOf), ['1 April 2026', '1 March 2026', '30 November 2026']);
  assert.match(results.stats[1].note, /serving 6 people/);
  assert.equal(results.asOf, '30 November 2026');
  assert.doesNotMatch(JSON.stringify(results), /Ana|Bakery|Family|School A/);
  assert.match(impact.getPlaces({ fieldResults }).find((p) => p.slug === 'wash-stations').result, /1 WASH stations built, serving 6 people/);
});

test('empty results and invalid counts never fall back to manual totals or invent a date', () => {
  const fieldResults = calculateFieldResults([], today);
  const results = impact.getHeadlineResults({ fieldResults, report: impact.baselineReport() });
  assert.deepEqual(results.stats.map((s) => s.value), [0, 0, 0]);
  assert.equal(results.asOf, null);
  assert.ok(results.stats.every((s) => s.asOf === null));
  const invalid = calculateFieldResults([
    row('water_station', today, { household: 'A', stage: 'Finished and working', peopleServed: -2 }),
    row('business_update', today, { business: 'A', employees: 'Infinity' }),
  ], today);
  assert.equal(invalid.entries[1].peopleServed, 0);
  assert.equal(invalid.entries[2].count, 0);
  assert.equal(impact.getHeadlineResults({ fieldResults: invalid }).asOf, '3 December 2026');
});
