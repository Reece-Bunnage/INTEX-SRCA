// Content pages: Home (with the impact map), About SR&C group (About, Our
// Work), Accountability and Privacy.
//
// Each page has a "...PageData" function that gathers what its template
// needs, then a route that renders it. Page text comes from the published
// version in the website editor (sitePages.publicSnapshot), photos from the
// photo register (data/photos.js), and numbers from approved reports
// (data/impact.js). The ...PageData functions are exported so the office can
// preview a draft with exactly the same layout as the public page.

const express = require('express');
const content = require('../data/content');
const impact = require('../data/impact');
const { getSlot, getPillarPhotos, getPhoto } = require('../data/photos');
const sitePages = require('../data/site-pages');
const stories = require('../data/stories');

const router = express.Router();

// Look up one of the three pillars (education, basic-needs, job-creation) by
// the slug in the address; null if the address is wrong.
const findPillar = (slug) => content.pillars.find((pillar) => pillar.slug === slug) || null;

// The place data the interactive map script reads (no internal fields).
// Only these fields are sent to the browser as JSON for the map script,
// so nothing internal (staff notes, raw records) ends up in the page.
const mapData = (places) =>
  places.map(({ slug, kind, number, name, location, coords, pillarTitle, result, summary, image, imageAlt, link, isDemo }) => ({
    slug, kind, number, name, location, coords, pillarTitle, result, summary, image, imageAlt, link, isDemo,
  }));

// ---------------------------------------------------------------- Home

// Home: hero photo, the three pillars, the impact map with its headline
// numbers, and the featured before/after success story.
async function homePageData(pageContent, snapshot) {
  // Use the published home page unless a draft is passed in (office preview).
  snapshot ||= await sitePages.publicSnapshot('home');
  const results = impact.getHeadlineResults(snapshot);
  pageContent = impact.fillFigures(pageContent || snapshot.pageContent, results);
  const places = impact.getPlaces(snapshot);
  return {
    pageContent, pageTitle: pageContent.pageTitle, pageDescription: pageContent.pageDescription,
    // Extra browser scripts this page loads (the interactive map, the slider).
    pageScripts: ['/js/impact-map.js'],
    // The lead photo the editor chose, plus a hint for staff if none is chosen.
    hero: { ...getSlot('home-hero'), photo: getPhoto(pageContent.heroPhoto) },
    organization: content.organization,
    pillars: content.pillars,
    results,
    places,
    // places: the projects and businesses for the markers and cards;
    // mapPlaces: the trimmed copy for the map script.
    mapPlaces: mapData(places),
    story: {
      ...content.featuredStory,
      // The two photos for the before/after success story.
      beforePhoto: getPhoto(content.featuredStory.before),
      afterPhoto: getPhoto(content.featuredStory.after),
    },
  };
}
router.get('/', async (req, res) => {
  res.render('pages/home', await homePageData());
});

// ---------------------------------------------------- About SRCA group

// About Us: page text plus the founders and team photos.
async function aboutPageData(pageContent) {
  const snapshot = await sitePages.publicSnapshot('about');
  pageContent = impact.fillFigures(pageContent || snapshot.pageContent, impact.getHeadlineResults(snapshot));
  return {
    pageContent, pageTitle: pageContent.pageTitle, pageDescription: pageContent.pageDescription,
    // Founders and team photos chosen in the Website editor.
    founders: { ...getSlot('about-founders'), photo: getPhoto(pageContent.foundersPhoto) },
    team: { ...getSlot('about-team'), photo: getPhoto(pageContent.teamPhoto) },
    organization: content.organization,
    pillars: content.pillars,
  };
}
router.get('/about', async (req, res) => {
  res.render('pages/about', await aboutPageData());
});

// Our Work: a card for each pillar with its headline number and photo,
// then the businesses SR&C is starting (job creation).
async function ourWorkPageData(snapshot) {
  snapshot ||= await sitePages.publicSnapshot();
  const results = impact.getHeadlineResults(snapshot);
  return {
    pageTitle: 'Our Work',
    pageDescription: 'SR&C’s three pillars, education, basic human needs and job creation, and the businesses SR&C is starting.',
    pillars: content.pillars.map((pillar) => ({
      ...pillar,
      // Each pillar card shows its own headline number (e.g. 105 WASH stations).
      stat: results.stats.find((stat) => stat.pillar === pillar.slug),
      cardPhoto: getSlot(`our-work-${pillar.slug}`),
    })),
    results,
    // The wide photo between the pillars and the businesses.
    band: getSlot('our-work-band'),
    jobCreation: findPillar('job-creation'),
    // The published business profiles, each with its approved photo.
    businesses: impact.getBusinesses(snapshot).map((business) => ({
      ...business,
      cardPhoto: { photo: getPhoto(business.photo), hint: 'An approved photo of this business.' },
    })),
  };
}
router.get('/our-work', async (req, res) => {
  res.render('pages/our-work', await ourWorkPageData());
});

