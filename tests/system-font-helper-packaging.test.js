'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  verifyMacOSSystemFontHelpers
} = require('../scripts/verify-macos-system-font-helper');
const {
  verifySystemFontHelperPackaging
} = require('../scripts/verify-system-font-helper-packaging');

function createAppBundle(t, helperContents = 'universal test binary') {
  const releaseRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-macos-package-'));
  t.after(() => fs.rmSync(releaseRoot, { recursive: true, force: true }));
  const appPath = path.join(releaseRoot, 'mac-universal', 'Brightdesk Office Suite.app');
  const resourcesDirectory = path.join(appPath, 'Contents', 'Resources');
  const helperPath = path.join(resourcesDirectory, 'native', 'system-font-discovery', 'brightdesk-font-discovery');
  fs.mkdirSync(path.dirname(helperPath), { recursive: true });
  fs.writeFileSync(path.join(resourcesDirectory, 'app.asar'), 'test app archive');
  fs.writeFileSync(helperPath, helperContents);
  fs.chmodSync(helperPath, 0o755);
  return { releaseRoot, appPath, resourcesDirectory, helperPath };
}

function createUnpackedApp(t, platform, index = 1) {
  const releaseRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-unpacked-package-'));
  t.after(() => fs.rmSync(releaseRoot, { recursive: true, force: true }));
  const resourcesDirectory = path.join(releaseRoot, 'apps', 'product-' + index, platform + '-unpacked', 'resources');
  const helperName = platform === 'win32'
    ? 'brightdesk-directwrite-discovery.exe'
    : 'brightdesk-fontconfig-discovery';
  const helperPath = path.join(resourcesDirectory, 'native', 'system-font-discovery', helperName);
  fs.mkdirSync(path.dirname(helperPath), { recursive: true });
  fs.writeFileSync(path.join(resourcesDirectory, 'app.asar'), 'test app archive');
  fs.writeFileSync(helperPath, 'test helper');
  if (platform === 'linux') fs.chmodSync(helperPath, 0o755);
  return { releaseRoot, resourcesDirectory, helperPath };
}

test('accepts a packaged executable inside the universal app resources with both CPU architectures', t => {
  const { releaseRoot, appPath, resourcesDirectory, helperPath } = createAppBundle(t);
  const result = verifyMacOSSystemFontHelpers({
    releaseRoot,
    inspectArchitectures: file => {
      assert.equal(file, helperPath);
      return ['arm64', 'x86_64'];
    }
  });

  assert.deepEqual(result.resourcesDirectories, [resourcesDirectory]);
  assert.deepEqual(result.verifiedHelpers, [{
    resourcesDirectory,
    helperPath,
    architectures: ['arm64', 'x86_64']
  }]);
  assert.equal(fs.existsSync(appPath), true);
});

test('rejects a Mac app bundle when the native helper is missing from Resources', t => {
  const { releaseRoot, helperPath } = createAppBundle(t);
  fs.rmSync(helperPath);
  assert.throws(() => verifyMacOSSystemFontHelpers({
    releaseRoot,
    inspectArchitectures: () => ['arm64', 'x86_64']
  }), /native system-font helper is missing/i);
});

test('rejects a packaged Mac helper without both universal architecture slices', t => {
  const { releaseRoot } = createAppBundle(t);
  assert.throws(() => verifyMacOSSystemFontHelpers({
    releaseRoot,
    inspectArchitectures: () => ['arm64']
  }), /must contain both arm64 and x86_64/i);
});

test('rejects a Mac native helper that is not executable', t => {
  const { releaseRoot, helperPath } = createAppBundle(t);
  fs.chmodSync(helperPath, 0o644);
  assert.throws(() => verifyMacOSSystemFontHelpers({
    releaseRoot,
    inspectArchitectures: () => ['arm64', 'x86_64']
  }), /must be executable/i);
});

test('rejects an installer build with no packaged macOS app resources', t => {
  const releaseRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-no-app-'));
  t.after(() => fs.rmSync(releaseRoot, { recursive: true, force: true }));
  assert.throws(() => verifyMacOSSystemFontHelpers({
    releaseRoot,
    inspectArchitectures: () => ['arm64', 'x86_64']
  }), /no packaged macOS Electron app resources/i);
});

test('verifies the helper in a packaged Windows resources directory', t => {
  const { releaseRoot, resourcesDirectory, helperPath } = createUnpackedApp(t, 'win32');
  const result = verifySystemFontHelperPackaging({ platform: 'win', releaseRoot, expectedBundles: 1 });
  assert.deepEqual(result.resourcesDirectories, [resourcesDirectory]);
  assert.equal(result.verifiedHelpers[0].helperPath, helperPath);
  assert.deepEqual(result.verifiedHelpers[0].architectures, []);
});

test('verifies an executable Linux Fontconfig helper in a packaged resources directory', t => {
  const { releaseRoot, resourcesDirectory, helperPath } = createUnpackedApp(t, 'linux');
  const result = verifySystemFontHelperPackaging({ platform: 'linux', releaseRoot, expectedBundles: 1 });
  assert.deepEqual(result.resourcesDirectories, [resourcesDirectory]);
  assert.equal(result.verifiedHelpers[0].helperPath, helperPath);
});

test('verifies all eleven Suite and standalone app resource bundles when requested', t => {
  const releaseRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-eleven-apps-'));
  t.after(() => fs.rmSync(releaseRoot, { recursive: true, force: true }));
  const resources = [];
  for (let index = 1; index <= 11; index += 1) {
    const resourcesDirectory = path.join(releaseRoot, index === 1 ? 'win-unpacked' : 'apps/product-' + index + '/win-unpacked', 'resources');
    const helperPath = path.join(resourcesDirectory, 'native', 'system-font-discovery', 'brightdesk-directwrite-discovery.exe');
    fs.mkdirSync(path.dirname(helperPath), { recursive: true });
    fs.writeFileSync(path.join(resourcesDirectory, 'app.asar'), 'archive');
    fs.writeFileSync(helperPath, 'exe');
    resources.push(resourcesDirectory);
  }
  const result = verifySystemFontHelperPackaging({ platform: 'win', releaseRoot, expectedBundles: 11 });
  assert.equal(result.verifiedHelpers.length, 11);
  assert.deepEqual(result.resourcesDirectories, resources.sort());
});

test('rejects a missing helper from any one of the expected installer bundles', t => {
  const releaseRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-incomplete-apps-'));
  t.after(() => fs.rmSync(releaseRoot, { recursive: true, force: true }));
  for (let index = 1; index <= 2; index += 1) {
    const resourcesDirectory = path.join(releaseRoot, 'apps/product-' + index, 'win-unpacked', 'resources');
    fs.mkdirSync(resourcesDirectory, { recursive: true });
    fs.writeFileSync(path.join(resourcesDirectory, 'app.asar'), 'archive');
    if (index === 1) {
      const helperPath = path.join(resourcesDirectory, 'native', 'system-font-discovery', 'brightdesk-directwrite-discovery.exe');
      fs.mkdirSync(path.dirname(helperPath), { recursive: true });
      fs.writeFileSync(helperPath, 'exe');
    }
  }
  assert.throws(() => verifySystemFontHelperPackaging({
    platform: 'win',
    releaseRoot,
    expectedBundles: 2
  }), /native system-font helper is missing/i);
});
