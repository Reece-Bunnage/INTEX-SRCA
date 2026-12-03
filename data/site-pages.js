// The website editor's pages and their saved versions (site_page_revision).
// Every save is a new version; the first is the current website's content.
// Public routes deliberately continue to read the baseline content: saving
// here makes a draft, which staff can preview.
const db = require('../db/knex');
const { photos, slots, getPhoto } = require('./photos');
const { pillars } = require('./content');
const { initialSections, validateSections, applyAction } = require('../lib/site-section-model');

const definitions = {
  home: {
    title: 'Home', path: '/',
    fields: [
      ['eyebrow', 'Above main heading', 100], ['heading', 'Main heading', 180],
      ['intro', 'Introduction', 800], ['buttonLabel', 'Main button label', 60],
    ],
    photoFields: [['heroPhoto', 'Hero photo']],
    defaults: {
      pageTitle: '', pageDescription: 'Solomon Rise & Care Association supports communities in the Solomon Islands through education, clean water and shelter, and job creation.',
      eyebrow: 'To lead is to serve', heading: 'Helping families stand on their own.',
      intro: 'We are Solomon Rise & Care Association. We work alongside communities in the Solomon Islands to help everyday progress take root.',
      buttonLabel: 'Get Involved', heroPhoto: slots['home-hero'].photo,
    },
  },
  about: {
    sectionGroup: 'about',
    title: 'About Us', path: '/about',
    fields: [
      ['heading', 'Main heading', 180], ['intro', 'Introduction', 800],
      ['mission', 'Mission', 2000],
    ],
    photoFields: [['teamPhoto', 'Team photo'], ['foundersPhoto', 'Founders photo']],
    defaults: {
      pageTitle: 'About Us', pageDescription: 'Who SR&C is: our history, mission, leadership, legal status and partners.',
      heading: 'Helping families build lives with dignity and self-reliance.',
      intro: 'Solomon Rise and Care Association (SR&C) supports families in the Solomon Islands through education, safer homes, clean water, and humanitarian assistance.',
      mission: 'SR&C’s mission is to help families access education, safe and dignified housing, clean water, and support during emergencies. Its work is guided by faith, humility, and a goal of lasting change, one family at a time.',
      teamPhoto: slots['about-team'].photo, foundersPhoto: slots['about-founders'].photo,
      sections: initialSections('about'),
    },
  },
};

definitions.accountability = {
  title: 'Accountability', path: '/accountability', view: 'accountability', sectionGroup: 'accountability',
  fields: [['heading', 'Main heading', 180], ['intro', 'Introduction', 800]], photoFields: [],
  defaults: {
    pageTitle: 'Accountability', pageDescription: 'How SR&C is funded and run: funding, reporting, where support goes, governance and plans.',
    heading: 'How SR&C is funded and run.',
    intro: 'SR&C’s funding, reporting, programs and governance, from its Company Profile and program data, November 2026.',
    sections: initialSections('accountability'),
  },
};
for (const pillar of pillars) {
  definitions[pillar.slug] = {
    title: pillar.title, path: `/our-work/${pillar.slug}`, view: 'our-work-pillar', pillarSlug: pillar.slug, sectionGroup: pillar.slug,
    fields: [['heading', 'Main heading', 180], ['intro', 'Introduction', 800]], photoFields: [['headerPhoto', 'Header photo']],
    defaults: {
      pageTitle: pillar.title, pageDescription: pillar.intro, heading: pillar.title, intro: pillar.intro,
      headerPhoto: slots[`our-work-${pillar.slug}`].photo, sections: initialSections(pillar.slug),
    },
  };
}

const definition = (key) => Object.hasOwn(definitions, key) ? structuredClone(definitions[key]) : null;
function baseline(key) {
  const defaults = definition(key)?.defaults;
  if (!defaults) return null;
  // Public pages retain the live slot register until publishing is connected.
  if (key === 'home') defaults.heroPhoto = slots['home-hero'].photo;
  if (key === 'about') {
    defaults.teamPhoto = slots['about-team'].photo;
    defaults.foundersPhoto = slots['about-founders'].photo;
  }
  if (definitions[key].pillarSlug) defaults.headerPhoto = slots[`our-work-${key}`].photo;
  return defaults;
}

