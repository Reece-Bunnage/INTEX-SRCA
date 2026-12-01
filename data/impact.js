/**
 * Projects, businesses and the results calculated from approved field entries.
 *
 * The brief requires public results to come from data staff record, not from
 * text typed into a page. So headline results, business numbers and the
 * impact map are all CALCULATED here from `approvedEntries`.
 *
 * Everything below is DEMO data until the field app and PostgreSQL exist.
 * Then `approvedEntries` becomes a query for entries with status 'approved',
 * and projects/businesses become database tables. The functions keep their
 * shape, so routes and views don't change.
 */

const { pillars } = require('./content');

const pillarTitle = (slug) => pillars.find((pillar) => pillar.slug === slug)?.title || '';

// ---------------------------------------------------------------- Places

// Real coordinates (approximate project areas, never exact sites), so
// future field entries with GPS can be placed on the map automatically.
const projects = [
  {
    slug: 'learning-access',
    kind: 'project',
    pillar: 'education',
    name: 'Learning access',
    location: 'Guadalcanal · near Honiara',
    coords: { lat: -9.43, lon: 159.95 },
    image: '/img/scene-pavilion.svg',
    imageAlt: 'Illustration of two adults at a community learning pavilion.',
    summary:
      'School-fee support for households near Honiara. Each payment is backed by a receipt that staff review privately. Receipts are never published.',
  },
  {
    slug: 'water-access',
    kind: 'project',
    pillar: 'basic-needs',
    name: 'Water access',
    location: 'Malaita · near Auki',
    coords: { lat: -8.77, lon: 160.73 },
    image: '/img/scene-water.svg',
    imageAlt: 'Illustration of a rainwater tank and handwashing station beside a school.',
    summary:
      'Water, sanitation and hygiene (WASH) stations in communities around Auki. Installations are photographed without identifiable people and checked before publication.',
  },
];

// SRCA's job-creation model (from the client brief): start small businesses
// and hire community members, so they learn to hold a job before running a
// business of their own. These three businesses are FICTIONAL demo profiles.
const businesses = [
  {
    slug: 'coastal-fish-market',
    kind: 'business',
    pillar: 'job-creation',
    name: 'Coastal fish market',
    location: 'Western Province · near Gizo',
    coords: { lat: -8.1, lon: 156.84 },
    started: '2025-03-01',
    image: '/img/scene-market.svg',
    imageAlt: 'Illustration of a small market stall with fish on ice under a striped awning.',
    whatItDoes:
      'Buys fish from local fishers, keeps it on ice, and sells it at a market stall and to nearby shops.',
  },
  {
    slug: 'community-bakery',
    kind: 'business',
    pillar: 'job-creation',
    name: 'Community bakery',
    location: 'Isabel · near Buala',
    coords: { lat: -8.14, lon: 159.59 },
    started: '2025-06-01',
    image: '/img/scene-market.svg',
    imageAlt: 'Illustration of a small market stall under a striped awning.',
    whatItDoes: 'Bakes bread and buns each morning for nearby stores, schools and households.',
  },
  {
    slug: 'solar-charging-kiosk',
    kind: 'business',
    pillar: 'job-creation',
    name: 'Solar charging kiosk',
    location: 'Makira · near Kirakira',
    coords: { lat: -10.45, lon: 161.92 },
    started: '2026-01-01',
    image: '/img/scene-market.svg',
    imageAlt: 'Illustration of a small market stall under a striped awning.',
    whatItDoes: 'Charges phones and lamps with solar power and sells phone credit.',
  },
];

// ------------------------------------------------- Approved field entries

// DEMO entries, as if recorded by field officers and approved by staff.
// Business reports give employees and the share of operating costs the
// business covered from its own revenue in that period.
const approvedEntries = [
  { id: 'F-061', place: 'learning-access', type: 'school-fee-payment', count: 12, date: '2026-07-20' },
  { id: 'F-077', place: 'learning-access', type: 'school-fee-payment', count: 14, date: '2026-09-12' },
  { id: 'F-104', place: 'learning-access', type: 'school-fee-payment', count: 10, date: '2026-11-28' },
  { id: 'F-064', place: 'water-access', type: 'wash-installation', count: 3, date: '2026-08-02' },
  { id: 'F-081', place: 'water-access', type: 'wash-installation', count: 2, date: '2026-09-30' },
  { id: 'F-103', place: 'water-access', type: 'wash-installation', count: 3, date: '2026-11-27' },
  { id: 'F-066', place: 'coastal-fish-market', type: 'business-report', employees: 9, costsCoveredPct: 65, date: '2026-07-31' },
  { id: 'F-095', place: 'coastal-fish-market', type: 'business-report', employees: 11, costsCoveredPct: 72, date: '2026-10-31' },
  { id: 'F-067', place: 'community-bakery', type: 'business-report', employees: 6, costsCoveredPct: 48, date: '2026-07-31' },
  { id: 'F-096', place: 'community-bakery', type: 'business-report', employees: 8, costsCoveredPct: 54, date: '2026-10-31' },
  { id: 'F-097', place: 'solar-charging-kiosk', type: 'business-report', employees: 5, costsCoveredPct: 31, date: '2026-10-31' },
];

