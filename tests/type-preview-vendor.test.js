'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const vendorRoot = path.join(root, 'vendor', 'brightdesk-type-preview');
const expectedBlobs = {
  'src/system-fonts.mjs': 'a6f8e7decbfa473fd4ec87f29a9061822a9efcf8',
  'src/native-system-fonts.mjs': 'b6dcfb57ac5da022164cdd4eb1619320f678f30f',
  'src/font-catalogue.mjs': 'f0c6d7ac42e07df7ae20bc291cd1d82ddb1dcf88',
  'native/linux-font-discovery/Makefile': '26d61c9b55b62e385a068a4caab3679102a8e27e',
  'native/linux-font-discovery/README.md': '2e93e9ed234ec47f047af7da5daa77fe5e17dfa3',
  'native/linux-font-discovery/src/main.c': '92751bb36c406d2baa407c4f087a9e57a19c4ea8',
  'native/linux-font-discovery/test/collector.test.mjs': 'dea9b95300c9aed412b4cb83dccaa09db70eb082',
  'native/macos-font-discovery/Package.swift': 'b62c72b7ce42c5519d2a5fd4f53252ad1cd9535f',
  'native/macos-font-discovery/README.md': '20640200930243afa945cd976810577a39bc8b01',
  'native/macos-font-discovery/Sources/BrightdeskFontDiscovery/main.swift': 'fa5837cb43fe5bed669c0a7263d35b880893d46a',
  'native/macos-font-discovery/Sources/BrightdeskFontDiscoveryCore/FontDiscovery.swift': 'a868ebe4d0caf8f6afb36711940c8d4273080c7b',
  'native/macos-font-discovery/test/collector.test.mjs': '99c21665d30ad4d8799f815337ec2f7134701462',
  'native/windows-font-discovery/CMakeLists.txt': '4d2485e6d7f011c7621f11f789416eda68cf892e',
  'native/windows-font-discovery/README.md': '9dda6d793be5a2f028448b0ed7e2fd875705f85e',
  'native/windows-font-discovery/src/main.cpp': '056fc735b548edd046416b59eb74b8338d324e40',
  'native/windows-font-discovery/test/collector.test.mjs': '1e6d1304e6da1a3705a94164688032b85ae7ed2b'
};

test('the offline Type Preview snapshot matches the reviewed source blobs and Windows timeout adaptation', () => {
  const provenance = fs.readFileSync(path.join(vendorRoot, 'VENDOR.md'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(vendorRoot, 'package.json'), 'utf8'));
  assert.match(provenance, /911557657bdfc10f034877851a0f90c1bab1c6e2/);
  assert.match(provenance, /82cdccb37a01a6be6eb066b74aafd912aa346432/);
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
  assert.match(fs.readFileSync(path.join(vendorRoot, 'src', 'native-system-fonts.mjs'), 'utf8'), /process\.platform === 'win32' \? 45_000 : 15_000/);
  for (const [relativePath, expected] of Object.entries(expectedBlobs)) {
    const bytes = fs.readFileSync(path.join(vendorRoot, relativePath));
    const actual = crypto.createHash('sha1').update(Buffer.from('blob ' + bytes.length + '\0')).update(bytes).digest('hex');
    assert.equal(actual, expected, relativePath + ' must remain byte-identical to its pinned source.');
  }
});

test('the source-only snapshot contains no bundled or embeddable font files', () => {
  const paths = fs.readdirSync(vendorRoot, { recursive: true }).map(String);
  assert.doesNotMatch(paths.join('\n'), /\.(?:ttf|otf|ttc|woff2?|eot)$/i);
});

test('exports only normalised system font discovery and catalogue functions', async () => {
  const api = await import('../vendor/brightdesk-type-preview/src/index.mjs');
  for (const name of [
    'discoverSystemFonts',
    'findSystemFontFamilies',
    'normalizeSystemFontCollection',
    'createMacOSCoreTextAdapter',
    'createLinuxFontconfigAdapter',
    'createWindowsDirectWriteAdapter',
    'parseMacOSCoreTextOutput',
    'parseLinuxFontconfigOutput',
    'parseWindowsDirectWriteOutput',
    'createFontCatalogueCollection'
  ]) assert.equal(typeof api[name], 'function', name);
  assert.equal('createPreviewModel' in api, false);
});
