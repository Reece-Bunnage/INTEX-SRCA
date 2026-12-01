const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const { mainNav } = require('./data/content');
const publicRoutes = require('./routes/public');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Security headers. upgrade-insecure-requests is turned off so the site still
// loads its CSS/JS when served over plain HTTP (local network, or a host
// before HTTPS is set up).
app.use(
  helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
  }),
);
app.use(compression());

// Defaults every view can rely on (including the error page). Routes override
// these through res.render().
app.use((req, res, next) => {
  res.locals.mainNav = mainNav;
  res.locals.pageTitle = null;
  res.locals.pageDescription =
    'Solomon Rise & Care Association supports communities in the Solomon Islands through education, clean water and shelter, and job creation.';
  res.locals.pageScripts = [];
  res.locals.isCurrent = (href) =>
    href === '/' ? req.path === '/' : req.path === href || req.path.startsWith(`${href}/`);
  next();
});

app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/bootstrap', express.static(path.join(__dirname, 'node_modules', 'bootstrap', 'dist')));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));

app.use(publicRoutes);

app.use((req, res) => {
  res.status(404).render('pages/not-found', { pageTitle: 'Page not found' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).render('pages/error', { pageTitle: 'Something went wrong' });
});

module.exports = app;
