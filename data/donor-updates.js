/**
 * Donor updates (donor_update, donor_update_source).
 *
 * Staff choose a period; this builds a draft donor update or newsletter from
 * the field entries staff ACCEPTED for that period and the stories published
 * in it. Every figure is calculated here, in code, and remembers the entries
 * it came from. The draft's text refers to figures as {{key}}, so staff can
 * rewrite the wording freely while each number stays linked to its sources.
 *
 * Tokens in the body:
 *   {{key}}        a figure, e.g. {{people-served}}
 *   {{period}}     the period, e.g. "November 2026"
 *   {{story:12}}   a published story's title and opening, linked to it
 *
 * Only totals go into the text: never household or student names, notes,
 * receipts or amounts per person.
 */

const db = require('../db/knex');
const audit = require('./audit');
const stories = require('./stories');
const records = require('./work-records');
const { pillars } = require('./content');
const { currencies, visitNeeds } = require('./work-options');
const gemini = require('../lib/gemini');

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TOKEN = /\{\{\s*([a-z0-9:-]+)\s*\}\}/g;
const MAX_DAYS = 400;

const pillarTitle = (slug) => (pillars.find((pillar) => pillar.slug === slug) || {}).title || slug;
const norm = (value) => String(value || '').trim().toLowerCase();
const number = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const count = (n) => n.toLocaleString('en-US');
const money = (currency, n) => `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const plural = (n, one, many) => (n === 1 ? one : many);
const slug = (text) => norm(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const byDate = (a, b) => a.entry_date.localeCompare(b.entry_date) || Number(a.entry_id) - Number(b.entry_id);

/** The newest entry for each distinct name (household, business), within the period. */
function latestBy(entries, field) {
  const latest = new Map();
  for (const entry of [...entries].sort(byDate)) {
    const key = norm(entry.details[field]);
    if (key) latest.set(key, entry);
  }
  return [...latest.values()];
}

const distinct = (entries, field) => new Set(entries.map((entry) => norm(entry.details[field])).filter(Boolean)).size;

// ---------------------------------------------------------------- Periods

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const parts = (day) => day.split('-').map(Number);
const lastDayOf = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** "November 2026" for a whole month, otherwise "2 December 2026 to 3 December 2026" (shortened when it can be). */
function periodLabel(start, end) {
  const [y1, m1, d1] = parts(start);
  const [y2, m2, d2] = parts(end);
  if (y1 === y2 && m1 === m2 && d1 === 1 && d2 === lastDayOf(y2, m2)) return `${MONTHS[m1 - 1]} ${y1}`;
  if (start === end) return `${d1} ${MONTHS[m1 - 1]} ${y1}`;
  if (y1 === y2 && m1 === m2) return `${d1}–${d2} ${MONTHS[m1 - 1]} ${y1}`;
  if (y1 === y2) return `${d1} ${MONTHS[m1 - 1]} to ${d2} ${MONTHS[m2 - 1]} ${y1}`;
  return `${d1} ${MONTHS[m1 - 1]} ${y1} to ${d2} ${MONTHS[m2 - 1]} ${y2}`;
}

/** Checks a period from a form. Returns { start, end } or { error }. */
function checkPeriod(start, end) {
  const valid = (day) => DAY.test(day || '') && !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) && new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);
  if (!valid(start) || !valid(end)) return { error: 'Choose a start and end date.' };
  if (end < start) return { error: 'The end date must be on or after the start date.' };
  if ((Date.parse(end) - Date.parse(start)) / 86400000 > MAX_DAYS) return { error: 'Choose a period of about a year or less.' };
  return { start, end };
}

// ----------------------------------------------------------------- Figures

/**
 * Every figure for a period, from accepted field entries only. Each figure:
 * { key, label, value, display, pillar, entryIds }.
 */
async function buildFigures(start, end) {
  const entries = await db('field_entry').whereNotNull('client_uuid').whereNull('deleted_at').where('review_status', 'accepted')
    .whereBetween('entry_date', [start, end])
    .select('entry_id', 'entry_type', 'details', db.raw("to_char(entry_date, 'YYYY-MM-DD') AS entry_date"));
  for (const entry of entries) entry.details = entry.details || {};
  const of = (kind) => entries.filter((entry) => entry.entry_type === kind);
  const ids = (list) => [...new Set(list.map((entry) => Number(entry.entry_id)))].sort((a, b) => a - b);
  const figures = [];
  const add = (pillar, key, label, value, display, list) => {
    if (value > 0 && list.length) figures.push({ key, label, value, display: display || count(value), pillar, entryIds: ids(list) });
  };

  // Education: school payments.
  const school = of('school_payment');
  add('education', 'students-supported', 'Students whose school costs were paid', distinct(school, 'student'), null, school);
  add('education', 'schools', 'Schools those students attend', distinct(school, 'school'), null, school);
  add('education', 'school-payments', 'School payments made', school.length, null, school);
  for (const currency of currencies) {
    const paid = school.filter((entry) => entry.details.currency === currency && number(entry.details.amount) > 0);
    const total = paid.reduce((sum, entry) => sum + number(entry.details.amount), 0);
    add('education', `school-paid-${currency.toLowerCase()}`, `Paid for school costs (${currency})`, total, money(currency, total), paid);
  }

  // Basic human needs: water stations (each household counted once, at its
  // latest stage) and home visits.
  const water = of('water_station');
  const latestWater = latestBy(water, 'household');
  const finished = latestWater.filter((entry) => entry.details.stage === 'Finished and working');
  const serving = latestWater.filter((entry) => number(entry.details.peopleServed) > 0);
  add('basic-needs', 'water-households', 'Households where we worked on a water station', latestWater.length, null, water);
  add('basic-needs', 'water-finished', 'Water stations finished and working', finished.length, null, finished);
  add('basic-needs', 'people-served', 'People served by those water stations', serving.reduce((sum, entry) => sum + number(entry.details.peopleServed), 0), null, serving);

  const visits = of('home_visit');
  add('basic-needs', 'home-visits', 'Home visits made', visits.length, null, visits);
  add('basic-needs', 'families-visited', 'Families visited', distinct(visits, 'household'), null, visits);
  for (const need of visitNeeds) {
    const withNeed = visits.filter((entry) => Array.isArray(entry.details.needs) && entry.details.needs.includes(need));
    add('basic-needs', `need-${slug(need)}`, `Families visited who needed: ${need.toLowerCase()}`, distinct(withNeed, 'household'), null, withNeed);
  }

  // Job creation: each business counted once, with its latest headcount.
  const business = of('business_update');
  const latestBusiness = latestBy(business, 'business');
  add('job-creation', 'businesses-reporting', 'SR&C businesses that reported', latestBusiness.length, null, business);
  add('job-creation', 'business-employees', 'People working at those businesses (latest report)', latestBusiness.reduce((sum, entry) => sum + (number(entry.details.employees) || 0), 0), null, latestBusiness);
  for (const currency of currencies) {
    const sold = business.filter((entry) => entry.details.salesCurrency === currency && number(entry.details.sales) > 0);
    const total = sold.reduce((sum, entry) => sum + number(entry.details.sales), 0);
    add('job-creation', `business-sales-${currency.toLowerCase()}`, `Sales reported by those businesses (${currency})`, total, money(currency, total), sold);
  }
  return figures;
}

/** Stories published during the period that are still on the website. */
async function buildStories(start, end) {
  const from = new Date(`${start}T00:00:00Z`).getTime();
  const to = new Date(`${end}T00:00:00Z`).getTime() + 86400000;
  const live = (await stories.listStories())
    .filter((story) => story.isLive && story.publishedAt && new Date(story.publishedAt).getTime() >= from && new Date(story.publishedAt).getTime() < to);
  // Stories can quote the website's figures as {{children-in-school}} etc.:
  // fill them in as the website shows them, so the excerpt matches the site.
  let fill = (text) => text;
  if (live.some((story) => /\{\{/.test(`${story.published.title} ${story.published.body}`))) {
    const impact = require('./impact');
    const results = impact.getHeadlineResults(await require('./site-pages').publicSnapshot());
    fill = (text) => impact.fillFigures(text, results);
  }
  return live
    .map((story) => {
      const text = fill(String(story.published.body || '')).replace(/\s+/g, ' ').trim();
      return { id: story.id, title: fill(story.published.title), pillar: story.published.pillar,
        excerpt: text.length > 220 ? `${text.slice(0, 217).replace(/\s+\S*$/, '')}…` : text };
    });
}

// ------------------------------------------------------------- First draft

/** The first draft's text, written from the figures with {{tokens}}. */
function draftBody(figures, storyList) {
  const f = Object.fromEntries(figures.map((figure) => [figure.key, figure]));
  const has = (key) => Boolean(f[key]);
  const v = (key) => f[key].value;
  const sections = [];
  const join = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0]);

  const education = [];
  if (has('students-supported')) {
    let line = `We paid school costs for {{students-supported}} ${plural(v('students-supported'), 'student', 'students')}`;
    if (has('schools')) line += ` at {{schools}} ${plural(v('schools'), 'school', 'schools')}`;
    const paid = currencies.map((currency) => `school-paid-${currency.toLowerCase()}`).filter(has).map((key) => `{{${key}}}`);
    if (paid.length) line += `, ${join(paid)} in all`;
    education.push(`${line}.`);
  }
  if (education.length) sections.push(`## ${pillarTitle('education')}`, education.join(' '));

  const needs = [];
  if (has('water-households')) {
    needs.push(`Our team worked on water stations for {{water-households}} ${plural(v('water-households'), 'household', 'households')}.`);
    if (has('water-finished')) needs.push(`{{water-finished}} ${plural(v('water-finished'), 'station is', 'stations are')} now finished and working.`);
    if (has('people-served')) needs.push(`${v('water-households') === 1 ? 'That station serves' : 'Together they serve'} {{people-served}} ${plural(v('people-served'), 'person', 'people')}.`);
  }
  if (has('home-visits')) {
    needs.push(`Field officers made {{home-visits}} home ${plural(v('home-visits'), 'visit', 'visits')}${has('families-visited') ? ` to {{families-visited}} ${plural(v('families-visited'), 'family', 'families')}` : ''}.`);
    const followed = visitNeeds.filter((need) => has(`need-${slug(need)}`)).map((need) => `${need.toLowerCase()} ({{need-${slug(need)}}})`);
    if (followed.length) needs.push(`They followed up on needs including ${join(followed)}.`);
  }
  if (needs.length) sections.push(`## ${pillarTitle('basic-needs')}`, needs.join(' '));

  const jobs = [];
  if (has('businesses-reporting')) {
    let line = `{{businesses-reporting}} SR&C ${plural(v('businesses-reporting'), 'business', 'businesses')} reported in`;
    if (has('business-employees')) line += `, employing {{business-employees}} ${plural(v('business-employees'), 'person', 'people')}`;
    jobs.push(`${line}.`);
    const sales = currencies.map((currency) => `business-sales-${currency.toLowerCase()}`).filter(has).map((key) => `{{${key}}}`);
    if (sales.length) jobs.push(`Together they reported sales of ${join(sales)}.`);
  }
  if (jobs.length) sections.push(`## ${pillarTitle('job-creation')}`, jobs.join(' '));

  if (storyList.length) sections.push('## Stories from the field', ...storyList.map((story) => `{{story:${story.id}}}`));

  const intro = sections.length
    ? 'Thank you for standing with families in the Solomon Islands. Here is what your support made possible in {{period}}.'
    : 'There are no approved field reports or published stories for {{period}} yet. Check reports in the office, then create this update again.';
  const closing = sections.length
    ? [`The figures in this update come from field reports that SR&C staff checked and approved for {{period}}.${storyList.length ? ' The stories are from our website.' : ''}`, 'With thanks,\nThe SR&C team']
    : [];
  return [intro, ...sections, ...closing].join('\n\n');
}

