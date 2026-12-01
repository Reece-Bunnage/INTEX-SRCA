/**
 * Photo register.
 *
 * A photo appears on the public site only when its consent status is
 * 'approved'. Change status to 'withdrawn' to take a photo off the site
 * immediately. Photos showing children need a guardian's consent.
 *
 * Web copies are made with `npm run photos` from photos/originals/.
 * Later this register moves into PostgreSQL with the site's content tools.
 */

const photos = {
  'village-visit': {
    name: 'village-visit',
    width: 1280,
    height: 960,
    alt: 'A smiling woman kneels on a village path with a group of children and adults beside a thatched house.',
    caption: 'Visiting a village community.',
    includesChildren: true,
    consent: {
      status: 'approved',
      confirmedBy: 'SRCA, confirmed to the project team',
      confirmedOn: '2026-12-01',
      note: 'Record who gave consent, including guardians, in SRCA’s consent log.',
    },
  },
  'founders-community': {
    name: 'founders-community',
    width: 1280,
    height: 960,
    alt: 'SRCA founders Corey and Janis, wearing flower leis, stand with a large group of community members on a beach beneath a big tree.',
    caption: 'SRCA founders Corey and Janis with community members.',
    includesChildren: true,
    consent: {
      status: 'approved',
      confirmedBy: 'SRCA, confirmed to the project team',
      confirmedOn: '2026-12-01',
      note: 'Record who gave consent, including guardians, in SRCA’s consent log.',
    },
  },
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
  'children-beach': {
    name: 'children-beach',
    width: 1280,
    height: 960,
    alt: 'Children sit together on a dark-sand beach, with the shoreline and town behind them.',
    caption: 'Children by the shore.',
    includesChildren: true,
    consent: {
      status: 'approved',
      confirmedBy: 'SRCA, confirmed to the project team',
      confirmedOn: '2026-12-01',
      note: 'Record who gave consent, including guardians, in SRCA’s consent log.',
    },
  },

  // Pillar photos added 2026-12-01. Held as 'pending' until SRCA confirms
  // consent for these specific photos. Change status to 'approved' to publish.
  'school-classroom': {
    name: 'school-classroom',
    width: 1280,
    height: 960,
    alt: 'Students in green school uniforms sit at long desks in a classroom while a visitor leans in to talk with them.',
    caption: 'A classroom visit.',
    includesChildren: true,
    pillar: 'education',
    consent: { status: 'pending', confirmedBy: null, confirmedOn: null, note: 'Needs guardian consent for the students shown.' },
  },
  'school-visit': {
    name: 'school-visit',
    width: 1280,
    height: 960,
    alt: 'A large group of smiling students in green and blue school uniforms gathers with visiting adults outside a school.',
    caption: 'Students and visitors at a school.',
    includesChildren: true,
    pillar: 'education',
    consent: { status: 'pending', confirmedBy: null, confirmedOn: null, note: 'Needs guardian consent for the students shown.' },
  },
  'home-repair-before': {
    name: 'home-repair-before',
    width: 1280,
    height: 960,
    alt: 'Before: a small house with rusted, patched corrugated iron walls and a sagging roof.',
    caption: 'Home repair, before.',
    includesChildren: false,
    pillar: 'basic-needs',
    consent: { status: 'pending', confirmedBy: null, confirmedOn: null, note: 'Confirm the household agreed to share photos of their home.' },
  },
  'home-repair-after': {
    name: 'home-repair-after',
    width: 960,
    height: 720,
    alt: 'After: a rebuilt raised home with bright blue walls, a red-brown veranda and a water tank beside it.',
    caption: 'Home repair, after.',
    includesChildren: false,
    pillar: 'basic-needs',
    consent: { status: 'pending', confirmedBy: null, confirmedOn: null, note: 'Confirm the household agreed to share photos of their home.' },
  },
};

const WIDTHS = [640, 1280];

/** Returns a photo ready for templates, or null if it isn't approved for public use. */
function getPhoto(key) {
  const photo = photos[key];
  if (!photo || photo.consent.status !== 'approved') return null;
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

/** Photos for one pillar: those approved for the site, and how many still await consent. */
function getPillarPhotos(pillar) {
  const keys = Object.keys(photos).filter((key) => photos[key].pillar === pillar);
  const approved = keys.map(getPhoto).filter(Boolean);
  return { approved, pendingCount: keys.length - approved.length };
}

module.exports = { photos, getPhoto, getPillarPhotos };
