'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { verifyPackagedDocumentEngine } = require('../scripts/verify-packaged-document-engine');

const CASES = [
  {
    platform: 'win',
    bundle: ['win-unpacked'],
    resources: 'resources',
    directory: 'windows-x64',
    binary: 'brightdesk-document-engine.exe'
  },
  {
    platform: 'mac',
    bundle: ['mac-universal', 'Brightdesk Pages.app', 'Contents'],
    resources: 'Resources',
    directory: 'macos-universal',
    binary: 'brightdesk-document-engine'
  },
  {
    platform: 'linux',
    bundle: ['linux-unpacked'],
    resources: 'resources',
    directory: 'linux-x64',
    binary: 'brightdesk-document-engine'
  }
];

function createPackagedApp(root, entry) {
  const resources = path.join(root, ...entry.bundle, entry.resources);
  fs.mkdirSync(path.join(resources, 'document-engine', entry.directory), { recursive: true });
  fs.writeFileSync(path.join(resources, 'app.asar'), 'test app archive');
  const binary = path.join(resources, 'document-engine', entry.directory, entry.binary);
  fs.writeFileSync(binary, Buffer.alloc(2048, 7));
  if (entry.platform !== 'win') fs.chmodSync(binary, 0o755);
  return binary;
}

for (const entry of CASES) {
  test(`verifies the ${entry.platform} Pages app archive and native sidecar layout`, () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-engine-'));
    try {
      const binary = createPackagedApp(root, entry);
      const result = verifyPackagedDocumentEngine({ directory: root, platform: entry.platform });
      assert.equal(result.platform, entry.platform);
      assert.equal(result.bytes, 2048);
      assert.match(result.sha256, /^[a-f0-9]{64}$/);
      assert.ok(result.enginePath.endsWith(entry.binary));
      assert.ok(result.appArchivePath.endsWith('app.asar'));
      assert.equal(path.isAbsolute(result.enginePath), false);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}

test('rejects a packaged app when its native sidecar is missing', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-engine-missing-'));
  try {
    const entry = CASES.find(item => item.platform === 'linux');
    const resources = path.join(root, ...entry.bundle, entry.resources);
    fs.mkdirSync(resources, { recursive: true });
    fs.writeFileSync(path.join(resources, 'app.asar'), 'test app archive');
    assert.throws(
      () => verifyPackagedDocumentEngine({ directory: root, platform: 'linux' }),
      /exactly one native document-engine binary/
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects duplicate native sidecar candidates', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-engine-duplicate-'));
  try {
    const entry = CASES.find(item => item.platform === 'linux');
    const binary = createPackagedApp(root, entry);
    const duplicate = path.join(root, 'second', 'resources', 'document-engine', entry.directory, entry.binary);
    fs.mkdirSync(path.dirname(duplicate), { recursive: true });
    fs.copyFileSync(binary, duplicate);
    assert.throws(
      () => verifyPackagedDocumentEngine({ directory: root, platform: 'linux' }),
      /exactly one native document-engine binary/
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects a non-executable Unix native sidecar', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-engine-mode-'));
  try {
    const entry = CASES.find(item => item.platform === 'linux');
    const binary = createPackagedApp(root, entry);
    fs.chmodSync(binary, 0o644);
    assert.throws(
      () => verifyPackagedDocumentEngine({ directory: root, platform: 'linux' }),
      /executable permission/
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects the wrong native sidecar architecture folder', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-engine-architecture-'));
  try {
    const entry = CASES.find(item => item.platform === 'mac');
    const resources = path.join(root, ...entry.bundle, entry.resources);
    fs.mkdirSync(path.join(resources, 'document-engine', 'macos-arm64'), { recursive: true });
    fs.writeFileSync(path.join(resources, 'app.asar'), 'test app archive');
    const binary = path.join(resources, 'document-engine', 'macos-arm64', entry.binary);
    fs.writeFileSync(binary, Buffer.alloc(2048, 9));
    fs.chmodSync(binary, 0o755);
    assert.throws(
      () => verifyPackagedDocumentEngine({ directory: root, platform: 'mac' }),
      /exactly one native document-engine binary/
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('does not follow symbolic links while scanning packaged resources', { skip: process.platform === 'win32' }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-engine-symlink-'));
  try {
    const entry = CASES.find(item => item.platform === 'linux');
    const binary = createPackagedApp(root, entry);
    const linkedResources = path.join(root, 'mirror', entry.resources);
    fs.mkdirSync(path.dirname(linkedResources), { recursive: true });
    fs.symlinkSync(path.join(root, ...entry.bundle, entry.resources), linkedResources, 'dir');
    const result = verifyPackagedDocumentEngine({ directory: root, platform: 'linux' });
    assert.equal(result.bytes, 2048);
    assert.equal(result.enginePath, path.relative(root, binary).split(path.sep).join('/'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test('rejects an expected sidecar when a second architecture binary is also bundled', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-engine-mixed-arch-'));
  try {
    const entry = CASES.find(item => item.platform === 'mac');
    createPackagedApp(root, entry);
    const resources = path.join(root, ...entry.bundle, entry.resources);
    const unexpected = path.join(resources, 'document-engine', 'macos-arm64', entry.binary);
    fs.mkdirSync(path.dirname(unexpected), { recursive: true });
    fs.writeFileSync(unexpected, Buffer.alloc(2048, 3));
    fs.chmodSync(unexpected, 0o755);
    assert.throws(
      () => verifyPackagedDocumentEngine({ directory: root, platform: 'mac' }),
      /exactly one native document-engine binary/
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test('requires the Electron archive and native sidecar to belong to the same app bundle', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-engine-split-app-'));
  try {
    const entry = CASES.find(item => item.platform === 'mac');
    const binary = createPackagedApp(root, entry);
    const originalArchive = path.join(root, ...entry.bundle, entry.resources, 'app.asar');
    fs.unlinkSync(originalArchive);
    const otherArchive = path.join(root, 'Other Pages.app', 'Contents', 'Resources', 'app.asar');
    fs.mkdirSync(path.dirname(otherArchive), { recursive: true });
    fs.writeFileSync(otherArchive, 'different app archive');
    assert.ok(fs.existsSync(binary));
    assert.throws(
      () => verifyPackagedDocumentEngine({ directory: root, platform: 'mac' }),
      /same Electron app bundle/
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