// ------------------------------------------------------------ Saving drafts

const toUpdate = (row) => ({
  id: Number(row.update_id), title: row.title, start: row.period_start, end: row.period_end,
  periodLabel: periodLabel(row.period_start, row.period_end), body: row.body,
  figures: row.figures || [], stories: row.stories || [],
  createdBy: row.created_by_name || null, createdAt: row.created_at, updatedBy: row.updated_by_name || null, updatedAt: row.updated_at,
});

const baseQuery = () => db('donor_update as u')
  .leftJoin('staff_user as c', 'c.staff_id', 'u.created_by').leftJoin('staff_user as m', 'm.staff_id', 'u.updated_by')
  .select('u.*', db.raw("to_char(u.period_start, 'YYYY-MM-DD') AS period_start"), db.raw("to_char(u.period_end, 'YYYY-MM-DD') AS period_end"),
    'c.name as created_by_name', 'm.name as updated_by_name');

/** Builds and saves a new draft for the period. Returns its id. */
async function createUpdate(actorId, { start, end, title }) {
  const [figures, storyList] = await Promise.all([buildFigures(start, end), buildStories(start, end)]);
  return db.transaction(async (trx) => {
    const [row] = await trx('donor_update').insert({
      title: (title || `SR&C update: ${periodLabel(start, end)}`).slice(0, 150), period_start: start, period_end: end,
      body: draftBody(figures, storyList), figures: JSON.stringify(figures.map(({ entryIds, ...figure }) => ({ ...figure, sources: entryIds.length }))),
      stories: JSON.stringify(storyList), created_by: actorId, updated_by: actorId,
    }).returning('update_id');
    const sources = figures.flatMap((figure) => figure.entryIds.map((entryId) => ({ update_id: row.update_id, figure_key: figure.key, entry_id: entryId })));
    if (sources.length) await trx('donor_update_source').insert(sources);
    await audit.log(trx, actorId, 'donor_update', row.update_id, 'created', `Created a donor update for ${periodLabel(start, end)}`);
    return Number(row.update_id);
  });
}

