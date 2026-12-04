/**
 * Public projects, business profiles and program results.
 * Public totals come from approved field entries supplied by site-pages.
 * Manual program reports remain available for staff previews only.
 */

const { pillars } = require('./content');
const { getPhoto, slots } = require('./photos');
const { reportEnd, siteToday } = require('./field-results');

const pillarTitle = (slug) => pillars.find((pillar) => pillar.slug === slug)?.title || '';

// ---------------------------------------------------------------- Places

// SR&C's programs. Exact sites aren't published (and most aren't recorded
// yet), so each sits at an approximate area: SR&C runs its programs from its
// office on Kukum Highway, Honiara. Private phone locations are not published.
const projects = [
  {
    slug: 'school-fees',
    kind: 'project',
    pillar: 'education',
    name: 'School-fee support',
    location: 'Run from Honiara · school locations to be added',
    coords: { lat: -9.43, lon: 159.99 },
    photo: 'girls-at-school-desk',
    image: '/img/scene-pavilion.svg',
    imageAlt: 'Illustration of two adults at a community learning pavilion.',
    summary:
      'Tuition, uniforms and school essentials for children and youth from nursery to Form 7, for families in genuine need. Receipts are reviewed privately by staff and never published.',
  },
  {
    slug: 'wash-stations',
    kind: 'project',
    pillar: 'basic-needs',
    name: 'WASH stations',
    location: 'Members’ homes · sites to be added',
    coords: { lat: -9.45, lon: 160.0 },
    photo: 'donated-water-tanks',
    image: '/img/scene-water.svg',
    imageAlt: 'Illustration of a rainwater tank and handwashing station.',
    summary: 'A water tank, toilet, shower and sink at each family’s home, built by local SR&C crews.',
  },
];

// SR&C-owned businesses: a job first, then a business. These are SR&C's real
// pilots (SR&C program data and SI trip report, November 2026). None has opened
// yet, so there are no business reports and employees / costs covered show 0.
// `started` stays null until a business opens; `startNote` is shown instead.
// Coordinates are approximate areas only. The farming pilot's site is not
// confirmed, so it is placed at Honiara for now.
const businesses = [
  {
    slug: 'cafe-shave-ice',
    kind: 'business',
    pillar: 'job-creation',
    name: 'Café / shave ice shop',
    location: 'Honiara · site to be confirmed',
    coords: { lat: -9.43, lon: 159.97 },
    started: null,
    startNote: 'Not yet open · planned 6-month pilot',
    image: '/img/scene-market.svg',
    imageAlt: 'Illustration of a small stall under a striped awning.',
    whatItDoes:
      'Pilot 1. A café and shave ice shop led by the SR&C women’s team, in a location outside the hotels such as Pematina Plaza or the port. Rent quotes and a forecast are in progress.',
  },
  {
    slug: 'farming-gardens',
    kind: 'business',
    pillar: 'job-creation',
    name: 'Farming & gardens',
    location: 'Location to be confirmed',
    coords: { lat: -9.46, lon: 160.02 },
    started: null,
    startNote: 'Not yet open · planned 6-month pilot',
    image: '/img/scene-market.svg',
    imageAlt: 'Illustration of a small market stall under a striped awning.',
    whatItDoes:
      'Pilot 2. Raising chickens, pigs and crops to sell in local markets. Poultry demand is high: one supplier imports all the day-old chicks.',
  },
  {
    slug: 'her-project',
    kind: 'business',
    pillar: 'job-creation',
    name: 'HER Project',
    location: 'Makira Province',
    coords: { lat: -10.45, lon: 161.92 },
    started: null,
    startNote: 'Not yet started · possible pilot',
    image: '/img/scene-market.svg',
    imageAlt: 'Illustration of a small market stall under a striped awning.',
    whatItDoes:
      'Possible pilot with World Vision: women make and sell reusable sanitary pads, paired with menstrual health education for girls in Makira Province.',
  },
];

// ------------------------------------------------- Approved entries

// SR&C's approved program reports (SR&C program data, November 2026). Each
// is the total SR&C reported for one measure. Business reports (employees and
// the share of operating costs covered) start once a business pilot opens.
const approvedEntries = [
  { id: 'PR-2026-11-01', place: 'school-fees', type: 'program-report', metric: 'children-in-school', count: 977, date: '2026-11-30' },
  { id: 'PR-2026-11-02', place: 'wash-stations', type: 'program-report', metric: 'wash-stations', count: 105, peopleServed: 450, date: '2026-11-30' },
  { id: 'PR-2026-11-03', place: null, type: 'program-report', metric: 'local-employees', count: 110, date: '2026-11-30' },
];

const RESULTS_SOURCE = 'From SR&C’s approved program reports';

// ------------------------------------------------------------ Calculations

const MAP_BOUNDS = { west: 155.4, east: 163.0, north: -6.3, south: -11.3 };