/**
 * Everything a pillar page shows. Also used by the office previews.
 * Stories are the published ones in the database (data/stories.js).
 */
async function pillarPageData(pillar, pageContent, snapshot) {
  snapshot ||= await sitePages.publicSnapshot(pillar.slug);
  const results = impact.getHeadlineResults(snapshot);
  pageContent = impact.fillFigures(pageContent || snapshot.pageContent, results);
  return {
    pageContent, pageTitle: pageContent.pageTitle,
    pageDescription: pageContent.pageDescription,
    pillar,
    // Links to the other two pillars at the bottom of the page.
    otherPillars: content.pillars.filter((other) => other.slug !== pillar.slug),
    // Only stories that are published and still have valid permission.
    // Stories quote figures as {{key}} so they match the results card above them.
    stories: impact.fillFigures(await stories.publishedStories(pillar.slug), results),
    // The strip of approved photos tagged with this pillar.
    pillarPhotos: getPillarPhotos(pillar.slug),
    headerPhoto: getPhoto(pageContent.headerPhoto),
    stat: results.stats.find((s) => s.pillar === pillar.slug),
    results,
  };
}

// One pillar page, e.g. /our-work/education. An unknown pillar falls through
// to "page not found".
router.get('/our-work/:pillar', async (req, res, next) => {
  const pillar = findPillar(req.params.pillar);
  if (!pillar) return next();
  res.render('pages/our-work-pillar', await pillarPageData(pillar));
});

// Our Businesses is a section of Our Work; keep the old address working.
// 301 = moved permanently, so old links and search results go to the new place.
router.get('/our-businesses', (req, res) => res.redirect(301, '/our-work#our-businesses'));

// The impact map lives on the home page; keep the old Impact Map address working.
router.get('/impact', (req, res) => res.redirect(301, '/#impact-map'));

// Pillar pages used to live at /impact/<pillar>; keep those links working.
router.get('/impact/:pillar', (req, res, next) => {
  if (!findPillar(req.params.pillar)) return next();
  res.redirect(301, `/our-work/${req.params.pillar}`);
});

// ------------------------------------------------------ Solomon Islands

// Solomon Islands: the "Welcome to the Solomon Islands" section (wantok,
// the flag photo, joy, traditions, values and fun), from the Website editor.
async function solomonIslandsPageData(pageContent) {
  pageContent ||= (await sitePages.publicSnapshot('solomon-islands')).pageContent;
  return { pageContent, pageTitle: pageContent.pageTitle, pageDescription: pageContent.pageDescription };
}
router.get('/solomon-islands', async (req, res) => {
  res.render('pages/solomon-islands', await solomonIslandsPageData());
});

// ------------------------------------------------------- Accountability

// Accountability: how money is used and overseen, and the areas SR&C supports.
async function accountabilityPageData(pageContent) {
  const snapshot = await sitePages.publicSnapshot('accountability');
  const results = impact.getHeadlineResults(snapshot);
  pageContent = impact.fillFigures(pageContent || snapshot.pageContent, results);
  return {
    pageContent, pageTitle: pageContent.pageTitle,
    pageDescription: pageContent.pageDescription,
    organization: content.organization,
    supportAreas: impact.fillFigures(content.supportAreas, results),
    results,
  };
}
router.get('/accountability', async (req, res) => {
  res.render('pages/accountability', await accountabilityPageData());
});

// Privacy Policy: fixed text in the template (not edited in the office).
router.get('/privacy', (req, res) => {
  res.render('pages/privacy', {
    pageTitle: 'Privacy Policy',
    pageDescription: 'How SR&C collects, uses and protects personal information on this website.',
  });
});

// The router for app.js, plus the page-data functions the office previews use.
module.exports = router;
module.exports.pillarPageData = pillarPageData;
module.exports.homePageData = homePageData;
module.exports.aboutPageData = aboutPageData;
module.exports.accountabilityPageData = accountabilityPageData;
module.exports.ourWorkPageData = ourWorkPageData;
module.exports.solomonIslandsPageData = solomonIslandsPageData;
