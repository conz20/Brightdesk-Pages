'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULTS, read, howToPaste, isTimeToSave } = require('../src/pages-advanced-options.js');

test('choices are read back, and anything damaged is as it was at first', () => {
  for (const raw of [null, '', 'no', '[]', '7', '{"units":"miles","replaces":"yes","insertKey":1}']) assert.deepEqual(read(raw), DEFAULTS, String(raw));
  assert.deepEqual(read('{"units":"in","replaces":false,"other":true}'), {
    ...DEFAULTS,
    units: 'in',
    replaces: false
  });
});

test('a recovery copy is made when the chosen time has gone by, and not before', () => {
  const choices = { ...DEFAULTS, recovery: '60' };
  assert.deepEqual(
    [59999, 60000, 60001].map(now => isTimeToSave({ choices, last: 0, now })),
    [false, true, true]
  );
  assert.equal(DEFAULTS.recovery, '10');
});

test('pasting follows the choice for where the words came from', () => {
  const choices = { ...DEFAULTS, pasteWithin: 'merge', pasteOther: 'text' };
  const how = more =>
    howToPaste({
      choices,
      html: '<b>Hello you</b>',
      text: 'Hello you',
      copied: null,
      ...more
    });
  assert.equal(how({}), 'text', 'from another program');
  assert.equal(how({ copied: 'Hello\nyou' }), 'merge', 'from this document');
  assert.equal(how({ copied: 'Something else' }), 'text', 'copied here first, and then somewhere else');
  assert.equal(how({ copied: 'Hello you', html: '' }), 'text', 'there is nothing to merge');
  assert.equal(how({ html: '', text: '' }), null, 'a picture is left to the window');
  assert.equal(how({ choices: DEFAULTS }), null, 'nothing changes until somebody chooses it');
});