/** Converts coordinates to percentages across the schematic map (views/partials/map-islands.ejs). */
function toMapPosition({ lat, lon }) {
  const x = ((lon - MAP_BOUNDS.west) / (MAP_BOUNDS.east - MAP_BOUNDS.west)) * 100;
  const y = ((MAP_BOUNDS.north - lat) / (MAP_BOUNDS.north - MAP_BOUNDS.south)) * 100;
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
}

// Markers closer than this (in map viewBox units, 760 x 500) are spread in a
// ring around the first one, so every marker stays visible and clickable.
const MARKER_GAP = 48;

function spreadOverlapping(positions) {
  const toUnits = (p) => ({ x: (p.x / 100) * 760, y: (p.y / 100) * 500 });
  const placed = [];
  return positions.map((position) => {
    let p = toUnits(position);
    const anchor = placed.find((q) => Math.hypot(p.x - q.x, p.y - q.y) < MARKER_GAP);
    if (anchor) {
      const crowd = placed.filter((q) => Math.hypot(anchor.x - q.x, anchor.y - q.y) < MARKER_GAP * 1.6).length;
      const angle = (crowd - 1) * (Math.PI / 2) - Math.PI / 4; // ring: NE, SE, SW, NW
      p = { x: anchor.x + MARKER_GAP * Math.cos(angle), y: anchor.y + MARKER_GAP * Math.sin(angle) };
    }
    placed.push(p);
    return { x: Number(((p.x / 760) * 100).toFixed(1)), y: Number(((p.y / 500) * 100).toFixed(1)) };
  });
}

const formatDate = (iso, options = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

// A monthly report's totals stand as of the end of its month (or today, while
// that month is still running). Field entries are added from the day after,
// so "as of" and "since" always agree.
const reportDate = (report) => {
  const end = reportEnd(report) || `${report.period}-01`;
  const today = siteToday();
  return end < today ? end : today;
};
const reportEntries = (report) => report ? [
  { place: 'school-fees', metric: 'children-in-school', count: report.children, date: reportDate(report) },
  { place: 'wash-stations', metric: 'wash-stations', count: report.washStations, peopleServed: report.peopleServed, date: reportDate(report) },
  { place: null, metric: 'local-employees', count: report.employees, date: reportDate(report) },
] : approvedEntries;
// The published report's totals, plus approved field entries dated after
// that report's month (data/field-results.js): approving an entry adds to the
// public numbers instead of replacing SR&C's program totals.
const resultEntries = (state) => [
  ...reportEntries(state.report).map((entry) => state.report ? entry : { ...entry, count: 0, peopleServed: 0, date: null }),
  ...(state.fieldResults?.entries || []),
];
const fieldAdditions = (state) => (state.fieldResults?.entries || []).some((entry) => entry.count > 0);
const entriesFor = (slug, state = {}) => resultEntries(state).filter((entry) => entry.place === slug);
const byMetric = (metric, state = {}) => resultEntries(state).filter((entry) => entry.metric === metric);
const sumCounts = (entries) => entries.reduce((total, entry) => total + (entry.count || 0), 0);
const sumField = (entries, field) => entries.reduce((total, entry) => total + (entry[field] || 0), 0);
const latestOf = (entries) => entries.reduce((latest, entry) => (!latest || (entry.date || '') > (latest.date || '') ? entry : latest), null);

function businessProgress(slug, state = {}) {
  const profile = (state.businesses || businesses).find((item) => item.slug === slug);
  if (profile?.reportedOn) return { employees: profile.employees, costsCoveredPct: profile.costsCoveredPct, reportedOn: formatDate(profile.reportedOn) };
  const latest = latestOf(entriesFor(slug, state).filter((entry) => entry.type === 'business-report'));
  return latest
    ? { employees: latest.employees, costsCoveredPct: latest.costsCoveredPct, reportedOn: formatDate(latest.date) }
    : { employees: 0, costsCoveredPct: 0, reportedOn: null };
}

/** Latest observation date among the approved measures. */
function asOfDate(state = {}) {
  const date = latestOf(resultEntries(state))?.date;
  return date ? formatDate(date) : null;
}

/** Headline results for the home page, impact map and pillar pages. */
function getHeadlineResults(state = {}) {
  const children = sumCounts(byMetric('children-in-school', state));
  const washStations = sumCounts(byMetric('wash-stations', state));
  const peopleServed = sumField(byMetric('wash-stations', state), 'peopleServed');
  const employees = sumCounts(byMetric('local-employees', state));

  const dated = (metric) => {
    const date = latestOf(byMetric(metric, state))?.date;
    return date ? formatDate(date) : null;
  };
  return {
    asOf: asOfDate(state),
    // What {{key}} placeholders in page copy and stories show (fillFigures).
    figures: {
      'children-in-school': children,
      'wash-stations': washStations,
      'people-served': peopleServed,
      'local-employees': employees,
    },
    source: !state.report ? 'From field entries approved by SR&C staff'
      : fieldAdditions(state)
        ? `${state.report.source}, plus field entries approved by SR&C staff${state.fieldResults.since ? ` since ${formatDate(state.fieldResults.since)}` : ''}`
        : state.report.source,
    stats: [
      {
        pillar: 'education',
        asOf: dated('children-in-school'),
        value: children,
        label: 'Children and youth kept in school this year',
        note: 'Through school-fee support, from nursery to Form 7.',
      },
      {
        pillar: 'basic-needs',
        asOf: dated('wash-stations'),
        value: washStations,
        label: 'WASH stations built at members’ homes',
        note: `Each with a water tank, toilet, shower and sink, serving ${peopleServed} people according to approved reports.`,
      },
      {
        pillar: 'job-creation',
        asOf: dated('local-employees'),
        value: employees,
        label: 'Local employees',
        note: 'Headcount from the latest approved report for each business.',
      },
    ],
  };
}

// ------------------------------------------------- Figures in page text

// Page copy and stories quote results as {{children-in-school}},
// {{wash-stations}}, {{people-served}} or {{local-employees}} instead of
// typing the number, so the text always matches the results cards. Anything
// else in double braces is left as written.
const FIGURE_KEYS = ['children-in-school', 'wash-stations', 'people-served', 'local-employees'];
const FIGURE_TOKEN = /\{\{\s*([a-z-]+)\s*\}\}/g;
const isPlainObject = (value) => value !== null && typeof value === 'object'
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/**
 * Fills figure placeholders in a string, or in every string inside an array
 * or plain object (page content, a story), from getHeadlineResults' output.
 */
function fillFigures(value, results) {
  if (typeof value === 'string') {
    return value.replace(FIGURE_TOKEN, (match, key) => (FIGURE_KEYS.includes(key)
      ? Number(results.figures[key] || 0).toLocaleString('en-US') : match));
  }
  if (Array.isArray(value)) return value.map((item) => fillFigures(item, results));
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fillFigures(item, results)]));
  }
  return value;
}

