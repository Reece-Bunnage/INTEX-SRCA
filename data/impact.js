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

// ------------------------------------------------- Approved field entries

// DEMO entries, as if recorded by field officers and approved by staff.
// Business reports give employees and the share of operating costs the
// business covered from its own revenue in that period. The real business
// pilots have not opened, so there are no business reports yet.
const approvedEntries = [
  { id: 'F-061', place: 'learning-access', type: 'school-fee-payment', count: 12, date: '2026-07-20' },
  { id: 'F-077', place: 'learning-access', type: 'school-fee-payment', count: 14, date: '2026-09-12' },
  { id: 'F-104', place: 'learning-access', type: 'school-fee-payment', count: 10, date: '2026-11-28' },
  { id: 'F-064', place: 'water-access', type: 'wash-installation', count: 3, date: '2026-08-02' },
  { id: 'F-081', place: 'water-access', type: 'wash-installation', count: 2, date: '2026-09-30' },
  { id: 'F-103', place: 'water-access', type: 'wash-installation', count: 3, date: '2026-11-27' },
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
      { pillar: 'job-creation', value: employees, label: 'People employed by SR&C businesses', note: 'Latest reporting-period snapshot, not a running total.' },
    ],
  };
}

function describeResult(place) {
  if (place.kind === 'business') {
    const progress = businessProgress(place.slug);
    if (!progress.reportedOn) return place.startNote || 'Not yet open';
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
    isDemo: place.kind === 'project', // demo projects; the businesses are SR&C's real pilots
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
    startedLabel: business.started
      ? formatDate(business.started, { month: 'long', year: 'numeric' })
      : business.startNote || 'Not yet open',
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
