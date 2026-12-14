'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { getBuildPlan, ensureNativeExecutable } = require('../scripts/build-document-engine');

test('native engine builds target the approved Windows, universal macOS and Linux x64 architectures', () => {
  assert.deepEqual(getBuildPlan('win').targets, ['x86_64-pc-windows-msvc']);
  assert.deepEqual(getBuildPlan('mac').targets, ['aarch64-apple-darwin', 'x86_64-apple-darwin']);
  assert.deepEqual(getBuildPlan('linux').targets, ['x86_64-unknown-linux-gnu']);
  assert.equal(getBuildPlan('mac').directory, 'macos-universal');
});

test('native engine build planner rejects unknown platforms', () => {
  assert.throws(() => getBuildPlan('android'), /Choose win, mac or linux/);
});


test('macOS and Linux native engine binaries receive executable permissions after linking', () => {
  const calls = [];
  const chmod = (filePath, mode) => calls.push({ filePath, mode });
  ensureNativeExecutable('/build/macos-universal/brightdesk-document-engine', 'mac', chmod);
  ensureNativeExecutable('/build/linux-x64/brightdesk-document-engine', 'linux', chmod);
  ensureNativeExecutable('C:\\build\\windows-x64\\brightdesk-document-engine.exe', 'win', chmod);
  assert.deepEqual(calls, [
    { filePath: '/build/macos-universal/brightdesk-document-engine', mode: 0o755 },
    { filePath: '/build/linux-x64/brightdesk-document-engine', mode: 0o755 }
  ]);
});

test('native engine executable permission helper applies mode 0755 to an actual Unix binary', { skip: process.platform === 'win32' }, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-engine-mode-'));
  const filePath = path.join(directory, 'brightdesk-document-engine');
  try {
    fs.writeFileSync(filePath, Buffer.alloc(2048, 0));
    fs.chmodSync(filePath, 0o644);
    ensureNativeExecutable(filePath, 'mac');
    assert.notEqual(fs.statSync(filePath).mode & 0o111, 0);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});


test('universal macOS binary validation requires both Intel and Apple Silicon slices', () => {
  const { assertUniversalMacArchitectures } = require('../scripts/build-document-engine');
  assert.deepEqual(
    assertUniversalMacArchitectures('x86_64 arm64'),
    ['x86_64', 'arm64']
  );
  assert.deepEqual(
    assertUniversalMacArchitectures('arm64 x86_64'),
    ['arm64', 'x86_64']
  );
  assert.throws(
    () => assertUniversalMacArchitectures('arm64'),
    /both x86_64 and arm64/
  );
  assert.throws(
    () => assertUniversalMacArchitectures('x86_64'),
    /both x86_64 and arm64/
  );
  assert.throws(
    () => assertUniversalMacArchitectures(''),
    /both x86_64 and arm64/
  );
});
