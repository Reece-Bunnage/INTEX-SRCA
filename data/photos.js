/**
 * Photo register and photo slots.
 *
 * RULE: the public site never shows children's faces. A photo marked
 * includesChildren: true is never displayed, whatever its consent status.
 * Photos showing children go in photos/withheld/ (git-ignored), not here.
 *
 * A photo appears on the site only when its consent status is 'approved'.
 * Set status to 'withdrawn' to take it off the site immediately.
 *
 * To add a photo:
 *   1. Put the original in photos/originals/ and run `npm run photos`.
 *   2. Add an entry to `photos` below (name = file name without extension).
 *   3. Put its key in a slot below, or give it a `pillar` to show it on that
 *      pillar's Our Work page.
 *
 * Later this register moves into PostgreSQL with the site's content tools.
 */

const photos = {
  'community-member': {
    name: 'community-member',
    width: 964,
    height: 1280,
    alt: 'A smiling woman stands beside a flowering hedge, holding a tote bag.',
    caption: 'A community member.',
    includesChildren: false,
    consent: {
      status: 'approved',
      confirmedBy: 'SRCA, confirmed to the project team',
      confirmedOn: '2026-12-01',
      note: 'Record who gave consent in SRCA’s consent log.',
    },
  },
  'home-repair-before': {
    name: 'home-repair-before',
    width: 1280,
    height: 960,
    alt: 'Before: a small house with rusted, patched corrugated iron walls and a sagging roof.',
    caption: 'Home repair, before.',
    includesChildren: false,
    pillar: 'basic-needs',
    consent: {
      status: 'approved',
      confirmedBy: 'SRCA project team (no people shown)',
      confirmedOn: '2026-12-01',
      note: 'Confirm the household agreed to share photos of their home.',
    },
  },
  'home-repair-after': {
    name: 'home-repair-after',
    width: 960,
    height: 720,
    alt: 'After: a rebuilt raised home with bright blue walls, a red-brown veranda and a water tank beside it.',
    caption: 'Home repair, after.',
    includesChildren: false,
    pillar: 'basic-needs',
    consent: {
      status: 'approved',
      confirmedBy: 'SRCA project team (no people shown)',
      confirmedOn: '2026-12-01',
      note: 'Confirm the household agreed to share photos of their home.',
    },
  },
};

// Places on the site that take one photo. null shows a labelled placeholder
// describing the kind of photo that fits.
const slots = {
  'home-hero': {
    photo: null,
    hint: 'Home page lead photo: a community scene, such as adults at work, homes or a project. No children’s faces.',
  },
  'about-founders': {
    photo: null,
    hint: 'Corey and Janis, SRCA’s founders, with adults from the community. No children’s faces.',
  },
  'about-community': {
    photo: 'community-member',
    hint: 'A community member or SRCA staff. No children’s faces.',
  },
  'our-work-band': {
    photo: null,
    hint: 'A wide photo of SRCA’s work: a project site, a team, or a landscape. No children’s faces.',
  },
};

const WIDTHS = [640, 1280];

/** A photo ready for templates, or null if it isn't approved or shows children. */
function getPhoto(key) {
  const photo = photos[key];
  if (!photo || photo.includesChildren || photo.consent.status !== 'approved') return null;
  // width/height are the largest web copy's real size. Copies fit a square
  // box and are never enlarged, so a tall or small photo's files are narrower
  // than their names suggest. srcset needs each file's real width.
  const longSide = Math.max(photo.width, photo.height);
  const widthRatio = photo.width / longSide;
  return {
    ...photo,
    src: `/img/photos/${photo.name}-640.jpg`,
    srcset: WIDTHS.map((w) => `/img/photos/${photo.name}-${w}.jpg ${Math.round(Math.min(w, longSide) * widthRatio)}w`).join(', '),
  };
}

/** A slot's photo (or null) and the hint shown on its placeholder. */
function getSlot(name) {
  const slot = slots[name];
  if (!slot) throw new Error(`Unknown photo slot: ${name}`);
  return { photo: slot.photo ? getPhoto(slot.photo) : null, hint: slot.hint };
}

/** Approved photos for one pillar's Our Work page. */
function getPillarPhotos(pillar) {
  return Object.keys(photos)
    .filter((key) => photos[key].pillar === pillar)
    .map(getPhoto)
    .filter(Boolean);
}

module.exports = { photos, slots, getPhoto, getSlot, getPillarPhotos };
