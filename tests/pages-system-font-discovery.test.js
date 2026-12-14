'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const { selectableFontFamilyEntries, LOCAL_SYSTEM_ONLY_FONT_FAMILIES } = require('../src/pages-font-catalogue');

const approvedFamilies = {
  Inter: 'Inter',
  'Aptos': 'Aptos',
  'Aptos Display': '"Aptos Display"',
  'Aptos Mono': '"Aptos Mono"',
  'Aptos Narrow': '"Aptos Narrow"',
  'Aptos Serif': '"Aptos Serif"',
  Arial: 'Arial, sans-serif'
};

function systemCollection(names) {
  return {
    available: true,
    status: 'available',
    source: 'system',
    platform: 'windows',
    provider: 'windows-directwrite',
    families: names.map(familyName => ({
      familyName,
      faces: [{ faceName: familyName, style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }]
    }))
  };
}

test('Pages keeps ordinary approved fonts selectable without requiring an OS collector', () => {
  const entries = selectableFontFamilyEntries(approvedFamilies, null);
  assert.deepEqual(entries.map(([family]) => family), ['Inter', 'Arial']);
});

test('Pages exposes each Aptos variant only when the operating system reports that exact family', () => {
  const collection = systemCollection(['Aptos', 'Aptos Display', 'Aptos Serif']);
  const entries = selectableFontFamilyEntries(approvedFamilies, collection);
  assert.deepEqual(entries.map(([family]) => family), ['Inter', 'Aptos', 'Aptos Display', 'Aptos Serif', 'Arial']);
});

test('Pages matching is case-insensitive but never invents an Aptos family', () => {
  const collection = systemCollection(['aptos mono', 'APTOS NARROW', 'Aptos Extra']);
  const entries = selectableFontFamilyEntries(approvedFamilies, collection);
  assert.deepEqual(entries.map(([family]) => family), ['Inter', 'Aptos Mono', 'Aptos Narrow', 'Arial']);
});

test('unsupported or unavailable discovery results leave all local-only Aptos choices hidden', () => {
  for (const result of [
    { available: false, status: 'unavailable', families: [] },
    { available: false, status: 'unsupported', families: [] },
    { available: true, status: 'available', source: 'catalogue', families: [{ familyName: 'Aptos', faces: [] }] },
    null
  ]) {
    const entries = selectableFontFamilyEntries(approvedFamilies, result);
    assert.deepEqual(entries.map(([family]) => family), ['Inter', 'Arial']);
  }
});