async function listUpdates() {
  return (await baseQuery().orderBy('u.updated_at', 'desc').orderBy('u.update_id', 'desc')).map(toUpdate);
}

async function getUpdate(id) {
  if (!/^\d{1,12}$/.test(String(id))) return null;
  const row = await baseQuery().where('u.update_id', Number(id)).first();
  return row ? { ...toUpdate(row), history: await audit.historyFor('donor_update', Number(id)) } : null;
}

/** Problems that stop a save: tokens that aren't this update's figures or stories. */
function tokenProblems(body, update) {
  const known = new Set(['period', ...update.figures.map((figure) => figure.key), ...update.stories.map((story) => `story:${story.id}`)]);
  const unknown = [...new Set([...body.matchAll(TOKEN)].map((match) => match[1]).filter((key) => !known.has(key)))];
  return unknown.length ? `These aren’t figures in this update: ${unknown.map((key) => `{{${key}}}`).join(', ')}. Use the keys listed under Figures.` : null;
}

/** Numbers typed into the text by hand: they have no source, so staff are warned. */
function untracedNumbers(body) {
  const text = body.replace(TOKEN, ' ').replace(/^#+.*$/gm, ' ');
  return [...new Set(text.match(/\d[\d,.]*/g) || [])];
}

/** Saves new wording. `summary` describes it in the history (default: edited by hand). */
async function saveUpdate(actorId, id, { title, body }, summary = 'Edited the donor update') {
  const update = await getUpdate(id);
  if (!update) return { error: 'not-found' };
  const problem = tokenProblems(body, update);
  if (problem) return { error: problem };
  await db('donor_update').where({ update_id: update.id }).update({ title, body, updated_by: actorId, updated_at: db.fn.now() });
  await audit.log(db, actorId, 'donor_update', update.id, 'edited', summary);
  return { ok: true };
}

async function deleteUpdate(actorId, id) {
  const update = await getUpdate(id);
  if (!update) return false;
  await db.transaction(async (trx) => {
    await trx('donor_update').where({ update_id: update.id }).delete();
    await audit.log(trx, actorId, 'donor_update', update.id, 'deleted', `Deleted the donor update “${update.title}”`);
  });
  return true;
}

/** One figure with the field entries it was calculated from, and their status now. */
async function figureSources(id, key) {
  const update = await getUpdate(id);
  const figure = update && update.figures.find((item) => item.key === key);
  if (!figure) return null;
  const rows = await db('donor_update_source as s').join('field_entry as e', 'e.entry_id', 's.entry_id')
    .where({ 's.update_id': update.id, 's.figure_key': key })
    .orderBy('e.entry_date').orderBy('e.entry_id')
    .select('e.client_uuid', 'e.entry_type', 'e.details', 'e.location_description', 'e.review_status', 'e.deleted_at', db.raw("to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date"));
  return {
    update, figure,
    entries: rows.map((row) => {
      const record = { kind: row.entry_type, details: row.details || {}, community: row.location_description, kindLabel: records.kindLabel(row.entry_type) };
      return { id: row.client_uuid, kindLabel: record.kindLabel, title: records.title(record), community: row.location_description,
        occurredOn: row.entry_date, stillAccepted: row.review_status === 'accepted' && !row.deleted_at, deleted: Boolean(row.deleted_at) };
    }),
  };
}

// --------------------------------------------------------------- Showing it

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * The draft as HTML for staff: every figure links to its source entries,
 * stories link to the story in the office.
 */
function toHtml(update) {
  const figures = new Map(update.figures.map((figure) => [figure.key, figure]));
  const storyMap = new Map(update.stories.map((story) => [`story:${story.id}`, story]));
  const inline = (text) => escapeHtml(text).replace(TOKEN, (match, key) => {
    if (key === 'period') return escapeHtml(update.periodLabel);
    const figure = figures.get(key);
    if (figure) {
      return `<a class="update-figure" href="/office/updates/${update.id}/figures/${key}" title="${escapeHtml(`${figure.label}: from ${figure.sources} approved ${plural(figure.sources, 'report', 'reports')}`)}">${escapeHtml(figure.display)}</a>`;
    }
    return `<mark>${escapeHtml(match)}</mark>`;
  }).replace(/\n/g, '<br>');
  return update.body.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean).map((block) => {
    const story = storyMap.get((block.match(/^\{\{\s*(story:\d+)\s*\}\}$/) || [])[1]);
    if (story) {
      return `<blockquote class="update-story"><p><strong>${escapeHtml(story.title)}</strong></p><p>${escapeHtml(story.excerpt)}</p><p><a href="/office/stories/${story.id}">Open the story</a></p></blockquote>`;
    }
    if (block.startsWith('## ')) return `<h3>${inline(block.slice(3))}</h3>`;
    return `<p>${inline(block)}</p>`;
  }).join('\n');
}

