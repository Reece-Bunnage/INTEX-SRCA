/**
 * Photo register and photo slots.
 *
 * RULE: a photo showing children (includesChildren: true) appears only when
 * its consent record has guardianConsent: true, meaning SR&C confirmed a
 * parent or guardian agreed. Children's names and home locations are never
 * published. Photos without that consent go in photos/withheld/ (git-ignored).
 *
 * A photo appears on the site only when its consent status is 'approved'.
 * Set status to 'withdrawn' to take it off the site immediately.
 *
 * To add a photo:
 *   1. Put the original in photos/originals/ and run `npm run photos`.
 *      (iPhone HEIC files must be converted to JPG first; keep raw uploads
 *      in photos/uploads/, which git ignores.)
 *   2. Add an entry to `photos` below (key = file name without extension).
 *   3. Put its key in a slot below, or give it a `pillar` to show it on that
 *      pillar's Our Work page (in the order listed here). `alsoIn: [...]` shows
 *      it in other pillars' galleries too.
 *
 * Site photo permissions and edited details are stored in PostgreSQL.
 */

// Photos from SRCA's shared folder (2026-12-01). SRCA approved any photo
// without children's faces for the site; each was checked for children.
const approvedNoChildren = {
  status: 'approved',
  confirmedBy: 'SR&C, via the project team (photos without children’s faces)',
  confirmedOn: '2026-12-01',
  note: 'Record who consented in SR&C’s consent log.',
};

// Second batch (Box folder, 2026-12-01): SR&C confirmed photos of children may be used.
const childrenApproved = {
  status: 'approved',
  confirmedBy: 'SR&C, via the project team (Box folder; photos of children confirmed for use)',
  confirmedOn: '2026-12-01',
  guardianConsent: true,
  note: 'Record each parent or guardian’s consent in SR&C’s consent log.',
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
  // Home cover: web copies saved at quality 85 with light sharpening, and the
  // page loads the 1280px copy on computers, so it looks crisp.
  'village-waterfront': photo('village-waterfront', 1280, 960,
    'A waterfront village with stilt houses and a long wooden jetty, backed by palm-covered hills.',
    'A waterfront village in the Solomon Islands.'),
  'founders-wash-station': photo('founders-wash-station', 960, 1280,
    'SR&C founders Corey and Janis Lindley stand with a community member beside a large blue water tank and a concrete washing sink.',
    'Founders Corey and Janis Lindley at a completed WASH station.'),
  'office-team': photo('office-team', 1280, 960,
    'About twenty adults from the SR&C team pose together in an office.',
    'The SR&C office team.'),
  // Solomon Islands page. From the Box folder; use confirmed 2026-12-03
  // (Photo permission record: sql/migrations/020_flag_photo_permission.sql).
  // Web copies use quality 84 (the original is already compressed).
  'flag-day-women': photo('flag-day-women', 1280, 853,
    'A group of smiling women dressed in the blue, green and yellow of the Solomon Islands flag, with flowers in their hair.',
    'Dressed in the colours of the flag.'),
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
  'construction-crew': photo('construction-crew', 960, 1280,
    'A crew lays a concrete-block foundation on a steep, rocky building site.',
    'A crew at work on an SR&C project.', { pillar: 'job-creation' }),

  // Second batch from SR&C's Box folder (2026-12-01). SR&C confirmed the photos
  // of children in that folder may be used; they are marked includesChildren
  // with guardianConsent recorded. No child is named.
  'boardwalk-carry': photo('boardwalk-carry', 960, 1280,
    'A young woman carries a small child on her shoulders along a narrow plank boardwalk through tall green grass.',
    'Walking home along a village boardwalk.', { includesChildren: true, consent: childrenApproved }),
  // Added 2026-12-03, from the same Box folder (confirmed by the team).
  // Web copies are cropped square around the girls and the tap.
  'handwashing-at-tank': photo('handwashing-at-tank', 1273, 1273,
    'Two girls wash their hands at the tap of a large blue water tank donated by The Church of Jesus Christ of Latter-day Saints.',
    'Washing hands at a WASH station water tank.', { includesChildren: true, consent: childrenApproved }),
  'donated-water-tanks': photo('donated-water-tanks', 1280, 853,
    'A row of new blue water tanks, each stencilled "Donated by The Church of Jesus Christ of Latter-day Saints", with palm trees behind.',
    'New water tanks ready for WASH stations.'),
  'classroom-blocks': photo('classroom-blocks', 1280, 853,
    'A young girl in a white dress plays with large coloured blocks on a classroom floor while a woman helps other children draw.',
    'Young children learning through play in a classroom.', { includesChildren: true, consent: childrenApproved }),
  'girls-at-school-desk': photo('girls-at-school-desk', 1280, 853,
    'Two young girls sit at a wooden school desk in a yellow classroom, one smiling while she colours, with women and children behind them.',
    'Young students at their school desk.', { includesChildren: true, consent: childrenApproved }),
  'children-hammock': photo('children-hammock', 960, 1280,
    'Three smiling children sit together on a blue hammock in a garden under banana plants.',
    'Children at home in a village garden.', { includesChildren: true, consent: childrenApproved }),
  'children-boat-beach': photo('children-boat-beach', 960, 1280,
    'A group of children crouch in front of a white boat on a pebble beach, with the sea behind them.',
    'Children by a boat on the beach.', { pillar: 'education', includesChildren: true, consent: childrenApproved }),
  'children-black-sand': photo('children-black-sand', 1280, 960,
    'Children sit and play on a black-sand beach, with the sea and a town in the distance.',
    'Children on the beach.', { pillar: 'education', includesChildren: true, consent: childrenApproved }),
  'children-tree': photo('children-tree', 960, 1280,
    'Three boys climb a flowering frangipani tree beside a dirt road.',
    'Children climbing a frangipani tree.', { pillar: 'education', includesChildren: true, consent: childrenApproved }),
  'children-rocky-beach': photo('children-rocky-beach', 960, 1280,
    'Two boys stand on a rocky beach holding a carved wooden board, with waves and rocks behind them.',
    'Children on a rocky beach.', { pillar: 'education', includesChildren: true, consent: childrenApproved }),
  'water-at-home': photo('water-at-home', 960, 1280,
    'A woman stands beside a large water tank and colourful buckets outside a raised green house.',
    'Water storage beside a family home.', { pillar: 'basic-needs', consent: childrenApproved }),
  'fetching-water': photo('fetching-water', 960, 1280,
    'Two smiling girls stand with water containers beside a raised wooden house with laundry hanging underneath.',
    'Collecting water at home.', { pillar: 'basic-needs', includesChildren: true, consent: childrenApproved }),
  'porch-elder': photo('porch-elder', 960, 1280,
    'An older woman sits on the wooden porch of her home while two dogs sleep nearby.',
    'At home on the porch.', { pillar: 'basic-needs', consent: childrenApproved }),
  'home-frame': photo('home-frame', 960, 1280,
    'A woman stands inside a timber house frame, its walls and roof open to the sky.',
    'A timber home with its walls open.', { pillar: 'basic-needs', consent: childrenApproved }),
  'foundation-blocks': photo('foundation-blocks', 960, 1280,
    'A crew lays concrete blocks for a foundation on a hillside building site.',
    'An SR&C crew laying a foundation.', { pillar: 'job-creation', consent: childrenApproved }),
  // Added by the project team (2026-12-02). Seen from behind; no face shown.
  'wheelchair-support': photo('wheelchair-support', 1280, 853,
    'A man in a hat, seen from behind, sits in a wheelchair with The Church of Jesus Christ of Latter-day Saints printed on its back.',
    'A man in a wheelchair.', { consent: childrenApproved }),
  'concrete-crew': photo('concrete-crew', 960, 1280,
    'Workers mix and spread concrete for a foundation on a rocky hillside building site.',
    'Laying a concrete foundation.', { pillar: 'job-creation', consent: childrenApproved }),
};

