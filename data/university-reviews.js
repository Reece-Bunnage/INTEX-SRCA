const db = require('../db/knex');
const audit = require('./audit');
const { pagination } = require('../lib/pagination');
const keys = ['person', 'problem', 'solution', 'fit', 'sustain', 'srcRole'];
const column = (key) => key === 'srcRole' ? 'src_role' : key;
const total = (row) => keys.reduce((sum, key) => sum + Number(row[column(key)]), 0);
const toReview = (row) => row && ({ id: row.review_id, team: row.team_name, school: row.university,
  ...Object.fromEntries(keys.map(key => [key, row[column(key)]])), notes: row.notes, version: row.version,
  total: total(row), updatedAt: row.updated_at, reviewer: row.reviewer || 'Former staff member' });

function validate(body) {
  const errors = {};
  const values = {};
  for (const [key, max] of [['team', 120], ['school', 120], ['notes', 1000]]) {
    values[key] = typeof body[key] === 'string' ? body[key].trim() : '';
    if (values[key].length > max) errors[key] = `Use ${max} characters or fewer.`;
  }
  if (!values.team) errors.team = 'Enter the team name.';
  for (const key of keys) {
    values[key] = typeof body[key] === 'string' && /^[1-4]$/.test(body[key]) ? Number(body[key]) : '';
    if (!values[key]) errors[key] = 'Choose a score from 1 to 4.';
  }
  values.version = typeof body.version === 'string' && /^[1-9]\d*$/.test(body.version) ? Number(body.version) : 0;
  if (!Number.isSafeInteger(values.version) || values.version > 2147483646) values.version = 0;
  return { values, errors };
}
const base = () => db('university_review as u').leftJoin('staff_user as s', 's.staff_id', 'u.updated_by').select('u.*', 's.name as reviewer');
async function get(id) {
  if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) return null;
  return toReview(await base().where('u.review_id', id).first());
}
async function list(page) {
  const { count } = await db('university_review').count('* as count').first();
  const paging = pagination(page, Number(count));
  const rows = await base().orderBy('u.updated_at', 'desc').orderBy('u.review_id', 'desc').limit(paging.size).offset(paging.offset);
  return { reviews: rows.map(toReview), pagination: paging };
}
async function save(id, values, staffId) {
  return db.transaction(async trx => {
    const row = { team_name: values.team, university: values.school, notes: values.notes,
      ...Object.fromEntries(keys.map(key => [column(key), values[key]])), updated_by: staffId, updated_at: trx.fn.now() };
    let saved;
    if (id) {
      [saved] = await trx('university_review').where({ review_id: id, version: values.version })
        .update({ ...row, version: values.version + 1 }).returning('*');
      if (!saved) return null;
    } else {
      [saved] = await trx('university_review').insert({ ...row, created_by: staffId }).returning('*');
    }
    await audit.log(trx, staffId, 'university_review', saved.review_id, id ? 'updated' : 'created',
      id ? 'Updated university pitch review.' : 'Saved university pitch review.', { version: saved.version, total: total(saved) });
    return saved.review_id;
  });
}
module.exports = { validate, get, list, save };