const REPORTING_PERIOD = 'July–November 2026';

// ------------------------------------------------------------ Calculations

const MAP_BOUNDS = { west: 155.4, east: 163.0, north: -6.3, south: -11.3 };

/** Converts coordinates to percentages across the schematic map (views/partials/map-islands.ejs). */
function toMapPosition({ lat, lon }) {
  const x = ((lon - MAP_BOUNDS.west) / (MAP_BOUNDS.east - MAP_BOUNDS.west)) * 100;
  const y = ((MAP_BOUNDS.north - lat) / (MAP_BOUNDS.north - MAP_BOUNDS.south)) * 100;
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
}

const formatDate = (iso, options = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

const entriesFor = (slug) => approvedEntries.filter((entry) => entry.place === slug);
const sumCounts = (entries) => entries.reduce((total, entry) => total + (entry.count || 0), 0);
const latestOf = (entries) => entries.reduce((latest, entry) => (!latest || entry.date > latest.date ? entry : latest), null);

function businessProgress(slug) {
  const latest = latestOf(entriesFor(slug).filter((entry) => entry.type === 'business-report'));
  return latest
    ? { employees: latest.employees, costsCoveredPct: latest.costsCoveredPct, reportedOn: formatDate(latest.date) }
    : { employees: 0, costsCoveredPct: 0, reportedOn: null };
}

function asOfDate() {
  return formatDate(latestOf(approvedEntries).date);
}

/** Headline results for the home page, impact map and pillar pages. */
function getHeadlineResults() {
  const feePayments = sumCounts(approvedEntries.filter((e) => e.type === 'school-fee-payment'));
  const washStations = sumCounts(approvedEntries.filter((e) => e.type === 'wash-installation'));
  const employees = businesses.reduce((total, b) => total + businessProgress(b.slug).employees, 0);

  return {
    asOf: asOfDate(),
    period: REPORTING_PERIOD,
    stats: [
      { pillar: 'education', value: feePayments, label: 'School-fee payments confirmed', note: 'Counts payments, not unique students.' },
      { pillar: 'basic-needs', value: washStations, label: 'WASH stations installed', note: 'Water, sanitation and hygiene stations.' },
      { pillar: 'job-creation', value: employees, label: 'People employed by SRCA businesses', note: 'Latest reporting-period snapshot, not a running total.' },
    ],
  };
}

function describeResult(place) {
  if (place.kind === 'business') {
    const progress = businessProgress(place.slug);
    return `${progress.employees} people employed · covers ${progress.costsCoveredPct}% of its costs`;
  }
  const total = sumCounts(entriesFor(place.slug));
  return place.pillar === 'education' ? `${total} school-fee payments confirmed` : `${total} WASH stations installed`;
}

/** Every project and business, with its map position and calculated result. */
function getPlaces() {
  return [...projects, ...businesses].map((place, index) => ({
    ...place,
    number: index + 1,
    pillarTitle: pillarTitle(place.pillar),
    position: toMapPosition(place.coords),
    result: describeResult(place),
    summary: place.summary || place.whatItDoes,
    link: place.kind === 'business' ? `/our-businesses#business-${place.slug}` : `/our-work/${place.pillar}`,
  }));
}

/** Business profiles with employees, start date and progress toward self-sustaining. */
function getBusinesses() {
  const places = getPlaces();
  return businesses.map((business) => ({
    ...places.find((place) => place.slug === business.slug),
    startedLabel: formatDate(business.started, { month: 'long', year: 'numeric' }),
    ...businessProgress(business.slug),
  }));
}

module.exports = {
  REPORTING_PERIOD,
  getHeadlineResults,
  getPlaces,
  getBusinesses,
  toMapPosition,
};
