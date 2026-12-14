'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { isSafePagesInlineStyle } = require('../src/pages-font-style-safety.js');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const blobSha = content => crypto.createHash('sha1')
  .update(Buffer.from('blob ' + Buffer.byteLength(content, 'utf8') + '\0'))
  .update(Buffer.from(content, 'utf8'))
  .digest('hex');

const PINS = {
  designSystem: {
    repository: 'conz20/Brightdesk-Design-System',
    commit: '30f18f9c5b080a94f956203cc8a5f5f39227cd66',
    picker: { path: 'components/font-picker.js', blob: 'cde7a66e32bc7822d33797440a42bc168a6b36b7' },
    css: { path: 'css/font-picker.css', blob: '5d71f51341729feca77629199f2356c3281f89f0' }
  },
  typePreview: {
    repository: 'conz20/Brightdesk-Type-Preview',
    commit: 'b7cdf9f457ce67cf0cc9c234399f7a3ed1fbc5f8',
    catalogue: { path: 'src/font-catalogue.mjs', blob: 'f0c6d7ac42e07df7ae20bc291cd1d82ddb1dcf88' },
    systemFonts: { path: 'src/system-fonts.mjs', blob: 'a6f8e7decbfa473fd4ec87f29a9061822a9efcf8' }
  },
  fonts: {
    repository: 'conz20/Brightdesk-Fonts',
    commit: 'b5c7e6af04005bfac64013d7bb2c4db968dd886b',
    catalogue: { path: 'catalogue/fonts.json', blob: 'b1a445e356bd4e390a4a990b65c8acfbfc95106d' },
    details: { path: 'catalogue/font-details.json', blob: '2d1b42ee7fc2cbbf065361b257bef92d31939335' }
  }
};

const FONT_IDS = ['inter', 'roboto', 'opensans', 'ibmplexsans', 'playfairdisplay', 'archivo', 'geist-mono', 'carter-one'];
const FONT_FAMILIES = ['Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Archivo', 'Geist Mono', 'Carter One'];

test('the Pages picker vendor sources match pinned Brightdesk repositories exactly', () => {
  const files = [
    ['src/vendor/brightdesk-design-system/font-picker.js', PINS.designSystem.picker.blob],
    ['src/vendor/brightdesk-design-system/font-picker.css', PINS.designSystem.css.blob],
    ['src/vendor/brightdesk-type-preview/font-catalogue.mjs', PINS.typePreview.catalogue.blob],
    ['src/vendor/brightdesk-type-preview/system-fonts.mjs', PINS.typePreview.systemFonts.blob],
    ['src/vendor/brightdesk-fonts/fonts.json', PINS.fonts.catalogue.blob],
    ['src/vendor/brightdesk-fonts/font-details.json', PINS.fonts.details.blob]
  ];
  for (const [file, expected] of files) assert.equal(blobSha(read(file)), expected, file + ' must match its exact upstream Git blob');
  const provenance = JSON.parse(read('src/vendor/brightdesk-font-picker/UPSTREAM.json'));
  assert.equal(provenance.designSystem.repository, PINS.designSystem.repository);
  assert.equal(provenance.designSystem.commit, PINS.designSystem.commit);
  assert.equal(provenance.designSystem.browserBuild, 'src/vendor/brightdesk-design-system/font-picker.browser.js');
  assert.equal(provenance.typePreview.repository, PINS.typePreview.repository);
  assert.equal(provenance.typePreview.commit, PINS.typePreview.commit);
  assert.equal(provenance.typePreview.browserBuild, 'src/vendor/brightdesk-type-preview/type-preview.browser.js');
  assert.equal(provenance.fonts.repository, PINS.fonts.repository);
  assert.equal(provenance.fonts.commit, PINS.fonts.commit);
  assert.equal(provenance.fonts.browserBuild, 'src/vendor/brightdesk-fonts/catalogue-data.js');
  assert.deepEqual(provenance.fonts.locallyInstalledPackageIds, FONT_IDS);
});

