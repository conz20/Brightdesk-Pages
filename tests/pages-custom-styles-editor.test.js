'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');

test('loads the custom style model before the Pages application', () => {
  assert.ok(html.indexOf('src="pages-custom-styles.js"') >= 0);
  assert.ok(html.indexOf('src="pages-custom-styles.js"') < html.indexOf('src="app.js"'));
});

test('provides accessible create, edit and delete controls in the Styles pane', () => {
  for (const id of [
    'pages-custom-styles-list', 'pages-custom-style-form', 'pages-custom-style-name',
    'pages-custom-style-base', 'pages-custom-style-font', 'pages-custom-style-size',
    'pages-custom-style-color', 'pages-custom-style-align', 'pages-custom-style-margin-top',
    'pages-custom-style-margin-bottom', 'pages-custom-style-line-spacing', 'pages-custom-style-status'
  ]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(app, /function editPagesCustomStyle/);
  assert.match(app, /function deletePagesCustomStyle/);
  assert.match(app, /function applyPagesCustomParagraphStyle/);
});

test('stores custom definitions in local documents and recovery snapshots', () => {
  assert.match(app, /customStyles: pagesCustomStyles\.normaliseCustomStyles\(doc\.customStyles\)/);
  assert.match(app, /state\.docs\.pages\.customStyles = pagesCustomStyles\.normaliseCustomStyles/);
  assert.match(app, /writeJsonValue\(localStorage, 'brightdesk-docs-v3', state\.docs\)/);
  assert.match(app, /customStyles:pagesCustomStyles\.normaliseCustomStyles\(record\.customStyles\)/);
});

test('sanitises custom style metadata and bounded block formatting before saving HTML', () => {
  assert.match(app, /data-pages-custom-style/);
  assert.match(app, /function isSafePagesBlockStyle/);
  assert.match(app, /SAFE_PAGES_BLOCK_ALIGNMENTS\.has\(rawValue\)/);
  assert.match(app, /SAFE_PAGES_TEXT_COLORS\.test\(lower\)/);
});

test('adds custom-style loss warnings to DOCX export and disables the safe text-only shortcut', () => {
  assert.match(app, /function collectPagesCustomStyleExportWarnings/);
  assert.match(app, /pagesCustomStyles\.getDocxExportWarnings/);
  const start = app.indexOf('async function exportPayload');
  const end = app.indexOf('\nfunction importProject', start);
  const exportCode = app.slice(start, end);
  assert.match(exportCode, /customStyleExportWarnings/);
  assert.match(exportCode, /customStyleExportWarnings\.length === 0/);
  assert.match(exportCode, /importWarnings:normalisePagesImportWarnings/);
  assert.match(exportCode, /docxProjection/);
});

test('offers background colour and a create-style-from-selection action in the Styles pane', () => {
  for (const id of [
    'pages-custom-style-background-enabled',
    'pages-custom-style-background',
    'pages-custom-style-create-from-selection'
  ]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(app, /function createPagesCustomStyleFromSelection/);
  assert.match(app, /function capturePagesCustomStyleProperties/);
  assert.match(app, /pages-custom-style-background-enabled/);
});

test('creates a custom style from the selected paragraph using only approved computed properties', () => {
  assert.match(app, /getComputedStyle\(block\)/);
  assert.match(app, /pagesCustomStyles\.createCustomStyle/);
  assert.match(app, /pagesCustomStyles\.cleanProperties/);
  assert.match(app, /pagesCustomStyles\.resolveCustomStyle/);
  assert.match(app, /setPagesCustomStyleStatus/);
});

test('reads the optional paragraph background only when its explicit toggle is enabled', () => {
  assert.match(app, /backgroundEnabled = \$\('pages-custom-style-background-enabled'\)\.checked/);
  assert.match(app, /if \(backgroundEnabled\) properties\.backgroundColor = backgroundColor/);
  assert.match(app, /style\.properties\.backgroundColor/);
});

test('does not create a custom style until the user reviews and submits the populated form', () => {
  const start = app.indexOf('function createPagesCustomStyleFromSelection');
  const end = app.indexOf('\nfunction editPagesCustomStyle', start);
  const handler = app.slice(start, end);
  assert.match(handler, /pages-custom-style-form'\)\.reset/);
  assert.match(handler, /pages-custom-style-name'\)\.focus/);
  assert.doesNotMatch(handler, /pagesCustomStyles\.createCustomStyle/);
  assert.match(app, /pages-custom-style-create-from-selection'\)\?\.addEventListener\('click', createPagesCustomStyleFromSelection\)/);
  assert.match(app, /function savePagesCustomStyle/);
});
