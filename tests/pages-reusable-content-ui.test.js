'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages exposes an accessible local Reusable Content gallery and manager', () => {
  const html = read('index.html');
  for (const id of [
    'pages-reusable-content-panel',
    'pages-reusable-content-close',
    'pages-reusable-content-search',
    'pages-reusable-content-category',
    'pages-reusable-content-entry-category',
    'pages-reusable-content-results',
    'pages-reusable-content-preview',
    'pages-reusable-content-name',
    'pages-reusable-content-description',
    'pages-reusable-content-save',
    'pages-reusable-content-update',
    'pages-reusable-content-rename',
    'pages-reusable-content-insert',
    'pages-reusable-content-delete',
    'pages-reusable-content-export',
    'pages-reusable-content-import-button',
    'pages-reusable-content-import-file',
    'pages-reusable-content-status'
  ]) assert.ok(html.includes('id="' + id + '"'), 'missing Reusable Content control: ' + id);

  assert.match(html, /id="pages-reusable-content-panel"[^>]*aria-labelledby="pages-reusable-content-title"/);
  assert.match(html, /id="pages-reusable-content-results"[^>]*role="list"[^>]*aria-label="Saved reusable content"/);
  assert.match(html, /id="pages-reusable-content-preview"[^>]*aria-label="Reusable content preview"/);
  assert.match(html, /id="pages-reusable-content-status"[^>]*role="status"[^>]*aria-live="polite"/);
});

test('the reusable-content data model loads before the Pages application', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('pages-reusable-content.js') >= 0);
  assert.ok(html.indexOf('pages-reusable-content.js') < html.indexOf('app.js'));
});

test('Insert ribbon and command search both open Reusable Content through a stable command ID', () => {
  const app = read('app.js');
  assert.match(app, /\{ id: 'reusable-content', label: 'Reusable Content'/);
  assert.match(app, /case 'reusable-content':\s+openPagesReusableContentPanel\(\)/);
  assert.match(app, /addButton\(insert, 'Reusable Content', openPagesReusableContentPanel/);
  assert.match(app, /function openPagesReusableContentPanel\(\)/);
});

test('the gallery stores a versioned local collection and never sends content to a remote service', () => {
  const app = read('app.js');
  assert.match(app, /PAGES_REUSABLE_CONTENT_STORAGE_KEY\s*=\s*'brightdesk-pages-reusable-content-v1'/);
  assert.match(app, /pagesReusableContent\.normaliseEntries/);
  assert.match(app, /pagesReusableContent\.exportEntries/);
  assert.match(app, /pagesReusableContent\.importEntries/);
  assert.match(app, /localStorage\.setItem\(PAGES_REUSABLE_CONTENT_STORAGE_KEY/);
  assert.doesNotMatch(app, /fetch\([^)]*reusable-content/i);
  assert.doesNotMatch(app, /XMLHttpRequest/);
});

test('saving and replacing reusable content requires a live non-empty selection inside the editor', () => {
  const app = read('app.js');
  assert.match(app, /function getPagesReusableSelectionBlocks\(\)/);
  assert.match(app, /selection\.rangeCount/);
  assert.match(app, /editor\.contains\(range\.commonAncestorContainer\)/);
  assert.match(app, /range\.cloneContents\(\)/);
  assert.match(app, /function savePagesSelectionAsReusableContent\(replaceSelected = false\)/);
  assert.match(app, /pagesReusableContent\.createEntry/);
  assert.match(app, /pagesReusableContent\.updateEntry/);
  assert.match(app, /function rememberPagesEditorSelection\(\)/);
  assert.match(app, /function restorePagesEditorSelection\(\)/);
});

test('inserting an entry uses validated blocks and safe text, links and local image nodes', () => {
  const app = read('app.js');
  assert.match(app, /function insertPagesReusableContent\(\)/);
  assert.match(app, /pagesReusableContent\.normaliseEntries/);
  assert.match(app, /function buildPagesReusableContentHtml\(entry\)/);
  assert.match(app, /escapePagesReusableHtml/);
  assert.match(app, /document\.execCommand\('insertHTML', false, html\)/);
  assert.match(app, /finishPagesFormattingChange\(\)/);
});

test('the Reusable Content UI supports search, category filtering, preview and accessible management actions', () => {
  const app = read('app.js');
  assert.match(app, /function renderPagesReusableContentGallery\(/);
  assert.match(app, /pagesReusableContent\.searchEntries/);
  assert.match(app, /function renderPagesReusableContentPreview\(/);
  assert.match(app, /function renamePagesReusableContent\(\)/);
  assert.match(app, /function deletePagesReusableContent\(\)/);
  assert.match(app, /function exportPagesReusableContent\(\)/);
  assert.match(app, /async function importPagesReusableContent\(file\)/);
  assert.match(app, /setPagesReusableContentStatus\(/);
});

test('gallery controls preserve the editor selection and return focus to the editor after insertion', () => {
  const app = read('app.js');
  assert.match(app, /pages-reusable-content-save[\s\S]*?rememberPagesEditorSelection/);
  assert.match(app, /pages-reusable-content-insert[\s\S]*?rememberPagesEditorSelection/);
  assert.match(app, /editor\.focus\(\)[\s\S]*?restorePagesEditorSelection\(\)/);
  assert.match(app, /pagesSavedEditorRange\s*=/);
});

test('Reusable Content styles support hidden state, narrow screens and the existing dark theme', () => {
  const css = read('styles.css');
  assert.match(css, /\.pages-reusable-content-panel\[hidden\]\s*\{[^}]*display:\s*none/);
  assert.match(css, /@media[^{]+\{[\s\S]*?pages-reusable-content/);
  assert.match(css, /html\.pages-dark-mode[^{}]*pages-reusable-content/);
});


test('document sanitising retains only bounded local raster images with alternative text', () => {
  const app = read('app.js');
  assert.match(app, /const allowed = new Set\(\[[^\]]*'IMG'/);
  assert.match(app, /function isSafePagesReusableImageSource\(value\)/);
  assert.match(app, /isSafePagesReusableImageSource\(attr\.value\)/);
  assert.match(app, /pagesReusableContent\.MAX_IMAGE_BYTES/);
});
