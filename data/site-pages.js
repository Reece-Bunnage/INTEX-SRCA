// Temporary repository for the page editor. Replace this adapter with PostgreSQL
// later; public routes deliberately continue to read the baseline content.
const { photos, slots, getPhoto } = require('./photos');
const { pillars } = require('./content');
const { initialSections, validateSections, applyAction } = require('../lib/site-section-model');

const definitions = {
  home: {
    title: 'Home', path: '/',
    fields: [
      ['eyebrow', 'Eyebrow', 100], ['heading', 'Main heading', 180],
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

let revisions;
function reset() {
  revisions = Object.fromEntries(Object.entries(definitions).map(([key, definition]) => [key, [{
    version: 1, content: structuredClone(definition.defaults), author: 'Website baseline',
    createdAt: new Date().toISOString(), changeNote: 'Imported from the current website',
  }]]));
}
reset();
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
const history = (key) => Object.hasOwn(definitions, key) ? structuredClone(revisions[key]) : null;
const revision = (key, version) => history(key)?.find((item) => item.version === Number(version)) || null;
const latest = (key) => history(key)?.at(-1) || null;
const list = () => Object.keys(definitions).map((key) => ({ key, ...definition(key), latest: latest(key) }));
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

function save(key, body, author) {
  const result = validate(key, body);
  if (!result) return { status: 404 };
  if (!Number.isSafeInteger(Number(body.baseVersion)) || Number(body.baseVersion) !== latest(key).version) {
    return { ...result, status: 409, conflict: 'Another draft was saved since you opened this page. Copy your edits before reloading the latest draft.' };
  }
  if (Object.keys(result.errors).length) return { ...result, status: 422 };
  const item = { version: latest(key).version + 1, content: result.values, author, createdAt: new Date().toISOString(), changeNote: result.changeNote };
  revisions[key].push(structuredClone(item));
  return { status: 200, revision: structuredClone(item) };
}

module.exports = { definition, baseline, history, revision, latest, list, photoOptions, validate, save, reset };
