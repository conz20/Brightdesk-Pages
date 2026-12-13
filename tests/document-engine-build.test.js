'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getBuildPlan } = require('../scripts/build-document-engine');

test('native engine builds target the approved Windows, universal macOS and Linux x64 architectures', () => {
  assert.deepEqual(getBuildPlan('win').targets, ['x86_64-pc-windows-msvc']);
  assert.deepEqual(getBuildPlan('mac').targets, ['aarch64-apple-darwin', 'x86_64-apple-darwin']);
  assert.deepEqual(getBuildPlan('linux').targets, ['x86_64-unknown-linux-gnu']);
  assert.equal(getBuildPlan('mac').directory, 'macos-universal');
});

test('native engine build planner rejects unknown platforms', () => {
  assert.throws(() => getBuildPlan('android'), /Choose win, mac or linux/);
});