test('the browser picker bundles only the pinned local component and exposes its public API', () => {
  const source = read('src/vendor/brightdesk-design-system/font-picker.browser.js');
  assert.match(source, /BrightdeskFontPicker/);
  assert.match(source, /createFontPicker/);
  assert.match(source, /normalizeFontFamilies/);
  assert.match(source, /escapeFontFamily/);
  assert.doesNotMatch(source, /^\s*import\s/m);
  assert.doesNotMatch(source, /^\s*export\s/m);
  assert.doesNotMatch(source, /https?:\/\//i);
});

test('the local Type Preview browser adapter combines the pinned catalogue with bundled font IDs', () => {
  const data = read('src/vendor/brightdesk-fonts/catalogue-data.js');
  const preview = read('src/vendor/brightdesk-type-preview/type-preview.browser.js');
  const context = {};
  context.window = context;
  context.globalThis = context;
  vm.runInNewContext(data, context);
  vm.runInNewContext(preview, context);
  assert.ok(context.BrightdeskFontsCatalogue);
  assert.ok(context.BrightdeskTypePreview);
  const collection = context.BrightdeskTypePreview.createFontCatalogueCollection({
    catalogue: context.BrightdeskFontsCatalogue.catalogue,
    details: context.BrightdeskFontsCatalogue.details,
    installedPackageIds: FONT_IDS
  });
  assert.equal(collection.source, 'combined');
  assert.equal(collection.families.length, 8);
  assert.deepEqual(Array.from(collection.families, item => item.familyName), [...FONT_FAMILIES].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
  for (const family of collection.families) {
    assert.equal(family.availability, undefined, family.familyName + ' must be locally ready');
    assert.ok(family.faces.length > 0, family.familyName + ' must have inspected face metadata');
  }
  assert.equal(collection.families.some(family => /^Aptos(?: |$)/.test(family.familyName)), false, 'Aptos stays OS-installed only and is not in the bundled catalogue');
});

test('Pages loads the local picker styles and classic browser bundles before app.js', () => {
  const html = read('src/index.html');
  const style = html.indexOf('vendor/brightdesk-design-system/font-picker.css');
  const pickerScript = html.indexOf('vendor/brightdesk-design-system/font-picker.browser.js');
  const previewScript = html.indexOf('vendor/brightdesk-type-preview/type-preview.browser.js');
  const catalogueScript = html.indexOf('vendor/brightdesk-fonts/catalogue-data.js');
  const bridgeScript = html.indexOf('pages-font-picker.js');
  const appScript = html.lastIndexOf('app.js');
  assert.ok(style >= 0);
  assert.ok(catalogueScript >= 0 && previewScript > catalogueScript);
  assert.ok(pickerScript > previewScript && bridgeScript > pickerScript && appScript > bridgeScript);
});

test('Pages only exposes the eight locally bundled catalogue families in the shared picker', () => {
  const bridge = read('src/pages-font-picker.js');
  assert.match(bridge, /installedPackageIds/);
  for (const id of FONT_IDS) assert.ok(bridge.includes("'" + id + "'"), id + ' must be included as a locally bundled package');
  assert.doesNotMatch(bridge, /onDownload\s*:/, 'font downloads must remain disabled pending the signed resource workflow');
  assert.match(bridge, /createFontCatalogueCollection/);
  assert.match(bridge, /createFontPicker/);
});

test('Pages preserves the original font dropdown and adds a separate shared typography control', () => {
  const app = read('src/app.js');
  assert.match(app, /addChoice\('pages-font-family'/);
  assert.match(app, /function applyPagesTypography\(value\)/);
  assert.match(app, /function addPagesFontControls\(container\)/);
  assert.match(app, /pages-shared-font-picker/);
  assert.match(app, /Apply to selected text/);
  assert.match(app, /rememberPagesEditorSelection\(true\)/);
  assert.match(app, /restorePagesEditorSelection\(\)/);
  assert.match(app, /finishPagesFormattingChange\(\)/);
});

test('Pages HTML sanitisation permits bounded typography styles but blocks unsafe CSS', () => {
  const families = { Inter: 'Inter', 'IBM Plex Sans': '"IBM Plex Sans"' };
  const sizes = new Set(['8pt','9pt','10pt','11pt','12pt','14pt','16pt','18pt','20pt','24pt','28pt','36pt','48pt','72pt']);
  const valid = 'font-family: "IBM Plex Sans"; font-size: 13pt; font-weight: 650; font-style: italic; font-variation-settings: "opsz" 18, "wdth" 92';
  assert.equal(isSafePagesInlineStyle(valid, families, sizes), true);
  assert.equal(isSafePagesInlineStyle('font-family: Inter; font-size: 12pt', families, sizes), true);
  assert.equal(isSafePagesInlineStyle('font-family: url(https://example.invalid/font);', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-family: Inter; background: url(https://example.invalid/x)', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-weight: 1001', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-weight: 650px', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-size: 97pt', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-variation-settings: "wght" 600', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-variation-settings: "opsz" 18, "opsz" 20', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-variation-settings: "opsz" 1001', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-variation-settings: "opsz" 18; background: red', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-family: Inter; font-family: "IBM Plex Sans"', families, sizes), false);
  assert.equal(isSafePagesInlineStyle('font-family: Inter; filter: blur(2px)', families, sizes), false);
});

test('Pages applies shared picker values only to a selected range and retains the existing simple font controls', () => {
  const app = read('src/app.js');
  assert.match(app, /function applyPagesTypography\(value\)/);
  assert.match(app, /pagesFontStyleSafety\.isSafePagesInlineStyle/);
  assert.match(app, /pages-shared-font-picker/);
  assert.match(app, /Apply to selected text/);
  assert.match(app, /addChoice\('pages-font-family'/);
  assert.match(app, /addChoice\('pages-font-size'/);
  assert.match(app, /restorePagesEditorSelection\(\)/);
  assert.match(app, /span\.style\.setProperty\(property, setting\)/);
  assert.match(app, /finishPagesFormattingChange\(\)/);
});

test('Pages continues to treat Aptos family names as OS-installed references rather than bundled faces', () => {
  const app = read('src/app.js');
  const css = read('src/fonts.css');
  assert.match(app, /'Aptos': 'Aptos'/);
  assert.match(app, /'Aptos Display'/);
  assert.match(app, /'Aptos Mono'/);
  assert.match(app, /'Aptos Narrow'/);
  assert.match(app, /'Aptos Serif'/);
  assert.doesNotMatch(css, /font-family:\s*["']Aptos(?: Display| Mono| Narrow| Serif)?["']/);
});
