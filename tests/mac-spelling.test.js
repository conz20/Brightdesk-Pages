'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { wakeMacSpelling } = require('../src/mac-spelling');

test('the spelling checker of macOS is started once the window is there, and only there', () => {
  const look = platform => {
    const done = [];
    let loaded = null;
    const contents = { on: (name, act) => { loaded = [name, act]; }, isDestroyed: () => false, session: { setSpellCheckerEnabled: on => done.push(on) } };
    wakeMacSpelling(contents, { platform, later: act => act() });
    loaded?.[1]();
    return [loaded?.[0], done];
  };
  assert.deepEqual(look('darwin'), ['did-finish-load', [false, true]]);
  assert.deepEqual(look('win32'), [undefined, []]);
  assert.deepEqual(look('linux'), [undefined, []]);
});