const BASELINE_NOTE = 'Imported from the current website';

/** Saves the current website as version 1 the first time a page is opened. */
async function ensureBaseline(key) {
  await db('site_page_revision')
    .insert({ page_key: key, version: 1, content: JSON.stringify(definitions[key].defaults), change_note: BASELINE_NOTE })
    .onConflict(['page_key', 'version']).ignore();
}

const toRevision = (row) => ({
  version: row.version, content: row.content, author: row.author_name || (row.author_staff_id ? 'Unknown' : 'Website baseline'),
  createdAt: row.created_at, changeNote: row.change_note || '',
});

/** Every version of a page, oldest first. */
async function history(key) {
  if (!Object.hasOwn(definitions, key)) return null;
  await ensureBaseline(key);
  const rows = await db('site_page_revision as r').leftJoin('staff_user as s', 's.staff_id', 'r.author_staff_id')
    .where('r.page_key', key).orderBy('r.version').select('r.*', 's.name as author_name');
  return rows.map(toRevision);
}
const revision = async (key, version) => (await history(key))?.find((item) => item.version === Number(version)) || null;
const latest = async (key) => (await history(key))?.at(-1) || null;
const list = () => Promise.all(Object.keys(definitions).map(async (key) => ({ key, ...definition(key), latest: await latest(key) })));
const photoOptions = () => Object.keys(photos).filter((key) => getPhoto(key)).map((key) => ({ value: key, label: photos[key].caption || key }));

function validate(key, body) {
  const config = definition(key);
  if (!config) return null;
  const errors = {};
  const values = {};
  for (const [name, label, max] of [...config.fields, ['pageTitle', 'Browser title', 150], ['pageDescription', 'Search description', 400]]) {
    const value = typeof body[name] === 'string' ? body[name].trim() : '';
    values[name] = value;
    if (!value && name !== 'pageTitle') errors[name] = `Enter ${label.toLowerCase()}.`;
    if (value.length > max) errors[name] = `Use ${max} characters or fewer.`;
  }
  for (const [name] of config.photoFields) {
    values[name] = typeof body[name] === 'string' ? body[name] : '';
    if (values[name] && !getPhoto(values[name])) errors[name] = 'Choose an approved photo or the placeholder.';
  }
  const changeNote = typeof body.changeNote === 'string' ? body.changeNote.trim() : '';
  if (changeNote.length > 200) errors.changeNote = 'Use 200 characters or fewer.';
  if (config.sectionGroup) {
    const checked = validateSections(config.sectionGroup, body);
    values.sections = checked.sections;
    Object.assign(errors, checked.errors);
    if (!Object.keys(errors).length) {
      const error = applyAction(config.sectionGroup, values.sections, body.sectionAction);
      if (error) errors.sections = error;
    }
  }
  return { values, errors, changeNote };
}

/** Saves a new version. `baseVersion` must still be the latest, or nothing is saved. */
async function save(key, body, authorStaffId) {
  const result = validate(key, body);
  if (!result) return { status: 404 };
  const current = await latest(key);
  const conflict = { ...result, status: 409, conflict: 'Another draft was saved since you opened this page. Copy your edits before reloading the latest draft.' };
  if (!Number.isSafeInteger(Number(body.baseVersion)) || Number(body.baseVersion) !== current.version) return conflict;
  if (Object.keys(result.errors).length) return { ...result, status: 422 };
  try {
    await db('site_page_revision').insert({
      page_key: key, version: current.version + 1, content: JSON.stringify(result.values),
      author_staff_id: authorStaffId, change_note: result.changeNote || null,
    });
  } catch (error) {
    // Someone else saved the same version a moment ago.
    if (error.code === '23505') return conflict;
    throw error;
  }
  return { status: 200, revision: await revision(key, current.version + 1) };
}

module.exports = { definition, baseline, history, revision, latest, list, photoOptions, validate, save };
