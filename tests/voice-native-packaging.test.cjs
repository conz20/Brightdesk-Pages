'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  EXPECTED_ONEDNN_REVISION,
  EXPECTED_RUNTIME_REVISION,
  verifyNativeVoiceRuntime
} = require('../scripts/verify-native-voice-runtime');

function makeRuntime(platform = 'linux', extraFiles = []) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pages-voice-'));
  const executable = platform === 'win32' ? 'brightdesk-voice-native-host.exe' : 'brightdesk-voice-native-host';
  const library = platform === 'win32' ? 'dnnl.dll' : platform === 'darwin' ? 'libdnnl.3.dylib' : 'libdnnl.so.3';
  const rows = [
    [executable, 'native host binary'],
    [library, 'oneDNN CPU runtime'],
    ['LICENSE-ONEDNN.txt', 'Apache License 2.0'],
    ['THIRD-PARTY-PROGRAMS-ONEDNN.txt', 'oneDNN notices'],
    ...extraFiles
  ].map(([name, data]) => {
    fs.writeFileSync(path.join(directory, name), data);
    return { name, sha256: crypto.createHash('sha256').update(data).digest('hex') };
  });
  fs.writeFileSync(path.join(directory, 'voice-runtime-manifest.json'), JSON.stringify({
    version: 1, runtimeRevision: EXPECTED_RUNTIME_REVISION,
    oneDNNRevision: EXPECTED_ONEDNN_REVISION, platform,
    arch: platform === 'darwin' ? 'universal2' : 'x64', files: rows
  }));
  return directory;
}

test('accepts complete Windows, macOS and Linux native runtime resource sets', () => {
  for (const platform of ['win32', 'darwin', 'linux']) {
    const directory = makeRuntime(platform);
    try {
      const result = verifyNativeVoiceRuntime({ directory, platform });
      assert.equal(result.fileCount, 4);
      assert.equal(result.oneDNNRevision, EXPECTED_ONEDNN_REVISION);
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  }
});

test('rejects a modified oneDNN runtime library', () => {
  const directory = makeRuntime('linux');
  try {
    fs.appendFileSync(path.join(directory, 'libdnnl.so.3'), 'modified');
    assert.throws(() => verifyNativeVoiceRuntime({ directory, platform: 'linux' }), /SHA-256/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('rejects bundled voice model weights', () => {
  const directory = makeRuntime('linux', [['included.vfrm', 'model weights']]);
  try {
    assert.throws(() => verifyNativeVoiceRuntime({ directory, platform: 'linux' }), /Model weights must not be bundled/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('rejects a runtime built from a different RVC revision', () => {
  const directory = makeRuntime('linux');
  try {
    const manifestPath = path.join(directory, 'voice-runtime-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.runtimeRevision = '0'.repeat(40);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.throws(() => verifyNativeVoiceRuntime({ directory, platform: 'linux' }), /does not match the pinned build/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
