/**
 * The Express application: everything the website does is wired up here.
 *
 * A request flows through this file from top to bottom:
 *   1. health check (for the hosting service),
 *   2. security headers and compression,
 *   3. shared values every page uses (menu, page title, scripts),
 *   4. static files (CSS, JavaScript, images),
 *   5. form parsing,
 *   6. the public site routes, then the staff (admin) routes,
 *   7. "page not found", and finally the error page.
 * index.js starts it; the tests import it directly.
 */

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const { navGroups } = require('./data/content');
// Public website routes
const pageRoutes = require('./routes/pages');
const inquiryRoutes = require('./routes/inquiries');
const universityProjectRoutes = require('./routes/university-projects');
// Staff routes: sign-in, the field worker app, and the office (admin site)
const staffAuthRoutes = require('./routes/staff-auth');
const workRoutes = require('./routes/work');
const officeRoutes = require('./routes/office');
const siteEditorRoutes = require('./routes/site-editor');
const crmRoutes = require('./routes/crm');
const donorUpdateRoutes = require('./routes/donor-updates');
const { asset, cacheHeaders } = require('./lib/assets');
const honiara = require('./lib/honiara');
const sitePhotoAccess = require('./lib/site-photo-access');

const app = express();

// Pages are EJS templates in views/. These app.locals are available in
// every template: website-editor section types, the photo register lookup,
// and asset() (adds a version to CSS/JS links so browsers get new copies).
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
// The kinds of page sections the website editor can show (text, photo...).
app.locals.cmsSectionTypes = require('./data/site-sections').types;
// Look up an approved photo by name; returns nothing if it lacks permission.
app.locals.getSitePhoto = require('./data/photos').getPhoto;
app.locals.asset = asset;

// Beanstalk can check the web process without querying Aurora.
app.get('/health', (_req, res) => res.status(200).type('text/plain').send('ok'));

// Security headers. upgrade-insecure-requests is turned off so the site still
// loads its CSS/JS when served over plain HTTP (local network, or a host
// before HTTPS is set up).
app.use(
  helmet({
    // Content Security Policy: the browser only runs scripts from this site and
    // only shows images from this site, data: images and the map tile server.
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null, imgSrc: ["'self'", 'data:', 'https://tile.openstreetmap.org'] } },
    // When a visitor follows a link to another site, only send our domain,
    // never the full address of the page they were on.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
);
// Shrink pages before sending them (faster on slow phone connections).
app.use(compression());

// Defaults every view can rely on (including the error page). Routes override
// these through res.render().
app.use((req, res, next) => {
  // The public site menu (Home, About SR&C, Get Involved, Contact Us).
  res.locals.navGroups = navGroups;
  res.locals.pageTitle = null;
  res.locals.pageDescription =
    'Solomon Rise & Care Association supports communities in the Solomon Islands through education, clean water and shelter, and job creation.';
  // Pages add their own browser scripts here (e.g. the map).
  res.locals.pageScripts = [];
  // "Right now in Honiara" in the footer: day/time and saved weather (lib/honiara.js).
  res.locals.honiara = { now: honiara.nowText(), weather: honiara.weather(), timeZone: honiara.TIME_ZONE };
  // Used by the menu to underline the page the visitor is on.
  res.locals.isCurrent = (href) =>
    href === '/' ? req.path === '/' : req.path === href || req.path.startsWith(`${href}/`);
  next();
});

// Static files: see lib/assets.js for how long browsers keep them.
// lib/assets.js sets the cache rules instead of Express's defaults.
const staticFiles = { cacheControl: false };
// Photos withdrawn in Photo permission are not served (lib/site-photo-access).
app.use(sitePhotoAccess.images);
// Browsers may keep CSS, JS and images for a long time; asset() links change
// whenever a file changes, so visitors always get the newest copy.
app.use(['/css', '/js', '/img', '/vendor'], cacheHeaders);
app.use(express.static(path.join(__dirname, 'public'), staticFiles));
// Bootstrap (layout/styles) and Leaflet (the impact map) come from node_modules.
app.use('/vendor/bootstrap', express.static(path.join(__dirname, 'node_modules', 'bootstrap', 'dist'), staticFiles));
app.use('/vendor/leaflet', express.static(path.join(__dirname, 'node_modules', 'leaflet', 'dist'), staticFiles));
// Read submitted forms into req.body. The website editor sends larger forms
// (whole pages of text), so it gets a bigger limit than everything else.
app.use('/office/website', express.urlencoded({ extended: false, limit: '192kb', parameterLimit: 2000 }));
// Every other form: small limit, which also helps against oversized spam.
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(sitePhotoAccess.pages);

// Public website: content pages, the inquiry form, University Projects.
app.use(pageRoutes);
app.use(inquiryRoutes);
app.use(universityProjectRoutes);

// Staff sign-in, the field worker workspace and the office.
// Sign-in, sign-out, Google sign-in and two-step codes (routes/staff-auth.js).
app.use(staffAuthRoutes);
// The field worker phone app at /work (routes/work.js).
app.use(workRoutes);
// The admin site at /office (routes/office.js).
app.use(officeRoutes);
// The Website editor at /office/website (routes/site-editor.js).
app.use(siteEditorRoutes);
// Contact records at /office/contacts (routes/crm.js).
app.use(crmRoutes);
// Donor updates at /office/updates (routes/donor-updates.js).
app.use(donorUpdateRoutes);

// Nothing above matched the address: show the friendly "page not found" page.
app.use((req, res) => {
  res.status(404).render('pages/not-found', { pageTitle: 'Page not found' });
});

// Something went wrong while making a page: log it for developers and show
// a plain error page to the visitor (never the technical details).
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).render('pages/error', { pageTitle: 'Something went wrong' });
});

module.exports = app;
