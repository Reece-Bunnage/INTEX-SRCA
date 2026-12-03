/**
 * Scores for University projects (Anyone, Anywhere challenge pitches), on
 * PostgreSQL: project_score (sql/migrations/015_project_scores.sql).
 *
 * If that migration hasn't been run yet, listing returns { missing: true }
 * and saving returns { error: 'missing' }, so the page still works.
 */

const db = require('../db/knex');
const audit = require('./audit');

const TABLE_MISSING = '42P01'; // PostgreSQL "undefined table"

const toScore = (row) => ({
  id: row.score_id,
  teamName: row.team_name,
  university: row.university,
  scores: row.scores || {},
  total: row.total,
  notes: row.notes,
  scoredByName: row.scored_by_name || 'Unknown',
  scoredAt: row.scored_at,
});

/** Every scored team, newest first. */
async function listScores() {
  try {
    const rows = await db('project_score as p').leftJoin('staff_user as s', 's.staff_id', 'p.scored_by')
      .orderBy('p.scored_at', 'desc').select('p.*', 's.name as scored_by_name');
    return { scores: rows.map(toScore) };
  } catch (error) {
    if (error.code === TABLE_MISSING) return { missing: true, scores: [] };
    throw error;
  }
}

async function addScore(actorId, { teamName, university, scores, total, notes }) {
  try {
    return await db.transaction(async (trx) => {
      const [row] = await trx('project_score').insert({
        team_name: teamName, university: university || null, scores: JSON.stringify(scores), total, notes: notes || null, scored_by: actorId,
      }).returning('score_id');
      await audit.log(trx, actorId, 'project_score', row.score_id, 'scored', `Scored ${teamName}: ${total}`);
      return { id: row.score_id };
    });
  } catch (error) {
    if (error.code === TABLE_MISSING) return { error: 'missing' };
    throw error;
  }
}

async function removeScore(actorId, id) {
  if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) return null;
  try {
    return await db.transaction(async (trx) => {
      const row = await trx('project_score').where({ score_id: Number(id) }).first('team_name');
      if (!row) return null;
      await trx('project_score').where({ score_id: Number(id) }).del();
      await audit.log(trx, actorId, 'project_score', Number(id), 'deleted', `Deleted the score for ${row.team_name}`);
      return true;
    });
  } catch (error) {
    if (error.code === TABLE_MISSING) return null;
    throw error;
  }
}

module.exports = { listScores, addScore, removeScore };
