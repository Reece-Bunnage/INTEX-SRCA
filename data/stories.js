/**
 * Success stories and the consent register, on PostgreSQL: story,
 * story_revision and consent_record, with history in audit_event.
 *
 * Every save is a new version (story_revision). A story shows on its public
 * pillar page only while it has a published version, isn't paused by a
 * withdrawal request, and any linked consent is active and covers stories.
 * That is checked on every request, so withdrawing consent takes a story off
 * the site at once.
 */

const db = require('../db/knex');
const content = require('./content');
const audit = require('./audit');
const { getPhoto, photos: photoRegister } = require('./photos');

// "Deleted" stories are hidden, not erased: the website's database account
// can't delete story rows, and the record is kept for history.
const DELETED = 'Deleted by staff';

const pillarLabel = (slug) => content.pillars.find((pillar) => pillar.slug === slug)?.title || slug;
const byNewest = (a, b) => b.createdAt.localeCompare(a.createdAt);
const validId = (id) => Number.isSafeInteger(Number(id)) && Number(id) > 0;

/** A story body is stored as text; blank lines separate paragraphs. */
const paragraphs = (body) => String(body || '').split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);

/** A photo from the site's photo register, or null if it's withdrawn or unknown. */
function storyPhoto(key) {
  const photo = key ? getPhoto(key) : null;
  return photo ? { key, src: photo.src, alt: photo.alt } : null;
}

/** Photos staff can choose for a story: the site's register, approved ones only. */
function photoLibrary() {
  return Object.keys(photoRegister).map(storyPhoto).filter(Boolean);
}

// ----------------------------------------------------------------- Consent

function toConsent(row) {
  return {
    id: row.consent_id,
    subjectName: row.subject_name || row.consented_by_name,
    subjectIsChild: row.subject_is_child,
    guardianName: row.guardian_name,
    givenBy: row.consented_by_name,
    method: row.method,
    covers: { photo: row.covers_photo, story: row.covers_story, name: row.covers_name },
    givenOn: row.consent_date,
    notes: row.notes,
    recordedBy: row.recorded_by,
    recordedByName: row.recorded_by_name || 'Unknown',
    status: row.withdrawn_at ? 'withdrawn' : 'active',
    withdrawnAt: row.withdrawn_at,
    withdrawnBy: row.withdrawn_by,
    withdrawnByName: row.withdrawn_by_name || null,
    withdrawalReason: row.withdrawal_reason,
    createdAt: row.created_at,
  };
}

const consentQuery = (knex = db) => knex('consent_record as c')
  .leftJoin('staff_user as r', 'r.staff_id', 'c.recorded_by')
  .leftJoin('staff_user as w', 'w.staff_id', 'c.withdrawn_by')
  .select('c.*', 'r.name as recorded_by_name', 'w.name as withdrawn_by_name');

async function getConsent(id, knex = db) {
  if (!validId(id)) return null;
  const row = await consentQuery(knex).where('c.consent_id', Number(id)).first();
  return row ? toConsent(row) : null;
}

/** The register, newest first, with the stories that use each consent. */
async function listConsents() {
  const [rows, uses, titles] = await Promise.all([
    consentQuery(),
    // Any version of a story that links the consent counts as using it.
    db('story_revision').whereNotNull('consent_id').distinct('consent_id', 'story_id'),
    db('story_revision').distinctOn('story_id').select('story_id', 'title').orderBy([{ column: 'story_id' }, { column: 'version', order: 'desc' }]),
  ]);
  const titleOf = new Map(titles.map((row) => [row.story_id, row.title]));
  return rows.map(toConsent)
    .map((consent) => ({ ...consent, stories: uses.filter((use) => use.consent_id === consent.id).map((use) => ({ id: use.story_id, title: titleOf.get(use.story_id) })) }))
    .sort((a, b) => b.givenOn.localeCompare(a.givenOn) || b.id - a.id);
}

