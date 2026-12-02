// Makes the field work app's home-screen icons from the SR&C fish mark
// (views/partials/logo-mark.ejs). Run once after changing the mark:
//   node scripts/make-app-icons.js
// Writes public/img/app-icon-192.png, app-icon-512.png, app-icon-maskable-512.png.

const path = require('node:path');
const sharp = require('sharp');

const CREAM = '#f8eedb';
// The mark's own paths, in its 12 14 128 112 coordinate box (centre 76, 70).
const MARK = `
  <path d="M20 120C38 72 78 32 122 22" fill="none" stroke="#233c31" stroke-width="7" stroke-linecap="round"/>
  <path d="M122 22v48" fill="none" stroke="#233c31" stroke-width="3" stroke-linecap="round"/>
  <path d="M122 70a18 18 0 0 1 0 30 18 18 0 0 1 0-30Z" fill="#a24730"/>
  <path d="M122 98l-10 16h20Z" fill="#a24730"/>
  <circle cx="122" cy="78" r="2.4" fill="${CREAM}"/>`;

/** The mark centred on a cream square; `scale` sets how much of the square it fills. */
const icon = (scale, radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${radius}" fill="${CREAM}"/>
  <g transform="translate(${50 - 76 * scale} ${50 - 70 * scale}) scale(${scale})">${MARK}</g>
</svg>`;

const out = (name) => path.join(__dirname, '..', 'public', 'img', name);

(async () => {
  const regular = Buffer.from(icon(0.6, 18));
  // Maskable: full-bleed background, mark inside the central safe circle (~80%).
  const maskable = Buffer.from(icon(0.45, 0));
  await sharp(regular, { density: 400 }).resize(192, 192).png().toFile(out('app-icon-192.png'));
  await sharp(regular, { density: 600 }).resize(512, 512).png().toFile(out('app-icon-512.png'));
  await sharp(maskable, { density: 600 }).resize(512, 512).png().toFile(out('app-icon-maskable-512.png'));
  console.log('Wrote app icons to public/img/');
})();
