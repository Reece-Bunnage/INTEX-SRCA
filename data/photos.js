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
 *   2. Add an entry to `photos` below (key = file name without extension).
 *   3. Put its key in a slot below, or give it a `pillar` to show it on that
 *      pillar's Our Work page (in the order listed here).
 *
 * Later this register moves into PostgreSQL with the site's content tools.
 */

// Photos from SRCA's shared folder (2026-12-01). SRCA approved any photo
// without children's faces for the site; each was checked for children.
const approvedNoChildren = {
  status: 'approved',
  confirmedBy: 'SR&C, via the project team (photos without children’s faces)',
  confirmedOn: '2026-12-01',
  note: 'Record who consented in SR&C’s consent log.',
};

const photo = (name, width, height, alt, caption, extra = {}) => ({
  name,
  width,
  height,
  alt,
  caption,
  includesChildren: false,
  consent: approvedNoChildren,
  ...extra,
});

const photos = {
  // People and places
  'village-waterfront': photo('village-waterfront', 1280, 960,
    'A waterfront village with stilt houses and a long wooden jetty, backed by palm-covered hills.',
    'A waterfront village in the Solomon Islands.'),
  'founders-wash-station': photo('founders-wash-station', 960, 1280,
    'SR&C founders Corey and Janis Lindley stand with a community member beside a large blue water tank and a concrete washing sink.',
    'Founders Corey and Janis Lindley at a completed WASH station.'),
  'office-team': photo('office-team', 1280, 960,
    'About twenty adults from the SR&C team pose together in an office.',
    'The SR&C office team.'),
  'community-member': photo('community-member', 964, 1280,
    'A smiling woman stands beside a flowering hedge, holding a tote bag.',
    'A community member.'),
  'crew-at-tank': photo('crew-at-tank', 1280, 960,
    'A work crew in high-visibility shirts gathers beside a newly built washroom and a water tank.',
    'A work crew at a completed water tank.'),

  // Basic human needs: homes, water and sanitation
  'home-repair-before': photo('home-repair-before', 1280, 960,
    'Before: a small house with rusted, patched corrugated iron walls and a sagging roof.',
    'Home repair, before.', { pillar: 'basic-needs' }),
  'home-repair-after': photo('home-repair-after', 960, 720,
    'After: a rebuilt raised home with bright blue walls, a red-brown veranda and a water tank beside it.',
    'Home repair, after.', { pillar: 'basic-needs' }),
  'tank-carry': photo('tank-carry', 720, 1280,
    'A crew pushes a large water tank up a steep, muddy slope toward a raised house.',
    'Carrying a water tank up to a hillside home.', { pillar: 'basic-needs' }),
  'water-tank-crew': photo('water-tank-crew', 960, 1280,
    'A work crew stands in front of a new water tank donated by The Church of Jesus Christ of Latter-day Saints.',
    'The crew at a newly installed water tank.', { pillar: 'basic-needs' }),
  'water-tank-installed': photo('water-tank-installed', 960, 1280,
    'A new water tank on a concrete-block base beside a small building.',
    'A newly installed water tank.', { pillar: 'basic-needs' }),
  'tank-donated': photo('tank-donated', 960, 1280,
    'Three adults stand in front of a large water tank labelled as donated by The Church of Jesus Christ of Latter-day Saints.',
    'A donated water tank.', { pillar: 'basic-needs' }),
  'home-construction': photo('home-construction', 960, 1280,
    'The timber frame of a new raised house under construction, with a worker nearby.',
    'A new home under construction.', { pillar: 'basic-needs' }),
  'new-bathroom': photo('new-bathroom', 960, 1280,
    'Inside a newly built bathroom with a shower, toilet and louvred window.',
    'A newly built bathroom.', { pillar: 'basic-needs' }),

  // Job creation: SRCA staff, crews and classes
  'field-officers': photo('field-officers', 960, 1280,
    'Two SR&C field officers in matching blue polo shirts smile on a veranda, one holding a phone.',
    'SR&C field officers.', { pillar: 'job-creation' }),
  'business-class': photo('business-class', 1280, 960,
    'Women sit around a table with notebooks and phones during a small business class.',
    'A small business class.', { pillar: 'job-creation' }),
  // Farming & gardens. A stock photo from the internet, NOT an SR&C photo: it
  // illustrates the farming pilot, which has not started. Cropped to leave out
  // the people in it (the full photo shows children and is not on the site).
  // Before launch, confirm the licence allows this use, or replace it with a
  // photo of SR&C's own farm or gardens.
  'farming-garden': photo('farming-garden', 1190, 892,
    'A hillside garden with pineapple plants, papaya and banana palms beside a dirt path, with forested hills behind.',
    'A hillside garden (illustrative photo).', {
      consent: {
        status: 'approved',
        confirmedBy: 'Project team (internet photo, cropped so no people are shown)',
        confirmedOn: '2026-12-01',
        note: 'Internet photo, not taken by SR&C. Check the licence before launch, or replace it.',
      },
    }),
  'construction-crew': photo('construction-crew', 960, 1280,
    'A crew lays a concrete-block foundation on a steep, rocky building site.',
    'A crew at work on an SR&C project.', { pillar: 'job-creation' }),
};

