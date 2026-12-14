'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const FONT_DIR = 'vendor/wordcraft-core/assets/fonts';
const ARTCRAFT_FONT_DIR = 'vendor/brightdesk-fonts/assets/fonts';
const ARTCRAFT_LICENSE_DIR = 'vendor/brightdesk-fonts/licenses';

const ARTCRAFT_EXPECTED_FONTS = {
  'Archivo-Variable.ttf': { size: 658596, sha256: '0e094a7d3c7c4c25cf1310c4b30014f1dae9332220b1c2c88f4fa996f0b05053' },
  'GeistMono-Variable.ttf': { size: 171948, sha256: 'd00e590b8eb3a59acc329b2d044fd143ae935090b7da33199ebee27cc7de8196' }
};

const GOOGLE_FONT_EXPECTED = {
  "Roboto[wdth,wght].ttf": [
    488584,
    "d7598e12c5dbef095ff8272cfc55da0250bd07fbdecbac8a530b9b277872a134"
  ],
  "Roboto-Italic[wdth,wght].ttf": [
    530944,
    "9725a847af6b460ffca162ae66d20dad48b01876137947180b42d7dcd7887182"
  ],
  "OpenSans[wdth,wght].ttf": [
    532636,
    "36643644f318a812aab2d2ed3bb98f8cf0872527f835fe9398d95fe6b9adb878"
  ],
  "OpenSans-Italic[wdth,wght].ttf": [
    583992,
    "fe269381e992f32e135801740998544d6235061e37c93ec067ad2be3edd5b17b"
  ],
  "IBMPlexSans[wdth,wght].ttf": [
    537244,
    "3b031aa4216174205bd8471f88a49b91f093169e9e87bd5262242bc5967fe2e3"
  ],
  "IBMPlexSans-Italic[wdth,wght].ttf": [
    599624,
    "0b94c5e981993764db32bf9c610ecc60cbd34ad77ec2f10ba03c64ab75124d8e"
  ],
  "PlayfairDisplay[wght].ttf": [
    300724,
    "c40f2293766a503bc70cce9e512ef844a4ccb7cbcde792fe2ea31d191917d8d6"
  ],
  "PlayfairDisplay-Italic[wght].ttf": [
    278688,
    "a5e26dc5e2e77fb2803a0bf02fd4f81ee136ec8dea863ccdb0c59a263b21378b"
  ],
  "CarterOne.ttf": [
    66532,
    "9267b32e571924b5977a3bfb068726603a1eecf2af8dadbc4262e943b53959c8"
  ]
};
const GOOGLE_FONT_LICENSES = ['OFL-Roboto.txt','OFL-OpenSans.txt','OFL-IBMPlexSans.txt','OFL-PlayfairDisplay.txt','OFL-CarterOne.txt'];
const GOOGLE_FONT_LICENSE_SHA = {
  'OFL-Roboto.txt': '9c48e05a24fa2267e207ecf17560291b5621c197',
  'OFL-OpenSans.txt': 'd762c3c4629d0950bfcb101ea82dd52b4ebf3707',
  'OFL-IBMPlexSans.txt': 'c35c4c618fab33da8695177b3a6cefe0810b7b28',
  'OFL-PlayfairDisplay.txt': '13153890847ba9bde8a852596d1515261156e474',
  'OFL-CarterOne.txt': '8a562c6ca215661b0cfcb35e11548f6a3e2fb543'
};

const EXPECTED_FONTS = {
  'Inter-Bold.ttf': 420428,
  'Inter-BoldItalic.ttf': 425296,
  'Inter-Italic.ttf': 417388,
  'Inter-Medium.ttf': 417300,
  'Inter-Regular.ttf': 411640,
  'Inter-SemiBold.ttf': 419744,
  'SourceSans3-Bold.ttf': 428176,
  'SourceSans3-It.ttf': 315812,
  'SourceSans3-Regular.ttf': 431196,
  'SourceSans3-Semibold.ttf': 425904,
  'SourceSerif4-Bold.ttf': 271568,
  'SourceSerif4-BoldIt.ttf': 191832,
  'SourceSerif4-It.ttf': 187808,
  'SourceSerif4-Regular.ttf': 261868,
  'SourceSerif4-Semibold.ttf': 272088,
  'JetBrainsMono-Regular.ttf': 270224
};

const FONT_LICENSES = [
  'OFL-Inter.txt',
  'OFL-SourceSans3.txt',
  'OFL-SourceSerif4.txt',
  'OFL-JetBrainsMono.txt'
];

