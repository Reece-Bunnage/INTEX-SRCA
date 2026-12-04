const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateFieldResults, reportEnd } = require('../data/field-results');
const impact = require('../data/impact');
const today = '2026-12-03';
const report = impact.baselineReport(); // SR&C's November 2026 totals: 977 / 105 (450 people) / 110
const since = reportEnd(report);
let id = 0;
const row = (entry_type, entry_date, details, review_status = 'accepted') => ({ entry_id: ++id, entry_type, entry_date, details, review_status });

test('approved entries after the report month add to its totals; each figure has its own as-of date', () => {
  assert.equal(since, '2026-11-30');
  const input = [
    row('school_payment', '2026-12-01', { student: ' Ana  P ', school: 'School A' }),
    row('school_payment', '2026-12-02', { student: 'ana p', school: 'school a' }),
    row('school_payment', '2026-12-02', { student: 'Ana P', school: 'School B' }),
    row('school_payment', '2026-11-15', { student: 'Counted in the report', school: 'School A' }),
    row('school_payment', '2026-12-04', { student: 'Future', school: 'School A' }),
    row('school_payment', '2026-12-02', { student: 'Pending', school: 'School A' }, 'submitted'),
    row('water_station', '2026-12-01', { household: 'Family A', stage: 'Started work', peopleServed: 9 }),
    row('water_station', '2026-12-02', { household: ' family a ', stage: 'Finished and working', peopleServed: 6 }),
    row('water_station', '2026-12-02', { household: 'Family B', stage: 'Tank installed', peopleServed: 7 }),
    row('water_station', '2026-12-02', { household: 'Family C', stage: 'Finished and working', peopleServed: 3 }, 'changes_requested'),
    row('water_station', '2026-11-20', { household: 'Family D', stage: 'Finished and working', peopleServed: 4 }),
    row('business_update', '2026-12-01', { business: 'Bakery', employees: 4 }),
    row('business_update', '2026-12-03', { business: ' bakery ', employees: 5 }),
    row('business_update', '2026-11-30', { business: 'Farm', employees: 2 }),
  ];
  const fieldResults = calculateFieldResults(input.reverse(), today, since);
  const results = impact.getHeadlineResults({ fieldResults, report });
  assert.deepEqual(results.stats.map((s) => s.value), [977 + 2, 105 + 1, 110 + 5]);
  assert.deepEqual(results.stats.map((s) => s.asOf), ['2 December 2026', '2 December 2026', '3 December 2026']);
  assert.match(results.stats[1].note, /serving 456 people/);
  assert.equal(results.asOf, '3 December 2026');
  assert.equal(results.source, 'From SR&C’s approved program reports, plus field entries approved by SR&C staff since 30 November 2026');
  assert.doesNotMatch(JSON.stringify(results), /Ana|Bakery|Family|School A/);
  assert.match(impact.getPlaces({ fieldResults, report }).find((p) => p.slug === 'wash-stations').result, /106 WASH stations built, serving 456 people/);
});

test('page text quotes the same figures as the results cards', () => {
  const fieldResults = calculateFieldResults([
    { entry_id: 1, entry_type: 'school_payment', entry_date: '2026-12-02', review_status: 'accepted', details: { student: 'Ana', school: 'School A' } },
  ], today, since);
  const results = impact.getHeadlineResults({ fieldResults, report });
  assert.equal(impact.fillFigures('{{children-in-school}} children, {{ wash-stations }} stations, {{people-served}} people, {{local-employees}} staff', results),
    '978 children, 105 stations, 450 people, 110 staff');
  assert.equal(impact.fillFigures('{{period}} and {{unknown}}', results), '{{period}} and {{unknown}}', 'other tokens are left alone');
  assert.deepEqual(impact.fillFigures({ title: '{{local-employees}}', body: ['a {{wash-stations}}'], n: 3, when: null }, results),
    { title: '110', body: ['a 105'], n: 3, when: null });
  assert.equal(impact.fillFigures('{{local-employees}}', { ...results, figures: { ...results.figures, 'local-employees': 1200 } }), '1,200');
});

test('with no new approved entries the report totals and date stand; bad counts add nothing', () => {
  const results = impact.getHeadlineResults({ fieldResults: calculateFieldResults([], today, since), report });
  assert.deepEqual(results.stats.map((s) => s.value), [977, 105, 110]);
  assert.equal(results.asOf, '30 November 2026', 'a monthly report stands as of the end of its month');
  assert.equal(results.source, report.source, 'no “plus field entries” until something is added');
  const invalid = calculateFieldResults([
    row('water_station', today, { household: 'A', stage: 'Finished and working', peopleServed: -2 }),
    row('business_update', today, { business: 'A', employees: 'Infinity' }),
  ], today, since);
  assert.equal(invalid.entries[1].peopleServed, 0);
  assert.equal(invalid.entries[2].count, 0);
  assert.deepEqual(impact.getHeadlineResults({ fieldResults: invalid, report }).stats.map((s) => s.value), [977, 106, 110]);
  // Without any report, only approved entries count.
  assert.deepEqual(impact.getHeadlineResults({ fieldResults: invalid }).stats.map((s) => s.value), [0, 1, 0]);
  assert.equal(impact.getHeadlineResults({ fieldResults: invalid }).source, 'From field entries approved by SR&C staff');
});
