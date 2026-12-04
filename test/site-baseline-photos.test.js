const { test } = require('node:test');
const assert = require('node:assert/strict');
const pages = require('../data/site-pages');
const photoContext = require('../lib/photo-context');

test('an unavailable default section photo uses a placeholder and does not block draft validation', () => {
  photoContext.run(new Map(), () => {
    const baseline = pages.baseline('solomon-islands');
    assert.equal(baseline.sections[0].content.photo, '');
    assert.deepEqual(pages.validate('solomon-islands', baseline).errors, {});
  });
  assert.equal(pages.definition('solomon-islands').defaults.sections[0].content.photo, 'flag-day-women');
});