/** The update as plain text to paste into an email or newsletter. */
function toText(update, siteUrl) {
  const figures = new Map(update.figures.map((figure) => [figure.key, figure]));
  const storyMap = new Map(update.stories.map((story) => [`story:${story.id}`, story]));
  const body = update.body.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean).map((block) => {
    const story = storyMap.get((block.match(/^\{\{\s*(story:\d+)\s*\}\}$/) || [])[1]);
    if (story) return `${story.title}\n${story.excerpt}\nRead the full story: ${siteUrl}/our-work/${story.pillar}`;
    const text = block.replace(TOKEN, (match, key) => (key === 'period' ? update.periodLabel : figures.has(key) ? figures.get(key).display : match));
    return text.startsWith('## ') ? text.slice(3).toUpperCase() : text;
  });
  return [update.title, ...body].join('\n\n');
}

// ------------------------------------------------- Better wording (Gemini)
//
// Optional: Gemini rewrites the draft's wording. It is given only the
// figures (with their {{key}} markers), the period, published story excerpts
// and the current text: totals and public text, nothing personal. Its answer
// is checked here before staff see it, and staff choose whether to use it.

const AI_PROMPT_VERSION = 1;
const NUMBER_WORDS = /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|dozens?|twice|double|triple|half)\b/gi;