async function addConsent(actorId, fields) {
  return db.transaction(async (trx) => {
    const [row] = await trx('consent_record').insert({
      subject_name: fields.subjectName,
      subject_is_child: fields.subjectIsChild,
      guardian_name: fields.subjectIsChild ? fields.guardianName : null,
      consented_by_name: fields.givenBy,
      is_guardian: fields.subjectIsChild,
      method: fields.method,
      covers_photo: fields.covers.photo,
      covers_story: fields.covers.story,
      covers_name: fields.covers.name,
      consent_date: fields.givenOn,
      notes: fields.notes || null,
      recorded_by: actorId,
    }).returning('consent_id');
    await audit.log(trx, actorId, 'consent', row.consent_id, 'recorded', `Recorded consent from ${fields.givenBy} for ${fields.subjectName}`);
    return getConsent(row.consent_id, trx);
  });
}

/**
 * Marks consent withdrawn. Stories that rely on it leave the public site at
 * once, because the site checks consent on every request.
 */
async function withdrawConsent(actorId, id, reason, trx) {
  if (!trx) return db.transaction((inner) => withdrawConsent(actorId, id, reason, inner));
  const consent = await getConsent(id, trx);
  if (!consent || consent.status === 'withdrawn') return null;
  await trx('consent_record').where({ consent_id: consent.id }).update({
    withdrawn_at: trx.fn.now(), withdrawn_by: actorId, withdrawal_reason: reason || null,
  });
  await audit.log(trx, actorId, 'consent', consent.id, 'withdrawn', `Withdrew consent for ${consent.subjectName}`);
  const affected = await trx('story_revision').where({ consent_id: consent.id }).distinct('story_id');
  for (const { story_id: storyId } of affected) {
    await audit.log(trx, actorId, 'story', storyId, 'consent-withdrawn', `Taken off the site: ${consent.subjectName} withdrew consent`);
  }
  return { consent: await getConsent(consent.id, trx), affectedStoryIds: affected.map((row) => row.story_id) };
}

// ----------------------------------------------------------------- Stories

/** Why a story version can't be published, or null if it can. */
function publishProblem(story, version, consent) {
  if (story.hiddenReason) return 'Someone asked to withdraw this story. Deal with their request on the Consent page first.';
  if (version.consentId && !consent) return 'The linked consent record can’t be found.';
  if (consent && consent.status !== 'active') return `${consent.subjectName} withdrew consent. This story can’t be published.`;
  if (consent && !consent.covers.story) return `${consent.subjectName}’s consent doesn’t cover stories.`;
  if (version.personLabel && !consent) return 'Link a consent record before naming a person, or remove the name.';
  if (version.personLabel && !consent.covers.name) return `${consent.subjectName}’s consent doesn’t cover using their name. Remove the name, or record new consent.`;
  return null;
}

const toVersion = (row) => ({
  versionNo: row.version,
  title: row.title,
  pillar: row.pillar_slug,
  body: row.body,
  personLabel: row.person_label,
  consentId: row.consent_id,
  photoKey: row.photo_key,
  photo: storyPhoto(row.photo_key),
  source: row.source_note,
  changeNote: row.change_note,
  createdBy: row.created_by,
  authorName: row.author_name || (row.created_by ? 'Unknown' : 'Website baseline'),
  createdAt: row.created_at,
});

