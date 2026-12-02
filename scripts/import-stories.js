/**
 * Copies the public site's success stories (data/content.js) into the
 * database in .env as published stories, so the Our Work pages keep showing
 * them and staff can edit them under Stories. Stories already there (same
 * slug) are left alone, so it is safe to run again.
 *
 *   npm run stories:import
 *
 * Needs sql/migrations/007 to have been run.
 */

require('dotenv').config({ quiet: true });
const stories = require('../data/stories');

stories.importPublicStories()
  .then((added) => console.log(added ? `Imported ${added} stor${added === 1 ? 'y' : 'ies'}.` : 'Every story was already in the database.'))
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => require('../db/knex').destroy());