function describeResult(place, state = {}) {
  if (place.kind === 'business') {
    const progress = businessProgress(place.slug, state);
    if (!progress.reportedOn) return place.startNote || 'Not yet open';
    return `${progress.employees} people employed · covers ${progress.costsCoveredPct}% of its costs`;
  }
  const entries = entriesFor(place.slug, state);
  const total = sumCounts(entries);
  if (place.pillar === 'education') return `${total} children and youth kept in school this year`;
  const served = sumField(entries, 'peopleServed');
  return `${total} WASH stations built${served ? `, serving ${served} people` : ''}`;
}

/** A place's image: its consent-approved photo if it has one, else its illustration. */
// A place's own `photo` wins; otherwise a business uses its Our Work card photo
// (slot `business-<slug>` in data/photos.js), so both always match.
function placeImage(place) {
  const slot = place.kind === 'business' ? slots[`business-${place.slug}`] : null;
  const key = Object.hasOwn(place, 'photo') ? place.photo : (slot && slot.photo);
  const photo = key ? getPhoto(key) : null;
  return photo ? { image: photo.src, imageAlt: photo.alt } : { image: place.image, imageAlt: place.imageAlt };
}

/** Every project and business, with its map position and calculated result. */
function getPlaces(state = {}) {
  const all = [...projects, ...(state.businesses || businesses)];
  const positions = spreadOverlapping(all.map((place) => toMapPosition(place.coords)));
  return all.map((place, index) => ({
    ...place,
    ...placeImage(place),
    number: index + 1,
    pillarTitle: pillarTitle(place.pillar),
    isDemo: Boolean(place.demo), // every place is real now; kept for any future demo place
    position: positions[index],
    result: describeResult(place, state),
    summary: place.summary || place.whatItDoes,
    link: place.kind === 'business' ? `/our-work#business-${place.slug}` : `/our-work/${place.pillar}`,
  }));
}

/** Business profiles with employees, start date and progress toward self-sustaining. */
function getBusinesses(state = {}) {
  const places = getPlaces(state);
  return (state.businesses || businesses).map((business) => ({
    ...places.find((place) => place.slug === business.slug),
    startedLabel: business.started
      ? formatDate(business.started, { month: 'long', year: 'numeric' })
      : business.startNote || 'Not yet open',
    ...businessProgress(business.slug, state),
  }));
}

module.exports = {
  baselineBusinesses: () => businesses.map((business) => ({
    ...structuredClone(business), latitude: business.coords.lat, longitude: business.coords.lon,
    photo: slots[`business-${business.slug}`]?.photo || '', started: business.started || '',
    employees: 0, costsCoveredPct: 0, reportedOn: '', source: '',
  })),
  baselineReport: () => ({ period: '2026-11', children: 977, washStations: 105, peopleServed: 450, employees: 110, source: RESULTS_SOURCE }),
  RESULTS_SOURCE,
  FIGURE_KEYS,
  fillFigures,
  getHeadlineResults,
  getPlaces,
  getBusinesses,
  toMapPosition,
};