async function loadStories(where, knex = db) {
  let query = knex('story').select('*').orderBy('story_id');
  if (where) query = where(query);
  const stories = await query;
  if (!stories.length) return [];
  const versionRows = await knex('story_revision as v').leftJoin('staff_user as s', 's.staff_id', 'v.created_by')
    .whereIn('v.story_id', stories.map((story) => story.story_id))
    .orderBy(['v.story_id', 'v.version']).select('v.*', 's.name as author_name');
  const consentIds = [...new Set(versionRows.map((row) => row.consent_id).filter(Boolean))];
  const consents = new Map((consentIds.length ? await consentQuery(knex).whereIn('c.consent_id', consentIds) : [])
    .map((row) => [row.consent_id, toConsent(row)]));

  return stories.map((row) => {
    const versions = versionRows.filter((version) => version.story_id === row.story_id).map(toVersion);
    const story = {
      id: row.story_id, slug: row.slug, publishedVersionNo: row.published_version, publishedAt: row.published_at,
      publishedBy: row.published_by, hiddenReason: row.hidden_reason,
    };
    const latest = versions.at(-1);
    const published = story.publishedVersionNo ? versions.find((version) => version.versionNo === story.publishedVersionNo) : null;
    const publishedConsent = published?.consentId ? consents.get(published.consentId) : null;
    const consentWithdrawn = publishedConsent && publishedConsent.status !== 'active';
    const consentStopsStory = published?.consentId && (!publishedConsent || consentWithdrawn || !publishedConsent.covers.story);
    const isLive = Boolean(published) && !story.hiddenReason && !consentStopsStory;
    const latestConsent = latest.consentId ? consents.get(latest.consentId) || null : null;

    let status;
    if (published && consentWithdrawn) status = { label: 'Off the site: consent withdrawn', tone: 'danger' };
    else if (published && story.hiddenReason) status = { label: 'Off the site: withdrawal requested', tone: 'danger' };
    else if (published && !isLive) status = { label: 'Off the site: consent doesn’t cover it', tone: 'danger' };
    else if (published && latest.versionNo !== published.versionNo) status = { label: 'Published · has unpublished changes', tone: 'warning' };
    else if (published) status = { label: 'Published', tone: 'success' };
    else status = { label: 'Draft', tone: 'neutral' };

    return {
      ...story, latest, published, isLive, status,
      pillarLabel: pillarLabel(latest.pillar),
      consent: latestConsent,
      publishProblem: publishProblem(story, latest, latestConsent),
      versions: [...versions].reverse(),
    };
  });
}

async function listStories() {
  return (await loadStories((query) => query.where((q) => q.whereNull('hidden_reason').orWhereNot('hidden_reason', DELETED)))).sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
}

async function getStory(id) {
  if (!validId(id)) return null;
  const [story] = await loadStories((query) => query.where('story_id', Number(id)));
  if (story?.hiddenReason === DELETED) return null;
  return story ? { ...story, history: await audit.historyFor('story', story.id) } : null;
}

/** The published stories for a public pillar page, as the story cards show them. */
async function publishedStories(pillarSlug) {
  return (await loadStories((query) => query.whereNotNull('published_version').whereNull('hidden_reason')))
    .filter((story) => story.isLive && story.published.pillar === pillarSlug)
    .map((story) => ({
      slug: story.slug, pillar: story.published.pillar, title: story.published.title, body: paragraphs(story.published.body),
      personLabel: story.published.personLabel, photo: story.published.photo, source: story.published.source,
    }));
}

const slugify = (text) => text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'story';

async function uniqueSlug(trx, title) {
  const base = slugify(title);
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await trx('story').where({ slug }).first('story_id'))) return slug;
  }
}

/** Saves a draft as a new version (every save is kept). Returns the story id. */
async function saveStoryDraft(actorId, id, fields) {
  return db.transaction(async (trx) => {
    let storyId = id ? Number(id) : null;
    let previous = null;
    if (storyId) {
      const story = await trx('story').where({ story_id: storyId }).forUpdate().first('story_id');
      if (!story) return null;
      previous = await trx('story_revision').where({ story_id: storyId }).orderBy('version', 'desc').first();
    } else {
      const [row] = await trx('story').insert({ slug: await uniqueSlug(trx, fields.title) }).returning('story_id');
      storyId = row.story_id;
    }
    const version = (previous?.version || 0) + 1;
    await trx('story_revision').insert({
      story_id: storyId,
      version,
      title: fields.title,
      pillar_slug: fields.pillar,
      body: fields.body,
      person_label: fields.personLabel || null,
      consent_id: fields.consentId || null,
      photo_key: fields.photoKey === undefined ? previous?.photo_key || null : fields.photoKey,
      source_note: fields.source === undefined ? previous?.source_note || null : fields.source,
      change_note: fields.changeNote || null,
      created_by: actorId,
    });
    await audit.log(trx, actorId, 'story', storyId, 'draft', `Saved draft version ${version}`);
    return storyId;
  });
}

/** Publishes the latest version, if consent allows it. Returns { story } or { error }. */
async function publishStory(actorId, id) {
  const story = await getStory(id);
  if (!story) return { error: 'Story not found.' };
  if (story.publishProblem) return { error: story.publishProblem };
  await db.transaction(async (trx) => {
    await trx('story').where({ story_id: story.id }).update({ published_version: story.latest.versionNo, published_at: trx.fn.now(), published_by: actorId });
    await audit.log(trx, actorId, 'story', story.id, 'published', `Published version ${story.latest.versionNo}`);
  });
  return { story: await getStory(story.id) };
}

