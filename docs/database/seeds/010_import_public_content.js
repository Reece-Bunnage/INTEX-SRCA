/**
 * One-time import of the PUBLIC site's current content into the new tables.
 * Reads the existing modules, so nothing is retyped:
 *   data/impact.js             projects, businesses, approved program reports
 *   data/photos.js             the photo register
 *   data/content.js            the five pillar stories (published as version 1)
 *   data/university-projects.js  the DEMO project-board problems and milestones
 *
 * Never imports data/mock/* (fictional staff, supporters and records).
 *
 * Needs an existing active admin: SEED_ADMIN_EMAIL=... (recorded as the author
 * and reviewer of imported rows). Safe to run twice: every insert skips rows
 * that already exist (by slug, key or a deterministic id).
 */
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', '..');
const impactModule = path.join(root, 'data', 'impact.js');
const { photos } = require(path.join(root, 'data', 'photos.js'));
const content = require(path.join(root, 'data', 'content.js'));
const projectBoard = require(path.join(root, 'data', 'university-projects.js'));

// Integration step 1 adds `projects, businesses, approvedEntries` to
// data/impact.js's exports. Until then, read the literals from its source.
function impactSource() {
  const exported = require(impactModule);
  if (exported.approvedEntries) return exported;
  const source = require('node:fs').readFileSync(impactModule, 'utf8');
  const pick = (name) => {
    const match = source.match(new RegExp(`const ${name} = (\\[[\\s\\S]*?\\n\\]);`));
    if (!match) throw new Error(`Could not find ${name} in data/impact.js`);
    return Function(`"use strict"; return (${match[1]});`)();
  };
  return { projects: pick('projects'), businesses: pick('businesses'), approvedEntries: pick('approvedEntries') };
}

// Metric codes for data/impact.js metric names and extra fields.
const METRICS = { 'children-in-school': 'children_in_school', 'wash-stations': 'wash_stations', 'local-employees': 'local_employees' };

exports.seed = async (knex) => {
  const email = process.env.SEED_ADMIN_EMAIL;
  if (!email) throw new Error('Set SEED_ADMIN_EMAIL to an active admin account.');
  const admin = await knex('staff_user as s')
    .join('staff_role as r', 'r.role_id', 's.role_id')
    .whereRaw('lower(s.email) = lower(?)', [email])
    .andWhere({ 's.active': true, 'r.role_name': 'admin' })
    .first('s.staff_id');
  if (!admin) throw new Error(`No active admin with email ${email}.`);

  const pillarIds = Object.fromEntries((await knex('pillar').select('slug', 'pillar_id')).map((p) => [p.slug, p.pillar_id]));
  const { projects, businesses, approvedEntries } = impactSource();

  await knex.transaction(async (trx) => {
    // Projects and businesses.
    for (const place of [...projects, ...businesses]) {
      await trx('work_item')
        .insert({
          slug: place.slug,
          item_type: place.kind,
          pillar_id: pillarIds[place.pillar],
          name: place.name,
          description: place.summary || place.whatItDoes,
          community_name: place.location,
          latitude: place.coords.lat,
          longitude: place.coords.lon,
          start_date: place.started || null,
          start_note: place.startNote || null,
          active: true,
        })
        .onConflict('slug').ignore();
    }
    const workItemIds = Object.fromEntries((await trx('work_item').select('slug', 'work_item_id')).map((w) => [w.slug, w.work_item_id]));
    for (const business of businesses) {
      await trx('business_profile').insert({ work_item_id: workItemIds[business.slug] }).onConflict('work_item_id').ignore();
    }

    // Approved program reports -> accepted program_report entries with metrics.
    const metricIds = Object.fromEntries((await trx('metric_type').select('code', 'metric_type_id')).map((m) => [m.code, m.metric_type_id]));
    for (const report of approvedEntries) {
      const [entry] = await trx('field_entry')
        .insert({
          client_uuid: trx.raw('md5(?)::uuid', [report.id]), // deterministic: re-runs find the same row
          work_item_id: report.place ? workItemIds[report.place] : null,
          recorded_by: admin.staff_id,
          reviewed_by: admin.staff_id,
          entry_type: 'program_report',
          entry_date: report.date,
          result_summary: `SR&C approved program report ${report.id}`,
          review_status: 'accepted',
          reviewed_at: trx.fn.now(),
          sent_at: trx.fn.now(),
        })
        .onConflict('client_uuid').ignore()
        .returning('entry_id');
      if (!entry) continue; // already imported
      const metrics = [[METRICS[report.metric], report.count]];
      if (report.peopleServed) metrics.push(['people_served', report.peopleServed]);
      await trx('entry_metric').insert(metrics.map(([code, value]) => ({
        entry_id: entry.entry_id, metric_type_id: metricIds[code], metric_value: value,
      })));
    }

    // Photo register. shows_people defaults to true (the cautious answer)
    // until someone checks each photo.
    for (const photo of Object.values(photos)) {
      if (photo.consent.status !== 'approved') continue;
      await trx('site_photo')
        .insert({
          photo_key: photo.name,
          width: photo.width,
          height: photo.height,
          alt_text: photo.alt,
          caption: photo.caption || null,
          pillar_id: photo.pillar ? pillarIds[photo.pillar] : null,
          includes_children: Boolean(photo.includesChildren),
          guardian_consent: Boolean(photo.consent.guardianConsent),
          consent_confirmed_by: photo.consent.confirmedBy,
          consent_confirmed_on: photo.consent.confirmedOn,
          consent_note: photo.consent.note || null,
        })
        .onConflict('photo_key').ignore();
    }

    // The public pillar stories, published as version 1.
    for (const item of content.stories) {
      const [story] = await trx('story').insert({ slug: item.slug }).onConflict('slug').ignore().returning('story_id');
      if (!story) continue;
      await trx('story_version').insert({
        story_id: story.story_id,
        version_no: 1,
        title: item.title,
        pillar_id: pillarIds[item.pillar],
        body: Array.isArray(item.body) ? item.body.join('\n\n') : item.body,
        photo_key: item.photoKey || null,
        source_note: item.source || null,
        change_note: 'Imported from the public site',
        created_by: admin.staff_id,
      });
      await trx('story').where({ story_id: story.story_id })
        .update({ published_version_no: 1, published_at: trx.fn.now(), published_by: admin.staff_id });
    }

    // University Project Board: DEMO problems until SR&C confirms real ones.
    for (const problem of projectBoard.listProblems()) {
      const [row] = await trx('project_problem')
        .insert({
          slug: problem.slug,
          pillar_id: pillarIds[problem.pillar],
          title: problem.title,
          summary: problem.summary,
          background: problem.background,
          deliverables: problem.deliverables,
          skills: problem.skills,
          funding_usd: problem.funding,
          timeline: problem.timeline,
          apply_by: problem.applyBy,
          status: problem.status,
          is_demo: true,
        })
        .onConflict('slug').ignore()
        .returning('problem_id');
      if (!row) continue;
      await trx('project_milestone').insert(problem.milestones.map((milestone, index) => ({
        problem_id: row.problem_id, position: index + 1, title: milestone.title, release_pct: milestone.release,
      })));
    }
  });
};