// Places on the site that take one photo. null shows a labelled placeholder
// describing the kind of photo that fits.
const slots = {
  'home-hero': {
    photo: 'village-waterfront',
    hint: 'Home page lead photo: a community scene, such as people at work, homes or a project.',
  },
  'about-founders': {
    photo: 'founders-wash-station',
    hint: 'Corey and Janis, SR&C’s founders, with people from the community.',
  },
  'about-team': {
    photo: 'office-team',
    hint: 'The SR&C team.',
  },
  'our-work-band': {
    photo: 'crew-at-tank',
    hint: 'A wide photo of SR&C’s work: a project site, a team, or a landscape.',
  },

  // Our Work cards. A pillar with no photo keeps its illustration; a business
  // with no photo shows the labelled placeholder.
  'our-work-education': {
    photo: 'classroom-blocks',
    hint: 'Education: students, a school, or books and supplies. Photos of children need a parent or guardian’s consent.',
  },
  'our-work-basic-needs': {
    photo: 'wheelchair-support',
    hint: 'Basic human needs: a repaired home, a water tank or a WASH station.',
  },
  'our-work-job-creation': {
    photo: 'foundation-blocks',
    hint: 'Job creation: SR&C crews or staff at work.',
  },
  'business-cafe-shave-ice': {
    photo: 'community-member',
    hint: 'The café / shave ice shop, its site, or the SR&C women’s team who lead it.',
  },
  'business-farming-gardens': {
    photo: 'boardwalk-carry',
    hint: 'Chickens, pigs, crops or gardens from the farming pilot.',
  },
  'business-her-project': {
    photo: 'business-class',
    hint: 'The HER Project workshop or the pads women make.',
  },
};

const WIDTHS = [640, 1280];

/** A photo ready for templates, or null if it isn't approved or shows children. */
function getPhoto(key) {
  let entry = photos[key];
  const rules = require('../lib/photo-context').getStore();
  if (rules) {
    const row = rules.get(key);
    if (!require('./site-photos').allowed(row)) return null;
    if (!entry && row.width && row.height) entry = {
      name: key, width: row.width, height: row.height,
      consent: { status: 'approved' },
    };
    if (entry) entry = { ...entry, caption: row.caption, alt: row.alt_text, includesChildren: row.includes_children,
      consent: { ...entry.consent, status: 'approved', guardianConsent: row.guardian_consent } };
  }
  if (!entry || entry.consent.status !== 'approved') return null;
  if (entry.includesChildren && !entry.consent.guardianConsent) return null;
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
    .filter((key) => photos[key].pillar === pillar || (photos[key].alsoIn || []).includes(pillar))
    .map(getPhoto)
    .filter(Boolean);
}

const libraryKeys = () => [...new Set([...Object.keys(photos), ...(require('../lib/photo-context').getStore()?.keys() || [])])];
module.exports = { photos, slots, getPhoto, getSlot, getPillarPhotos, libraryKeys };
