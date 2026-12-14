'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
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