test('Pages identifies the five Aptos names as local-system-only, not bundled fonts', () => {
  assert.deepEqual([...LOCAL_SYSTEM_ONLY_FONT_FAMILIES], [
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ]);
  const fontCss = fs.readFileSync(path.join(root, 'src', 'fonts.css'), 'utf8');
  assert.doesNotMatch(fontCss, /font-family:\s*["']Aptos(?: Display| Mono| Narrow| Serif)?["']/i);
});

test('Pages loads the family-choice policy before app.js and filters only the ribbon menu', () => {
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.ok(html.indexOf('pages-font-catalogue.js') >= 0);
  assert.ok(html.indexOf('pages-font-catalogue.js') < html.indexOf('app.js'));
  assert.match(app, /selectableFontFamilyEntries\(SAFE_PAGES_FONT_FAMILIES/);
  assert.match(app, /discoverSystemFonts/);
  assert.match(app, /pagesSystemFontCollection/);
  assert.match(app, /function isSafePagesInlineStyle/);
  assert.match(app, /SAFE_PAGES_FONT_FAMILIES/);
  assert.match(app, /'Aptos': 'Aptos'/, 'the document sanitizer must keep legacy Aptos styles readable');
});

test('Pages exposes system-font discovery only through an authorised main-frame IPC route', () => {
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  assert.match(main, /ipcMain\.handle\('system-fonts:discover'/);
  assert.match(main, /senderIsMainFrame\(event\)/);
  assert.match(main, /systemFontDiscovery\.discover\(\)/);
  assert.match(preload, /discoverSystemFonts:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('system-fonts:discover'\)/);
});

test('Pages installer includes the pinned JS contract and native helper outside ASAR', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.includes('vendor/brightdesk-type-preview/src/**/*'));
  assert.ok(pkg.build.extraResources.some(item =>
    item.from === 'native/system-font-discovery' &&
    item.to === 'native/system-font-discovery'
  ));
  assert.ok(pkg.scripts['build:system-font-discovery']);
  assert.deepEqual(pkg.build.deb.depends, ['default', 'libfontconfig1']);
});


test('Pages vendored Type Preview collector sources match pinned upstream Git blobs and contain no font binaries', () => {
  const vendorRoot = path.join(root, 'vendor', 'brightdesk-type-preview');
  const vendorNote = fs.readFileSync(path.join(vendorRoot, 'VENDOR.md'), 'utf8');
  assert.match(vendorNote, /911557657bdfc10f034877851a0f90c1bab1c6e2/);
  assert.match(vendorNote, /82cdccb37a01a6be6eb066b74aafd912aa346432/);

  const expectedBlobs = {
    'src/system-fonts.mjs': 'a6f8e7decbfa473fd4ec87f29a9061822a9efcf8',
    'src/native-system-fonts.mjs': '205f190045956e16c328813ee96565a89ca7f153',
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

  for (const [relativePath, expectedSha] of Object.entries(expectedBlobs)) {
    const bytes = fs.readFileSync(path.join(vendorRoot, relativePath));
    const actualSha = crypto.createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    assert.equal(actualSha, expectedSha, relativePath + ' must match its pinned upstream Git blob');
  }

  const vendoredPaths = fs.readdirSync(vendorRoot, { recursive: true }).join('\n');
  assert.doesNotMatch(vendoredPaths, /\.(?:ttf|otf|ttc|woff2?|eot)$/i);
});


test('Pages vendor source matches reviewed upstream blob IDs and contains no font binaries', () => {
  const vendorRoot = path.join(root, 'vendor', 'brightdesk-type-preview');
  const note = fs.readFileSync(path.join(vendorRoot, 'VENDOR.md'), 'utf8');
  assert.match(note, /911557657bdfc10f034877851a0f90c1bab1c6e2/);
  assert.match(note, /82cdccb37a01a6be6eb066b74aafd912aa346432/);
  const expectedBlobs = {
    'src/system-fonts.mjs': 'a6f8e7decbfa473fd4ec87f29a9061822a9efcf8',
    'src/native-system-fonts.mjs': '205f190045956e16c328813ee96565a89ca7f153',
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
  for (const [relativePath, expectedSha] of Object.entries(expectedBlobs)) {
    const bytes = fs.readFileSync(path.join(vendorRoot, relativePath));
    const actualSha = crypto.createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    assert.equal(actualSha, expectedSha, relativePath);
  }
  const vendoredPaths = fs.readdirSync(vendorRoot, { recursive: true }).join('\n');
  assert.doesNotMatch(vendoredPaths, /\.(?:ttf|otf|ttc|woff2?|eot)$/i);
});

test('Pages standalone and desktop installers package the JS contract and external helper', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const appBuilder = fs.readFileSync(path.join(root, 'electron-builder.app.config.js'), 'utf8');
  const desktopWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'desktop-installers.yml'), 'utf8');
  const nativeWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'native-system-font-discovery.yml'), 'utf8');
  assert.ok(pkg.build.files.includes('vendor/brightdesk-type-preview/src/**/*'));
  assert.ok(pkg.build.extraResources.some(item =>
    item.from === 'native/system-font-discovery' && item.to === 'native/system-font-discovery'
  ));
  assert.deepEqual(pkg.build.deb.depends, ['default', 'libfontconfig1']);
  assert.ok(pkg.scripts['build:system-font-discovery']);
  assert.match(appBuilder, /vendor\\/brightdesk-type-preview\\/src\\/\\*\\*\\/\\*/);
  assert.match(appBuilder, /from: 'native\\/system-font-discovery'/);
  assert.match(appBuilder, /deb: \\{ depends: \\['default', 'libfontconfig1'\\] \\}/);
  assert.ok(desktopWorkflow.includes('node scripts/verify-system-font-helper-packaging.js \${{ matrix.platform }} release/apps/pages 1'));
  assert.ok(nativeWorkflow.includes('runs-on: \${{ matrix.os }}'));
  assert.ok(nativeWorkflow.includes('ubuntu-latest') && nativeWorkflow.includes('macos-latest') && nativeWorkflow.includes('windows-latest'));
  assert.ok(nativeWorkflow.includes('node scripts/build-system-font-discovery.js'));
});
