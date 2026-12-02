// Content pages: Home, About SRCA group (About, Our Work, Our Businesses,
// Impact Map), Accountability and Privacy.

const express = require('express');
const content = require('../data/content');
const impact = require('../data/impact');
const { getSlot, getPillarPhotos, getPhoto } = require('../data/photos');
const sitePages = require('../data/site-pages');

const router = express.Router();

const findPillar = (slug) => content.pillars.find((pillar) => pillar.slug === slug) || null;

// The place data the interactive map script reads (no internal fields).
const mapData = (places) =>
  places.map(({ slug, kind, number, name, location, coords, pillarTitle, result, summary, image, imageAlt, link, isDemo }) => ({
    slug, kind, number, name, location, coords, pillarTitle, result, summary, image, imageAlt, link, isDemo,
  }));

// ---------------------------------------------------------------- Home

function homePageData(pageContent = sitePages.baseline('home')) {
  const places = impact.getPlaces();
  return {
    pageContent, pageTitle: pageContent.pageTitle, pageDescription: pageContent.pageDescription,
    pageScripts: ['/js/impact-map.js'],
    hero: { ...getSlot('home-hero'), photo: getPhoto(pageContent.heroPhoto) },
    organization: content.organization,
    pillars: content.pillars,
    results: impact.getHeadlineResults(),
    places,
    mapPlaces: mapData(places),
    story: {
      ...content.featuredStory,
      beforePhoto: getPhoto(content.featuredStory.before),
      afterPhoto: getPhoto(content.featuredStory.after),
    },
  };
}
router.get('/', (req, res) => {
  res.render('pages/home', homePageData());
});

// ---------------------------------------------------- About SRCA group

function aboutPageData(pageContent = sitePages.baseline('about')) {
  return {
    pageContent, pageTitle: pageContent.pageTitle, pageDescription: pageContent.pageDescription,
    founders: { ...getSlot('about-founders'), photo: getPhoto(pageContent.foundersPhoto) },
    team: { ...getSlot('about-team'), photo: getPhoto(pageContent.teamPhoto) },
    organization: content.organization,
    pillars: content.pillars,
  };
}
router.get('/about', (req, res) => {
  res.render('pages/about', aboutPageData());
});

router.get('/our-work', (req, res) => {
  const results = impact.getHeadlineResults();
  res.render('pages/our-work', {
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
    businesses: impact.getBusinesses().map((business) => ({
      ...business,
      cardPhoto: getSlot(`business-${business.slug}`),
    })),
  });
});

/** Everything a pillar page shows. Also used by the office story preview. */
function pillarPageData(pillar, pageContent = sitePages.baseline(pillar.slug)) {
  const results = impact.getHeadlineResults();
  return {
    pageContent, pageTitle: pageContent.pageTitle,
    pageDescription: pageContent.pageDescription,
    pillar,
    otherPillars: content.pillars.filter((other) => other.slug !== pillar.slug),
    stories: content.stories
      .filter((story) => story.pillar === pillar.slug)
      .map((story) => ({ ...story, photo: story.photoKey ? getPhoto(story.photoKey) : story.photo || null })),
    pillarPhotos: getPillarPhotos(pillar.slug),
    headerPhoto: getPhoto(pageContent.headerPhoto),
    stat: results.stats.find((s) => s.pillar === pillar.slug),
    results,
  };
}

router.get('/our-work/:pillar', (req, res, next) => {
  const pillar = findPillar(req.params.pillar);
  if (!pillar) return next();
  res.render('pages/our-work-pillar', pillarPageData(pillar));
});

// Our Businesses is a section of Our Work; keep the old address working.
router.get('/our-businesses', (req, res) => res.redirect(301, '/our-work#our-businesses'));

router.get('/impact', (req, res) => {
  const places = impact.getPlaces();
  res.render('pages/impact', {
    pageTitle: 'Impact Map',
    pageDescription: 'A map of SR&C’s projects and businesses across the Solomon Islands, with approved results.',
    pageScripts: ['/js/impact-map.js'],
    pillars: content.pillars,
    results: impact.getHeadlineResults(),
    places,
    mapPlaces: mapData(places),
  });
});

// Pillar pages used to live at /impact/<pillar>; keep those links working.
router.get('/impact/:pillar', (req, res, next) => {
  if (!findPillar(req.params.pillar)) return next();
  res.redirect(301, `/our-work/${req.params.pillar}`);
});

// ------------------------------------------------------- Accountability

function accountabilityPageData(pageContent = sitePages.baseline('accountability')) {
  return {
    pageContent, pageTitle: pageContent.pageTitle,
    pageDescription: pageContent.pageDescription,
    organization: content.organization,
    supportAreas: content.supportAreas,
  };
}
router.get('/accountability', (req, res) => {
  res.render('pages/accountability', accountabilityPageData());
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
