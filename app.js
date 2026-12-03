const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const { navGroups } = require('./data/content');
const pageRoutes = require('./routes/pages');
const inquiryRoutes = require('./routes/inquiries');
const universityProjectRoutes = require('./routes/university-projects');
const staffAuthRoutes = require('./routes/staff-auth');
const workRoutes = require('./routes/work');
const officeRoutes = require('./routes/office');
const siteEditorRoutes = require('./routes/site-editor');
const crmRoutes = require('./routes/crm');
const donorUpdateRoutes = require('./routes/donor-updates');
const { asset, cacheHeaders } = require('./lib/assets');
const sitePhotoAccess = require('./lib/site-photo-access');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.locals.cmsSectionTypes = require('./data/site-sections').types;
app.locals.getSitePhoto = require('./data/photos').getPhoto;
app.locals.asset = asset;

// Beanstalk can check the web process without querying Aurora.
app.get('/health', (_req, res) => res.status(200).type('text/plain').send('ok'));

// Security headers. upgrade-insecure-requests is turned off so the site still
// loads its CSS/JS when served over plain HTTP (local network, or a host
// before HTTPS is set up).
app.use(
  helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null, imgSrc: ["'self'", 'data:', 'https://tile.openstreetmap.org'] } },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
);
app.use(compression());

// Defaults every view can rely on (including the error page). Routes override
// these through res.render().
app.use((req, res, next) => {
  res.locals.navGroups = navGroups;
  res.locals.pageTitle = null;
  res.locals.pageDescription =
    'Solomon Rise & Care Association supports communities in the Solomon Islands through education, clean water and shelter, and job creation.';
  res.locals.pageScripts = [];
  res.locals.isCurrent = (href) =>
    href === '/' ? req.path === '/' : req.path === href || req.path.startsWith(`${href}/`);
  next();
});

// Static files: see lib/assets.js for how long browsers keep them.
const staticFiles = { cacheControl: false };
app.use(sitePhotoAccess.images);
app.use(['/css', '/js', '/img', '/vendor'], cacheHeaders);
app.use(express.static(path.join(__dirname, 'public'), staticFiles));
app.use('/vendor/bootstrap', express.static(path.join(__dirname, 'node_modules', 'bootstrap', 'dist'), staticFiles));
app.use('/vendor/leaflet', express.static(path.join(__dirname, 'node_modules', 'leaflet', 'dist'), staticFiles));
app.use('/office/website', express.urlencoded({ extended: false, limit: '192kb', parameterLimit: 2000 }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(sitePhotoAccess.pages);

app.use(pageRoutes);
app.use(inquiryRoutes);
app.use(universityProjectRoutes);

// Staff sign-in, the field worker workspace and the office.
app.use(staffAuthRoutes);
app.use(workRoutes);
app.use(officeRoutes);
app.use(siteEditorRoutes);
app.use(crmRoutes);
app.use(donorUpdateRoutes);

app.use((req, res) => {
  res.status(404).render('pages/not-found', { pageTitle: 'Page not found' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).render('pages/error', { pageTitle: 'Something went wrong' });
});

module.exports = app;