async function unpublishStory(actorId, id) {
  if (!validId(id)) return null;
  return db.transaction(async (trx) => {
    const updated = await trx('story').where({ story_id: Number(id) }).update({ published_version: null, published_at: null, published_by: null });
    if (!updated) return null;
    await audit.log(trx, actorId, 'story', Number(id), 'unpublished', 'Took the story off the site');
    return true;
  });
}

async function restoreStoryVersion(actorId, id, versionNo) {
  if (!validId(id) || !validId(versionNo)) return null;
  const old = await db('story_revision').where({ story_id: Number(id), version: Number(versionNo) }).first();
  if (!old) return null;
  return saveStoryDraft(actorId, id, {
    title: old.title, pillar: old.pillar_slug, body: old.body, personLabel: old.person_label, consentId: old.consent_id,
    photoKey: old.photo_key, source: old.source_note, changeNote: `Restored from version ${old.version}`,
  });
}

/** Pauses (or un-pauses) a story while a withdrawal request is handled. */
async function setHidden(actorId, id, reason, trx = db) {
  if (!validId(id)) return false;
  return Boolean(await trx('story').where({ story_id: Number(id) })
    .where((q) => q.whereNull('hidden_reason').orWhereNot('hidden_reason', DELETED))
    .update({ hidden_reason: reason || null }));
}

/** Takes a story off the website and out of the Stories list (kept for records). */
async function deleteStory(actorId, id) {
  if (!validId(id)) return null;
  return db.transaction(async (trx) => {
    const updated = await trx('story').where({ story_id: Number(id) })
      .update({ published_version: null, published_at: null, published_by: null, hidden_reason: DELETED });
    if (!updated) return null;
    await audit.log(trx, actorId, 'story', Number(id), 'deleted', 'Deleted the story (hidden, kept for records)');
    return true;
  });
}

/** Records new consent and links it to the story as a new draft version. */
async function addConsentToStory(actorId, id, fields) {
  const story = await getStory(id);
  if (!story) return null;
  const consent = await addConsent(actorId, fields);
  const { latest } = story;
  await saveStoryDraft(actorId, story.id, {
    title: latest.title, pillar: latest.pillar, body: latest.body, personLabel: latest.personLabel,
    consentId: consent.id, changeNote: `Linked consent from ${consent.givenBy}`,
  });
  return consent;
}

/** What a draft would look like as a public story card. */
function previewStory(story, versionNo) {
  const version = story.versions.find((item) => item.versionNo === Number(versionNo)) || story.latest;
  return {
    slug: story.slug, pillar: version.pillar, title: version.title, body: paragraphs(version.body),
    personLabel: version.personLabel, photo: version.photo, source: version.source,
  };
}

/**
 * Adds the public site's stories (data/content.js) as published stories, if
 * a story with the same slug isn't there yet. Safe to run more than once.
 */
async function importPublicStories() {
  let added = 0;
  for (const item of content.stories) {
    await db.transaction(async (trx) => {
      if (await trx('story').where({ slug: item.slug }).first('story_id')) return;
      const [row] = await trx('story').insert({ slug: item.slug }).returning('story_id');
      await trx('story_revision').insert({
        story_id: row.story_id, version: 1, title: item.title, pillar_slug: item.pillar,
        body: [].concat(item.body).join('\n\n'), photo_key: item.photoKey || null, source_note: item.source || null,
        change_note: 'Imported from the public site',
      });
      await trx('story').where({ story_id: row.story_id }).update({ published_version: 1, published_at: trx.fn.now() });
      added += 1;
    });
  }
  return added;
}

module.exports = {
  listStories, getStory, publishedStories, saveStoryDraft, publishStory, unpublishStory, restoreStoryVersion, setHidden, previewStory,
  deleteStory, addConsentToStory, photoLibrary,
  importPublicStories, listConsents, getConsent, addConsent, withdrawConsent, paragraphs,
};