test('the complete 16-file WordCraft font set is present and retains its source binaries', () => {
  assert.equal(Object.keys(EXPECTED_FONTS).length, 16);
  for (const [name, expectedSize] of Object.entries(EXPECTED_FONTS)) {
    const file = path.join(root, FONT_DIR, name);
    const bytes = fs.readFileSync(file);
    assert.equal(bytes.length, expectedSize, name + ' must match the pinned source file size');
    assert.deepEqual([...bytes.subarray(0, 4)], [0, 1, 0, 0], name + ' must remain a TrueType font binary');
  }
});

test('every bundled WordCraft font family retains its complete SIL Open Font License 1.1 text', () => {
  for (const name of FONT_LICENSES) {
    const license = read(path.join(FONT_DIR, name));
    assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.match(license, /PERMISSION AND CONDITIONS|PERMISSION & CONDITIONS/);
    assert.match(license, /DISCLAIMER/);
  }
  assert.match(read(path.join(FONT_DIR, 'OFL-SourceSans3.txt')), /Reserved Font Name 'Source'/);
  assert.match(read(path.join(FONT_DIR, 'OFL-SourceSerif4.txt')), /Reserved Font Name/);
});

test('Pages loads all approved bundled font families before its application styles', () => {
  const html = read('src/index.html');
  const css = read('src/fonts.css');
  assert.match(html, /href="fonts\.css"/);
  assert.ok(html.indexOf('fonts.css') < html.indexOf('styles.css'), 'font faces must be registered before the application stylesheet');
  assert.match(html, /font-src 'self'/);
  for (const family of ['Inter', 'Source Sans 3', 'Source Serif 4', 'JetBrains Mono', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Carter One', 'Archivo', 'Geist Mono']) {
    assert.ok(css.includes('font-family: "' + family + '"'), family + ' must have a locally bundled @font-face family');
  }
  // Aptos is a local system-font compatibility choice, not a Brightdesk-bundled font.
  // It may be selected only after local OS discovery; no binaries or @font-face rules are bundled.
  const app = read('src/app.js');
  for (const [family, declaration] of [
    ['Aptos', "'Aptos': 'Aptos'"],
    ['Aptos Display', "'Aptos Display': '\"Aptos Display\"'"],
    ['Aptos Mono', "'Aptos Mono': '\"Aptos Mono\"'"],
    ['Aptos Narrow', "'Aptos Narrow': '\"Aptos Narrow\"'"],
    ['Aptos Serif', "'Aptos Serif': '\"Aptos Serif\"'"]
  ]) {
    assert.ok(app.includes(declaration), family + ' must remain in the safe formatting allowlist');
  }
  assert.doesNotMatch(css, /font-family:\s*["']Aptos(?: Display| Mono| Narrow| Serif)?["']/);
  for (const name of Object.keys(EXPECTED_FONTS)) {
    assert.ok(css.includes('../' + FONT_DIR + '/' + name), name + ' must be loaded from the bundled vendor font directory');
  }
  assert.match(css, /font-display:\s*swap/);
  assert.doesNotMatch(css, /@import|https?:\/\//i);
});

test('the Pages Home ribbon offers the WordCraft font families and retains the selection through formatting', () => {
  const app = read('src/app.js');
  for (const family of ['Inter', 'Source Sans 3', 'Source Serif 4', 'JetBrains Mono', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Carter One', 'Archivo', 'Geist Mono']) {
    assert.ok(app.includes("'" + family + "'"), family + ' must be included in the approved font selector');
  }
  assert.ok(app.includes('function addPagesFontControls(container)'));
  assert.ok(app.includes('function applyPagesInlineFormat(property, value)'));
  assert.ok(app.includes('function rememberPagesEditorSelection(clearIfInvalid = false)'));
  assert.ok(app.includes('function restorePagesEditorSelection()'));
  assert.ok(app.includes("addPagesFontControls(toolbar)"));
  assert.ok(app.includes("addChoice('pages-font-family'"));
  assert.ok(app.includes("addChoice('pages-font-size'"));
  assert.ok(app.includes("editor.addEventListener('blur', () => rememberPagesEditorSelection())"));
  assert.ok(app.includes('rememberPagesEditorSelection(true)'));
  assert.ok(app.includes('pagesFontAvailability.isSelectableFont(value, SAFE_PAGES_FONT_FAMILIES, pagesInstalledAptosFamilies)'));
  assert.ok(app.includes('pagesFontAvailability.getSelectableFontEntries(SAFE_PAGES_FONT_FAMILIES, pagesSystemFontCollection)'));
  assert.ok(app.includes('void refreshPagesSystemFontAvailability()'));
  assert.ok(app.includes('updatePagesAptosFallbackStyles()'));
  const availability = require('../src/pages-font-availability');
  assert.deepEqual(availability.getSelectableFontEntries({ 'Inter': 'Inter', 'Aptos': 'Aptos' }, null), [['Inter', 'Inter']]);
  assert.ok(app.includes("const styleValue = property === 'font-family' ? SAFE_PAGES_FONT_FAMILIES[value] : value"));
  assert.ok(app.includes('span.style.setProperty(property, styleValue)'));
  assert.ok(app.includes('activeDoc().html = serializePagesDocument()'));
  assert.ok(app.includes('schedulePagesPagination()'));
});

test('the Pages HTML sanitiser preserves only approved font-family and font-size inline styles', () => {
  const app = read('src/app.js');
  assert.ok(app.includes('function isSafePagesInlineStyle(value)'));
  assert.ok(app.includes('SAFE_PAGES_FONT_FAMILIES'));
  assert.ok(app.includes('SAFE_PAGES_FONT_SIZES'));
  assert.ok(app.includes("attr.name === 'style' && isSafePagesInlineStyle(attr.value)"));
  assert.ok(app.includes("property === 'font-family'"));
  assert.ok(app.includes("property === 'font-size'"));
});

test('all WordCraft font binaries and their OFL notices are included in desktop application packages', () => {
  const packageJson = JSON.parse(read('package.json'));
  const builder = read('electron-builder.app.config.js');
  const files = packageJson.build.files;
  assert.ok(files.includes(FONT_DIR + '/*.ttf'));
  assert.ok(files.includes(FONT_DIR + '/OFL-*.txt'));
  assert.ok(builder.includes(FONT_DIR + '/*.ttf'));
  assert.ok(builder.includes(FONT_DIR + '/OFL-*.txt'));
  assert.ok(files.includes(ARTCRAFT_FONT_DIR + '/*.ttf'));
  assert.ok(files.includes(ARTCRAFT_LICENSE_DIR + '/OFL-*.txt'));
  assert.ok(builder.includes(ARTCRAFT_FONT_DIR + '/*.ttf'));
  assert.ok(builder.includes(ARTCRAFT_LICENSE_DIR + '/OFL-*.txt'));
});

test('Aptos discovery source and native helper are included without adding Microsoft font binaries', () => {
  const packageJson = JSON.parse(read('package.json'));
  const builder = read('electron-builder.app.config.js');
  const appHtml = read('src/index.html');
  const nativeWorkflow = read('.github/workflows/native-system-font-discovery.yml');
  assert.ok(appHtml.indexOf('pages-font-availability.js') < appHtml.indexOf('app.js'));
  assert.ok(packageJson.build.files.includes('vendor/brightdesk-type-preview/src/**/*'));
  assert.ok(packageJson.build.extraResources.some(item =>
    item.from === 'native/system-font-discovery' && item.to === 'native/system-font-discovery'
  ));
  assert.ok(builder.includes('vendor/brightdesk-type-preview/src/**/*'));
  assert.ok(builder.includes("from: 'native/system-font-discovery'"));
  assert.ok(builder.includes("to: 'native/system-font-discovery'"));
  for (const script of ['dist', 'dist:win', 'dist:mac', 'dist:linux', 'release',
    'dist:desktop:win', 'dist:desktop:mac', 'dist:desktop:linux']) {
    assert.match(packageJson.scripts[script], /native:build/);
  }
  assert.ok(nativeWorkflow.includes('ubuntu-latest'));
  assert.ok(nativeWorkflow.includes('macos-latest'));
  assert.ok(nativeWorkflow.includes('windows-latest'));
  assert.ok(nativeWorkflow.includes('BRIGHTDESK_REQUIRE_SYSTEM_FONT_HELPER'));
  const vendorPaths = fs.readdirSync(path.join(root, 'vendor', 'brightdesk-type-preview'), { recursive: true }).map(String);
  assert.equal(vendorPaths.some(name => /\.(?:ttf|otf|ttc|woff2?|eot)$/i.test(name)), false);
});

test('third-party notices and product documentation describe the bundled offline font families', () => {
  const notices = read('THIRD_PARTY_NOTICES.md');
  const readme = read('README.md');
  for (const family of ['Inter', 'Source Sans 3', 'Source Serif 4', 'JetBrains Mono', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Carter One', 'Archivo', 'Geist Mono']) {
    assert.ok(notices.includes(family), family + ' attribution must be visible in third-party notices');
    assert.ok(readme.includes(family), family + ' must be documented as available in Pages');
  }
  assert.match(notices, /SIL Open Font License 1\.1/);
  assert.ok(read('scripts/verify-licenses.js').includes('BUNDLED_FONT_NOTICE_LINES'));
  assert.match(readme, /works offline without a remote font service/i);
});


test('the five added Google Fonts families match canonical binaries and include complete OFL notices', () => {
  for (const [name, expected] of Object.entries(GOOGLE_FONT_EXPECTED)) {
    const bytes = fs.readFileSync(path.join(root, ARTCRAFT_FONT_DIR, name));
    assert.equal(bytes.length, expected[0], name + ' must match the canonical source byte length');
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), expected[1], name + ' must match the canonical SHA-256');
    assert.deepEqual([...bytes.subarray(0, 4)], [0, 1, 0, 0], name + ' must remain an unmodified TrueType binary');
  }
  for (const name of GOOGLE_FONT_LICENSES) {
    const bytes = fs.readFileSync(path.join(root, ARTCRAFT_LICENSE_DIR, name));
    const gitBlobSha = crypto.createHash('sha1')
      .update(Buffer.from('blob ' + bytes.length + '\0'))
      .update(bytes)
      .digest('hex');
    assert.equal(gitBlobSha, GOOGLE_FONT_LICENSE_SHA[name], name + ' must match the exact Brightdesk-Fonts source blob');
    const license = bytes.toString('utf8');
    assert.ok(license.includes('SIL OPEN FONT LICENSE Version 1.1'), name + ' must contain the complete OFL 1.1 text');
    assert.match(license, /PERMISSION AND CONDITIONS|PERMISSION & CONDITIONS/);
    assert.match(license, /DISCLAIMER/);
  }
  const css = read('src/fonts.css');
  for (const [name, expected] of Object.entries(GOOGLE_FONT_EXPECTED)) {
    assert.ok(css.includes('../' + ARTCRAFT_FONT_DIR + '/' + name), name + ' must be loaded from the local font directory');
  }
  for (const family of ['Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Carter One']) {
    assert.ok(css.includes('font-family: "' + family + '"'), family + ' must have a local @font-face rule');
  }
});

test('the ArtCraft-derived Archivo and Geist Mono binaries are byte-identical to the Brightdesk-Fonts intake', () => {
  assert.equal(Object.keys(ARTCRAFT_EXPECTED_FONTS).length, 2);
  for (const [name, expected] of Object.entries(ARTCRAFT_EXPECTED_FONTS)) {
    const bytes = fs.readFileSync(path.join(root, ARTCRAFT_FONT_DIR, name));
    assert.equal(bytes.length, expected.size, name + ' must match the pinned source byte length');
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), expected.sha256, name + ' must match the pinned source SHA-256');
    assert.deepEqual([...bytes.subarray(0, 4)], [0, 1, 0, 0], name + ' must remain an unmodified TrueType binary');
  }
});

test('Archivo and Geist Mono retain their complete OFL notices and original variable-font metadata', () => {
  const archivoLicense = read(path.join(ARTCRAFT_LICENSE_DIR, 'OFL-Archivo.txt'));
  const geistLicense = read(path.join(ARTCRAFT_LICENSE_DIR, 'OFL-GeistMono.txt'));
  for (const license of [archivoLicense, geistLicense]) {
    assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.match(license, /PERMISSION & CONDITIONS/);
    assert.match(license, /DISCLAIMER/);
  }
  assert.match(archivoLicense, /Copyright 2020 The Archivo Project Authors/);
  assert.match(geistLicense, /Copyright 2024 The Geist Project Authors/);

  const css = read('src/fonts.css');
  assert.match(css, /font-family: "Archivo"/);
  assert.match(css, /font-family: "Geist Mono"/);
  assert.ok(css.includes('../' + ARTCRAFT_FONT_DIR + '/Archivo-Variable.ttf'));
  assert.ok(css.includes('../' + ARTCRAFT_FONT_DIR + '/GeistMono-Variable.ttf'));
  assert.match(css, /font-weight:\s*100 900/);
  assert.match(css, /font-stretch:\s*62% 125%/);
});

test('the Pages Home ribbon and safe HTML format allowlist include both ArtCraft-derived families', () => {
  const app = read('src/app.js');
  assert.ok(app.includes("'Archivo': 'Archivo'"));
  assert.ok(app.includes("'Geist Mono':"));
  assert.ok(app.includes('SAFE_PAGES_FONT_FAMILIES'));
  assert.ok(app.includes('function isSafePagesInlineStyle(value)'));
});
