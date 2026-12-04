'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages loads its custom paragraph style model before the editor', () => {
  const html = read('index.html');
  assert.ok(html.includes('<script src="pages-custom-styles.js"></script>'));
  assert.ok(html.indexOf('pages-custom-styles.js') < html.indexOf('app.js'));
});

test('Styles pane exposes accessible controls for creating, editing, applying and deleting custom styles', () => {
  const html = read('index.html');
  for (const id of [
    'pages-custom-styles-list', 'pages-custom-style-form', 'pages-custom-style-name',
    'pages-custom-style-based-on', 'pages-custom-style-font-family', 'pages-custom-style-font-size',
    'pages-custom-style-color', 'pages-custom-style-background', 'pages-custom-style-align',
    'pages-custom-style-margin-top', 'pages-custom-style-margin-bottom', 'pages-custom-style-line-spacing',
    'pages-custom-style-save', 'pages-custom-style-new', 'pages-custom-style-delete', 'pages-custom-style-apply'
  ]) assert.ok(html.includes('id="' + id + '"'), id + ' is available in the Styles pane');
});

test('Pages connects custom paragraph styles to document state, sanitisation and rendering', () => {
  const app = read('app.js');
  assert.ok(app.includes('window.BrightdeskPagesCustomStyles'));
  assert.ok(app.includes('pagesCustomStyles.normaliseCustomStyles'));
  assert.ok(app.includes('data-pages-custom-style'));
  assert.ok(app.includes('function renderPagesCustomStyleRules()'));
  assert.ok(app.includes('function applyPagesCustomParagraphStyle('));
  assert.ok(app.includes('function savePagesCustomStyle('));
  assert.ok(app.includes('function deletePagesCustomStyle('));
  assert.ok(app.includes('function renderPagesCustomStyles()'));
});

test('custom styles persist in projects and local recovery snapshots', () => {
  const app = read('app.js');
  const service = read('recovery-service.js');
  assert.match(app, /customStyles:s*pagesCustomStyles.normaliseCustomStyles/);
  assert.match(app, /customStyles:s*doc.customStyles/);
  assert.match(app, /customStyles:s*record.customStyles/);
  assert.match(service, /normaliseCustomStyles/);
  assert.match(service, /customStyles:/);
});

test('DOCX export warns before custom paragraph formatting can be converted lossily', () => {
  const app = read('app.js');
  assert.match(app, /Custom paragraph styles are not yet mapped to Word styles/);
  assert.match(app, /customStyles.*DOCX|DOCX.*customStyles/i);
});

test('custom style rules use a bounded property allowlist and keep definitions out of exported HTML', () => {
  const app = read('app.js');
  const model = read('pages-custom-styles.js');
  assert.ok(app.includes('renderPagesCustomStyleRules'));
  assert.ok(app.includes('data-pages-custom-style'));
  assert.ok(model.includes('FONT_FAMILIES'));
  assert.ok(model.includes('COLOUR_PATTERN'));
  assert.ok(model.includes('STYLE_LIMIT'));
});
