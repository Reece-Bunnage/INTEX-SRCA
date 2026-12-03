/**
 * Static files (CSS, JavaScript, Bootstrap, Leaflet, images) and how long
 * browsers may keep them.
 *
 * Templates link stylesheets and page scripts with asset('/css/site.css'),
 * which adds ?v=<fingerprint>. The fingerprint is a hash of every file in
 * public/css and public/js plus the Bootstrap and Leaflet versions, worked out
 * when the server starts, so any deploy that changes them changes every
 * address. Browsers keep fingerprinted files for a year and never re-check
 * them, which saves a round trip per file on each page load (slow
 * connections feel that most).
 *
 * Scripts that other scripts import (import './store.js') can't carry the
 * fingerprint, so files without it are still re-checked on every use, and
 * old and new code never mix. Images are kept for a day.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const YEAR = 365 * 24 * 60 * 60;
const DAY = 24 * 60 * 60;

function filesIn(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });
}

function fingerprint() {
  const hash = crypto.createHash('sha256');
  for (const file of [...filesIn(path.join(ROOT, 'public', 'css')), ...filesIn(path.join(ROOT, 'public', 'js'))].sort()) {
    hash.update(path.relative(ROOT, file));
    hash.update(fs.readFileSync(file));
  }
  for (const pkg of ['bootstrap', 'leaflet']) {
    hash.update(`${pkg}@${require(`${pkg}/package.json`).version}`);
  }
  return hash.digest('base64url').slice(0, 10);
}

const version = fingerprint();

/** The address to link a stylesheet or page script with. */
const asset = (url) => `${url}${url.includes('?') ? '&' : '?'}v=${version}`;

/** Sets Cache-Control for static files; use before express.static(..., { cacheControl: false }). */
function cacheHeaders(req, res, next) {
  if (req.query.v === version) {
    res.set('Cache-Control', `public, max-age=${YEAR}, immutable`);
  } else if (req.baseUrl === '/img') {
    res.set('Cache-Control', `public, max-age=${DAY}`);
  } else {
    // No fingerprint, or an old one: the browser checks with the server each time.
    res.set('Cache-Control', 'public, max-age=0');
  }
  next();
}

module.exports = { version, asset, cacheHeaders };