const AI_SYSTEM = `You help Solomon Rise & Care Association (SR&C), a nonprofit in the Solomon Islands, write a short, warm update for its donors.

You are given the period, a list of facts, published stories and a plain first draft. Write a fresh, warmer version for donors: do not copy the draft's sentences. Open with a short, human line of thanks, group the facts under friendly headings, say briefly why each kind of help matters (school, safe water, a home visit, a job), and end with gratitude. Plain English, about 150 to 300 words plus the stories.

Strict rules:
- Every number must come from a fact, written ONLY as that fact's marker, for example {{people-served}}. Never write a number yourself, in digits or in words (no "two", "dozens", "hundreds", "half"). Never do arithmetic or combine facts.
- Only describe what the facts and stories say. Do not invent activities, places, people, quotes or results.
- Write {{period}} where you mention the period.
- Keep every story marker such as {{story:12}} exactly as it is, alone in its own paragraph.
- Use "## " at the start of a line for a heading. Leave a blank line between paragraphs. No other formatting, links or HTML.
- Do not name any person or family.
- Thank donors, and end with a short thank-you from "The SR&C team".`;

const AI_SCHEMA = { type: 'OBJECT', properties: { body: { type: 'STRING' } }, required: ['body'] };

/** What Gemini sees: totals, the period, public story excerpts and the current text. */
function aiInput(update) {
  return JSON.stringify({
    period: { marker: '{{period}}', text: update.periodLabel },
    facts: update.figures.map((figure) => ({ marker: `{{${figure.key}}}`, meaning: figure.label, value: figure.display })),
    stories: update.stories.map((story) => ({ marker: `{{story:${story.id}}}`, title: story.title, opening: story.excerpt })),
    first_draft_for_reference_only: update.body,
  });
}