// Places on the site that take one photo. null shows a labelled placeholder
// describing the kind of photo that fits.
const slots = {
  'home-hero': {
    photo: 'village-waterfront',
    hint: 'Home page lead photo: a community scene, such as adults at work, homes or a project. No children’s faces.',
  },
  'about-founders': {
    photo: 'founders-wash-station',
    hint: 'Corey and Janis, SR&C’s founders, with adults from the community. No children’s faces.',
  },
  'about-team': {
    photo: 'office-team',
    hint: 'The SR&C team. No children’s faces.',
  },
  'our-work-band': {
    photo: 'crew-at-tank',
    hint: 'A wide photo of SR&C’s work: a project site, a team, or a landscape. No children’s faces.',
  },

  // Our Work cards. A pillar with no photo keeps its illustration; a business
  // with no photo shows the labelled placeholder.
  'our-work-education': {
    photo: 'field-officers',
    hint: 'Education: a school building, an empty classroom, or books and supplies. No children’s faces.',
  },
  'our-work-basic-needs': {
    photo: 'home-repair-after',
    hint: 'Basic human needs: a repaired home, a water tank or a WASH station. No children’s faces.',
  },
  'our-work-job-creation': {
    photo: 'construction-crew',
    hint: 'Job creation: SR&C crews or staff at work. No children’s faces.',
  },
  'business-cafe-shave-ice': {
    photo: 'community-member',
    hint: 'The café / shave ice shop, its site, or the SR&C women’s team who lead it.',
  },
  'business-farming-gardens': {
    photo: 'farming-garden',
    hint: 'Chickens, pigs, crops or gardens from the farming pilot.',
  },
  'business-her-project': {
    photo: 'business-class',
    hint: 'The HER Project workshop or the pads women make. No children’s faces.',
  },
};

const WIDTHS = [640, 1280];

/** A photo ready for templates, or null if it isn't approved or shows children. */
function getPhoto(key) {
  const entry = photos[key];
  if (!entry || entry.includesChildren || entry.consent.status !== 'approved') return null;
  // width/height are the largest web copy's real size. Copies fit a square
  // box and are never enlarged, so a tall or small photo's files are narrower
  // than their names suggest. srcset needs each file's real width.
  const longSide = Math.max(entry.width, entry.height);
  const widthRatio = entry.width / longSide;
  return {
    ...entry,
    src: `/img/photos/${entry.name}-640.jpg`,
    srcset: WIDTHS.map((w) => `/img/photos/${entry.name}-${w}.jpg ${Math.round(Math.min(w, longSide) * widthRatio)}w`).join(', '),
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
