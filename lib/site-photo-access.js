const path = require('node:path');
const sitePhotos = require('../data/site-photos');
const { photos } = require('../data/photos');
const context = require('./photo-context');
const directory = path.join(__dirname, '..', 'public', 'img', 'photos');

// Guard the files before express.static, including encoded/case/extra-slash paths.
async function images(req, res, next) {
  let canonical;
  try {
    canonical = path.posix.normalize(decodeURIComponent(req.path).replace(/\\/g, '/'))
      .split('/').map(part => part.replace(/[. ]+$/, '')).join('/').toLowerCase();
  }
  catch { return res.status(400).end(); }
  if (!canonical.startsWith('/img/photos/')) return next();
  res.set('Cache-Control', 'private, no-cache, must-revalidate');
  const match = /^\/img\/photos\/([a-z0-9-]+)-(640|1280)\.jpg$/.exec(canonical);
  if (!match) return res.status(404).set('Cache-Control', 'no-store').end();
  const rules = await sitePhotos.permissions();
  if (!sitePhotos.allowed(rules.get(match[1]))) return res.status(404).set('Cache-Control', 'no-store').end();
  if (!Object.hasOwn(photos, match[1])) {
    const stored = await sitePhotos.image(match[1], match[2]);
    if (!stored) return res.status(404).set('Cache-Control', 'no-store').end();
    return res.type('image/jpeg').send(stored.jpeg_bytes);
  }
  return res.sendFile(`${match[1]}-${match[2]}.jpg`, { root: directory, cacheControl: false });
}
async function pages(req, res, next) {
  const rules = await sitePhotos.permissions();
  // HTML may contain a permission-controlled photo, so do not cache it.
  res.set('Cache-Control', 'private, no-store');
  context.run(rules, next);
}
module.exports = { images, pages, directory };
