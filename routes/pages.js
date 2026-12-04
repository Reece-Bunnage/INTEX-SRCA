// Content pages: Home (with the impact map), About SR&C group (About, Our
// Work), Accountability and Privacy.

const express = require('express');
const content = require('../data/content');
const impact = require('../data/impact');
const { getSlot, getPillarPhotos, getPhoto } = require('../data/photos');
const sitePages = require('../data/site-pages');
const stories = require('../data/stories');

const router = express.Router();

const findPillar = (slug) => content.pillars.find((pillar) => pillar.slug === slug) || null;

// The place data the interactive map script reads (no internal fields).
const mapData = (places) =>
  places.map(({ slug, kind, number, name, location, coords, pillarTitle, result, summary, image, imageAlt, link, isDemo }) => ({
    slug, kind, number, name, location, coords, pillarTitle, result, summary, image, imageAlt, link, isDemo,
  }));

// ---------------------------------------------------------------- Home

async function homePageData(pageContent, snapshot) {
  snapshot ||= await sitePages.publicSnapshot('home');
  const results = impact.getHeadlineResults(snapshot);
  pageContent = impact.fillFigures(pageContent || snapshot.pageContent, results);
  const places = impact.getPlaces(snapshot);
  return {
    pageContent, pageTitle: pageContent.pageTitle, pageDescription: pageContent.pageDescription,
    pageScripts: ['/js/impact-map.js'],
    hero: { ...getSlot('home-hero'), photo: getPhoto(pageContent.heroPhoto) },
    organization: content.organization,
    pillars: content.pillars,
    results,
    places,
    mapPlaces: mapData(places),
    story: {
      ...content.featuredStory,
      beforePhoto: getPhoto(content.featuredStory.before),
      afterPhoto: getPhoto(content.featuredStory.after),
    },
  };
}
router.get('/', async (req, res) => {
  res.render('pages/home', await homePageData());
});

// ---------------------------------------------------- About SRCA group

async function aboutPageData(pageContent) {
  const snapshot = await sitePages.publicSnapshot('about');
  pageContent = impact.fillFigures(pageContent || snapshot.pageContent, impact.getHeadlineResults(snapshot));
  return {
    pageContent, pageTitle: pageContent.pageTitle, pageDescription: pageContent.pageDescription,
    founders: { ...getSlot('about-founders'), photo: getPhoto(pageContent.foundersPhoto) },
    team: { ...getSlot('about-team'), photo: getPhoto(pageContent.teamPhoto) },
    organization: content.organization,
    pillars: content.pillars,
  };
}
router.get('/about', async (req, res) => {
  res.render('pages/about', await aboutPageData());
});

async function ourWorkPageData(snapshot) {
  snapshot ||= await sitePages.publicSnapshot();
  const results = impact.getHeadlineResults(snapshot);
  return {
    pageTitle: 'Our Work',
    pageDescription: 'SR&C’s three pillars, education, basic human needs and job creation, and the businesses SR&C is starting.',
    pillars: content.pillars.map((pillar) => ({
      ...pillar,
      stat: results.stats.find((stat) => stat.pillar === pillar.slug),
      cardPhoto: getSlot(`our-work-${pillar.slug}`),
    })),
    results,
    band: getSlot('our-work-band'),
    jobCreation: findPillar('job-creation'),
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
    otherPillars: content.pillars.filter((other) => other.slug !== pillar.slug),
    // Stories quote figures as {{key}} so they match the results card above them.
    stories: impact.fillFigures(await stories.publishedStories(pillar.slug), results),
    pillarPhotos: getPillarPhotos(pillar.slug),
    headerPhoto: getPhoto(pageContent.headerPhoto),
    stat: results.stats.find((s) => s.pillar === pillar.slug),
    results,
  };
}

router.get('/our-work/:pillar', async (req, res, next) => {
  const pillar = findPillar(req.params.pillar);
  if (!pillar) return next();
  res.render('pages/our-work-pillar', await pillarPageData(pillar));
});

// Our Businesses is a section of Our Work; keep the old address working.
router.get('/our-businesses', (req, res) => res.redirect(301, '/our-work#our-businesses'));

// The impact map lives on the home page; keep the old Impact Map address working.
router.get('/impact', (req, res) => res.redirect(301, '/#impact-map'));

// Pillar pages used to live at /impact/<pillar>; keep those links working.
router.get('/impact/:pillar', (req, res, next) => {
  if (!findPillar(req.params.pillar)) return next();
  res.redirect(301, `/our-work/${req.params.pillar}`);
});

// ------------------------------------------------------- Accountability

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

router.get('/privacy', (req, res) => {
  res.render('pages/privacy', {
    pageTitle: 'Privacy Policy',
    pageDescription: 'How SR&C collects, uses and protects personal information on this website.',
  });
});

module.exports = router;
module.exports.pillarPageData = pillarPageData;
module.exports.homePageData = homePageData;
module.exports.aboutPageData = aboutPageData;
module.exports.accountabilityPageData = accountabilityPageData;
module.exports.ourWorkPageData = ourWorkPageData;
