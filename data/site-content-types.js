const impact = require('./impact');
const { getPhoto } = require('./photos');

const validSlug = (slug) => typeof slug === 'string' && /^[a-z][a-z0-9-]{1,59}$/.test(slug)
  && !['new', 'school-fees', 'wash-stations'].includes(slug);
const validPeriod = (period) => typeof period === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(period);
const businessFields = [
  ['name', 'Business name', 150], ['location', 'Public location', 200],
  ['whatItDoes', 'What it does', 2000], ['startNote', 'Opening status', 200],
  ['started', 'Opening date', 10], ['latitude', 'Approximate map latitude', 20], ['longitude', 'Approximate map longitude', 20],
  ['employees', 'People employed', 10], ['costsCoveredPct', 'Operating costs covered by revenue (%)', 10],
  ['reportedOn', 'Progress reporting date', 10], ['source', 'Progress report source', 400],
];
const resultFields = [
  ['period', 'Reporting month', 7], ['children', 'Children and youth kept in school', 10],
  ['washStations', 'WASH stations built', 10], ['peopleServed', 'People served by WASH stations', 10],
  ['employees', 'Local employees', 10], ['source', 'Public report source / reference', 400],
];

function definition(key) {
  const [kind, id, extra] = key.split(':');
  if (extra || !id) return null;
  if (kind === 'business' && validSlug(id)) {
    const baseline = impact.baselineBusinesses().find((item) => item.slug === id);
    return { kind, id, seed: Boolean(baseline), title: baseline?.name || 'Business profile', path: `/our-work#business-${id}`,
      view: 'our-work', fields: businessFields, photoFields: [['photo', 'Business photo']],
      fieldOptions: {
        started: { type: 'date', optional: true }, reportedOn: { type: 'date', optional: true },
        latitude: { inputmode: 'decimal', hint: 'Use an approximate public area, never a household address.' },
        longitude: { inputmode: 'decimal' }, employees: { inputmode: 'numeric' }, costsCoveredPct: { inputmode: 'decimal' },
        source: { optional: true, hint: 'Required when reporting progress; use a reference safe to show publicly.' },
      },
      defaults: baseline || { slug: id, name: '', location: '', whatItDoes: '', startNote: 'Not yet open', started: '',
        latitude: -9.43, longitude: 159.99, employees: 0, costsCoveredPct: 0, reportedOn: '', source: '', photo: '' },
    };
  }
  if (kind === 'results' && validPeriod(id)) {
    const baseline = impact.baselineReport();
    return { kind, id, seed: baseline.period === id, title: `Results for ${id}`, path: '/', view: 'home',
      fields: resultFields, photoFields: [], fieldOptions: { period: { type: 'month', hint: 'This month identifies the report and cannot change after creation.' } },
      defaults: baseline.period === id ? baseline : { period: id, children: 0, washStations: 0, peopleServed: 0, employees: 0, source: '' },
    };
  }
  return null;
}

function validate(config, body) {
  const values = {}, errors = {};
  const today = new Date().toISOString().slice(0, 10);
  for (const [name, label, max] of config.fields) {
    const value = typeof body[name] === 'string' || typeof body[name] === 'number' ? String(body[name]).trim() : '';
    values[name] = value;
    if (value.length > max) errors[name] = `Use ${max} characters or fewer.`;
    if (!value && !config.fieldOptions[name]?.optional) errors[name] = `Enter ${label.toLowerCase()}.`;
  }
  const integer = (name) => {
    if (!/^\d+$/.test(values[name]) || Number(values[name]) > 1_000_000_000) errors[name] = 'Enter a whole number from 0 to 1,000,000,000.';
    else values[name] = Number(values[name]);
  };
  if (config.kind === 'results') {
    for (const field of ['children', 'washStations', 'peopleServed', 'employees']) integer(field);
    if (values.period !== config.id || !validPeriod(values.period) || values.period > today.slice(0, 7)) {
      errors.period = 'Use this report’s original month, no later than the current month.';
    }
  } else {
    values.slug = config.id;
    integer('employees');
    const percent = Number(values.costsCoveredPct);
    if (!/^\d+(\.\d{1,2})?$/.test(values.costsCoveredPct) || percent > 100) errors.costsCoveredPct = 'Enter a percentage from 0 to 100.';
    else values.costsCoveredPct = percent;
    for (const [name, min, max] of [['latitude', -90, 90], ['longitude', -180, 180]]) {
      const n = Number(values[name]);
      if (!values[name] || !Number.isFinite(n) || n < min || n > max) errors[name] = `Enter a coordinate from ${min} to ${max}.`;
      else values[name] = n;
    }
    for (const name of ['started', 'reportedOn']) {
      const date = values[name];
      if (date && (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`))
        || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date || date > today)) errors[name] = 'Enter a valid date no later than today.';
    }
    if ((values.employees > 0 || percent > 0) && !values.reportedOn) errors.reportedOn = 'Give the reporting date for these progress figures.';
    if (values.reportedOn && !values.source) errors.source = 'Give the source of the progress figures.';
    values.photo = typeof body.photo === 'string' ? body.photo : '';
    if (values.photo && !getPhoto(values.photo)) errors.photo = 'Choose an approved photo or the placeholder.';
  }
  return { values, errors };
}

module.exports = { definition, validate, validSlug, validPeriod };
