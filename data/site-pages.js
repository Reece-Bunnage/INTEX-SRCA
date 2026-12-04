// The website editor's pages and their saved versions (site_page_revision).
// Every save is a new version; the first is the current website's content.
// Saving makes a draft. Publishing selects a specific reviewed revision.
const audit = require('./audit');
const db = require('../db/knex');
const { photos, slots, getPhoto } = require('./photos');
const { pillars } = require('./content');
const { initialSections, validateSections, applyAction } = require('../lib/site-section-model');
const managedTypes = require('./site-content-types');
const impact = require('./impact');

const definitions = {
  home: {
    title: 'Home', path: '/',
    fields: [
      ['eyebrow', 'Above main heading', 100], ['heading', 'Main heading', 180],
      ['intro', 'Introduction (or a quote)', 800], ['introCredit', 'Who said it (leave blank if not a quote)', 150],
      ['buttonLabel', 'Main button label', 60],
    ],
    photoFields: [['heroPhoto', 'Hero photo']],
    defaults: {
      pageTitle: '', pageDescription: 'Solomon Rise & Care Association supports communities in the Solomon Islands through education, clean water and shelter, and job creation.',
      eyebrow: 'To lead is to serve', heading: 'Helping families stand on their own.',
      intro: 'The Solomon Islands people are amazing. Happy and friendly, despite a lot of need.',
      introCredit: 'President Court, Solomon Islands Honiara Mission',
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

// The Solomon Islands page (About SR&C menu): one big section about the
// islands, wantok and the people, edited like the other pages.
definitions['solomon-islands'] = {
  title: 'Solomon Islands', path: '/solomon-islands', view: 'solomon-islands', sectionGroup: 'solomon-islands',
  fields: [['heading', 'Big name at the top', 180]], photoFields: [],
  defaults: {
    pageTitle: 'Solomon Islands', heading: 'Solomon Islands',
    pageDescription: 'Welcome to the Solomon Islands: wantok, the flag, and the joy, traditions and values of the Happy Isles.',
    sections: initialSections('solomon-islands'),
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

const definition = (key) => typeof key === 'string'
  ? (Object.hasOwn(definitions, key) ? structuredClone(definitions[key]) : managedTypes.definition(key)) : null;
function baseline(key) {
  const defaults = definition(key)?.defaults;
  if (!defaults) return null;
  // Original content follows the slot register; published revisions keep their saved choices.
  if (key === 'home') defaults.heroPhoto = slots['home-hero'].photo;
  if (key === 'about') {
    defaults.teamPhoto = slots['about-team'].photo;
    defaults.foundersPhoto = slots['about-founders'].photo;
  }
  if (definition(key).pillarSlug) defaults.headerPhoto = slots[`our-work-${key}`].photo;
  // Missing or unavailable library photos render as placeholders. Import that
  // same state into editable baseline sections instead of an unsavable choice.
  for (const section of defaults.sections || []) {
    const schema = require('./site-sections').types[section.type];
    for (const [field] of schema?.photoFields || []) {
      if (section.content[field] && !getPhoto(section.content[field])) section.content[field] = '';
    }
  }
  return defaults;
}

const BASELINE_NOTE = 'Imported from the current website';

/** Saves the current website as version 1 the first time a page is opened. */
async function ensureBaseline(key) {
  const config = definition(key);
  if (!config || (config.kind && !config.seed)) return;
  const photoContext = require('../lib/photo-context');
  const defaults = photoContext.getStore() ? baseline(key)
    : photoContext.run(await require('./site-photos').permissions(), () => baseline(key));
  await db('site_page_revision')
    .insert({ page_key: key, version: 1, content: JSON.stringify(defaults), change_note: BASELINE_NOTE })
    .onConflict(['page_key', 'version']).ignore();
}

const toRevision = (row) => ({
  version: row.version, content: row.content, author: row.author_name || (row.author_staff_id ? 'Unknown' : 'Website baseline'),
  createdAt: row.created_at, changeNote: row.change_note || '',
});

/** Every version of a page, oldest first. */
async function history(key) {
  if (!definition(key)) return null;
  await ensureBaseline(key);
  const rows = await db('site_page_revision as r').leftJoin('staff_user as s', 's.staff_id', 'r.author_staff_id')
    .where('r.page_key', key).orderBy('r.version').select('r.*', 's.name as author_name');
  return rows.map(toRevision);
}
const revision = async (key, version) => (await history(key))?.find((item) => item.version === Number(version)) || null;
const latest = async (key) => (await history(key))?.at(-1) || null;
const list = () => Promise.all(Object.keys(definitions).map(async (key) => ({ key, ...definition(key), latest: await latest(key), publication: await publication(key) })));
const photoOptions = () => Object.keys(photos).map(key => ({ key, photo: getPhoto(key) })).filter(item => item.photo)
  .map(({ key, photo }) => ({ value: key, label: photo.caption || key }));

function validate(key, body) {
  const config = definition(key);
  if (!config) return null;
  if (config.kind) {
    const checked = managedTypes.validate(config, body);
    const changeNote = typeof body.changeNote === 'string' ? body.changeNote.trim() : '';
    if (changeNote.length > 200) checked.errors.changeNote = 'Use 200 characters or fewer.';
    return { ...checked, changeNote };
  }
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
  const currentVersion = current?.version || 0;
  if (body.baseVersion === '' || !Number.isSafeInteger(Number(body.baseVersion)) || Number(body.baseVersion) !== currentVersion) return conflict;
  if (Object.keys(result.errors).length) return { ...result, status: 422 };
  try {
    await db.transaction(async (trx) => {
      await trx.raw('SELECT pg_advisory_xact_lock(hashtext(?))', [`site-content:${key}`]);
      const newest = await trx('site_page_revision').where({ page_key: key }).orderBy('version', 'desc').first();
      if ((newest?.version || 0) !== currentVersion) throw Object.assign(new Error('Stale draft'), { code: '23505' });
      await trx('site_page_revision').insert({
        page_key: key, version: currentVersion + 1, content: JSON.stringify(result.values),
        author_staff_id: authorStaffId, change_note: result.changeNote || null,
      });
      await audit.log(trx, authorStaffId, 'site_page', 0, 'draft',
        `Saved ${key}, version ${currentVersion + 1}`, { pageKey: key, version: currentVersion + 1 });
    });
  } catch (error) {
    // Someone else saved the same version a moment ago.
    if (error.code === '23505') return conflict;
    throw error;
  }
  return { status: 200, revision: await revision(key, currentVersion + 1) };
}

async function publication(key) {
  const row = await db('site_page_publication').where({ page_key: key }).first();
  const events = await db('site_page_publication_event as e').leftJoin('staff_user as s', 's.staff_id', 'e.staff_id')
    .where('e.page_key', key).orderBy('e.event_id', 'desc').select('e.*', 's.name as author');
  const config = definition(key);
  return { version: row ? row.published_version : (!config?.kind || config.seed ? 1 : null),
    original: !row ? Boolean(!config?.kind || config.seed) : !config?.kind && !row.published_version,
    generation: row?.generation || 0, events };
}

async function setPublication(key, body, actorId, publish) {
  const config = definition(key);
  if (!config) return { status: 404 };
  await ensureBaseline(key);
  return db.transaction(async (trx) => {
    // Serialize report publication changes across periods as well as per entity.
    if (config.kind === 'results') await trx.raw('SELECT pg_advisory_xact_lock(hashtext(?))', ['site-results-publication']);
    await trx.raw('SELECT pg_advisory_xact_lock(hashtext(?))', [`site-content:${key}`]);
    const current = await trx('site_page_revision').where({ page_key: key }).orderBy('version', 'desc').first();
    if (!current) return { status: 404 };
    const previous = await trx('site_page_publication').where({ page_key: key }).first();
    if (String(body.baseVersion) !== String(current.version) || String(body.publicationGeneration) !== String(previous?.generation || 0)) {
      return { status: 409, conflict: 'The draft or published version changed. Reload and preview the current version before publishing.' };
    }
    if (publish) {
      const checked = validate(key, current.content);
      if (Object.keys(checked.errors).length) return { status: 422, conflict: 'This draft needs attention before publishing. Check its fields and approved photos.', errors: checked.errors };
    }
    if (!publish && config.kind === 'results') {
      const reports = await trx('site_page_publication').where('page_key', 'like', 'results:%');
      const baselineKey = `results:${impact.baselineReport().period}`;
      const active = new Set(reports.filter((row) => row.published_version).map((row) => row.page_key));
      if (!reports.some((row) => row.page_key === baselineKey)) active.add(baselineKey);
      active.delete(key);
      if (!active.size) return { status: 409, conflict: 'Publish another results report before withdrawing the last published report.' };
    }
    const version = publish ? current.version : null;
    await trx('site_page_publication').insert({ page_key: key, published_version: version,
      generation: (previous?.generation || 0) + 1, published_by: actorId, published_at: trx.fn.now() })
      .onConflict('page_key').merge();
    const affectedVersion = publish ? current.version : previous?.published_version || (config.seed || !config.kind ? 1 : null);
    await trx('site_page_publication_event').insert({ page_key: key,
      version: affectedVersion,
      action: publish ? 'published' : 'unpublished', staff_id: actorId });
    await audit.log(trx, actorId, 'site_page', 0, publish ? 'published' : 'unpublished',
      `${publish ? 'Published' : 'Unpublished'} ${key}`, { pageKey: key, version: affectedVersion });
    return { status: 200 };
  });
}

async function managedList(kind) {
  const keys = new Set(kind === 'business' ? impact.baselineBusinesses().map((item) => `business:${item.slug}`)
    : [`results:${impact.baselineReport().period}`]);
  const saved = await db('site_page_revision').distinct('page_key').where('page_key', 'like', `${kind}:%`);
  saved.forEach((row) => keys.add(row.page_key));
  return Promise.all([...keys].sort().map(async (key) => ({ key, config: definition(key), latest: await latest(key), publication: await publication(key) })));
}

async function publicSnapshot(pageKey) {
  const rows = await db('site_page_publication as p').leftJoin('site_page_revision as r', function () {
    this.on('r.page_key', '=', 'p.page_key').andOn('r.version', '=', 'p.published_version');
  }).where(function () {
    if (pageKey) this.where('p.page_key', pageKey);
    this.orWhere('p.page_key', 'like', 'business:%').orWhere('p.page_key', 'like', 'results:%');
  }).select('p.page_key', 'p.published_version', 'r.content');
  const byKey = new Map(rows.map((row) => [row.page_key, row]));
  const businesses = new Map(impact.baselineBusinesses().map((item) => [item.slug, item]));
  for (const row of rows.filter((item) => item.page_key.startsWith('business:'))) {
    const slug = row.page_key.slice(9);
    if (row.published_version) businesses.set(slug, row.content);
    else businesses.delete(slug);
  }
  const reports = rows.filter((row) => row.page_key.startsWith('results:') && row.published_version)
    .map((row) => row.content);
  const initial = impact.baselineReport();
  if (!byKey.has(`results:${initial.period}`)) reports.push(initial);
  reports.sort((a, b) => b.period.localeCompare(a.period));
  return { pageContent: byKey.get(pageKey)?.content || (pageKey ? baseline(pageKey) : null),
    businesses: [...businesses.values()].map((item) => ({ ...item, kind: 'business', pillar: 'job-creation',
      coords: { lat: item.latitude, lon: item.longitude }, image: '/img/scene-market.svg',
      imageAlt: 'Illustration of a small market stall.', started: item.started || null })),
    report: reports[0] || initial, fieldResults: await require('./field-results').publicFieldResults(reports[0] || initial) };
}

module.exports = { definition, baseline, history, revision, latest, list, photoOptions, validate, save,
  publication, setPublication, managedList, publicSnapshot };