/** Reasons Gemini's text can't be offered to staff, or [] when it passes. */
function aiProblems(body, update) {
  const problems = [];
  if (typeof body !== 'string' || !body.trim()) return ['It came back empty.'];
  if (body.length > 8000) problems.push('It was much too long.');
  const unknown = tokenProblems(body, update);
  if (unknown) problems.push(unknown);
  const outside = body.replace(TOKEN, ' ');
  const digits = [...new Set(outside.match(/\d[\d,.]*/g) || [])];
  if (digits.length) problems.push(`It wrote numbers that aren’t linked to a field report: ${digits.join(', ')}.`);
  const words = [...new Set((outside.match(NUMBER_WORDS) || []).map((word) => word.toLowerCase()))];
  if (words.length) problems.push(`It wrote amounts in words that aren’t linked to a field report: ${words.join(', ')}.`);
  const blocks = body.split(/\n{2,}/).map((block) => block.trim());
  const missing = update.stories.filter((story) => !blocks.includes(`{{story:${story.id}}}`));
  if (missing.length) problems.push(`It left out or changed ${missing.length === 1 ? 'a story' : `${missing.length} stories`}: ${missing.map((story) => story.title).join('; ')}.`);
  if (/<[a-z/][^>]*>|https?:\/\//i.test(outside)) problems.push('It added HTML or links.');
  return problems;
}

/**
 * Asks Gemini for better wording. Returns { body, model } when it passes
 * every check, or { error, problems } when it doesn't. Saves nothing.
 */
async function suggestWording(update) {
  let answer;
  try {
    answer = await gemini.gemini.generateJson({ system: AI_SYSTEM, input: aiInput(update), schema: AI_SCHEMA, temperature: 0.7 });
  } catch (error) {
    return { error: `Gemini didn’t answer: ${error.message}`, problems: [] };
  }
  const body = String((answer.data && answer.data.body) || '').replace(/\r\n/g, '\n').trim();
  const problems = aiProblems(body, update);
  if (problems.length) return { error: 'Gemini’s wording didn’t pass the checks, so your current text is unchanged.', problems, model: answer.model };
  return { body, model: answer.model };
}

module.exports = {
  periodLabel, checkPeriod, buildFigures, buildStories, draftBody, createUpdate, listUpdates, getUpdate,
  saveUpdate, deleteUpdate, figureSources, tokenProblems, untracedNumbers, toHtml, toText,
  AI_PROMPT_VERSION, AI_SYSTEM, aiInput, aiProblems, suggestWording, aiConfigured: gemini.isConfigured,
};
