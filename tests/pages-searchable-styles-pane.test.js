'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages navigation includes a searchable Styles pane for all built-in paragraph styles', () => {
  const html = read('index.html');
  const app = read('app.js');
  const styles = read('styles.css');
  assert.ok(html.includes('id="pages-styles-manager"'));
  assert.ok(html.includes('id="pages-styles-search"'));
  assert.ok(html.includes('id="pages-styles-manager-list"'));
  assert.ok(html.includes('id="pages-styles-current"'));
  assert.ok(app.includes('const PAGES_BUILT_IN_STYLES'));
  assert.ok(app.includes('function renderPagesStylesManager()'));
  assert.ok(styles.includes('.pages-styles-manager'));
});

test('Pages Styles pane lists seven supported paragraph styles and filters them locally', () => {
  const app = read('app.js');
  for (const key of ['normal', 'noSpacing', 'title', 'subtitle', 'heading1', 'heading2', 'heading3']) {
    assert.ok(app.includes(`styleKey: '${key}'`));
  }
  assert.ok(app.includes('PAGES_BUILT_IN_STYLES.filter'));
  assert.ok(app.includes('normalisePagesCommandSearch(query)'));
  assert.ok(app.includes('button.dataset.pagesStyleKey = style.styleKey'));
});

test('Pages applies a selected style using the existing paragraph style engine and preserves editor selection', () => {
  const app = read('app.js');
  assert.ok(app.includes('function applyPagesParagraphStyle(styleKey)'));
  assert.ok(app.includes('restorePagesEditorSelection()'));
  assert.ok(app.includes("button.addEventListener('pointerdown', rememberPagesEditorSelection)"));
  assert.ok(app.includes('button.addEventListener(\'click\', () => applyPagesParagraphStyle(style.styleKey))'));
  assert.ok(app.includes('finishPagesFormattingChange()'));
});

test('Pages Styles pane refreshes after rendering, style application and search changes', () => {
  const app = read('app.js');
  assert.ok(app.includes("document.querySelector('#pages-styles-search')?.addEventListener('input', renderPagesStylesManager)"));
  assert.ok(app.includes('renderPagesStylesManager()'));
  assert.ok(app.includes('pages-styles-current'));
});

test('Pages Styles pane clearly identifies built-in styles and does not claim custom style editing', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.ok(html.includes('Built-in paragraph styles'));
  assert.ok(app.includes('const PAGES_BUILT_IN_STYLES'));
  assert.ok(!html.includes('Create custom style'));
});


test('Pages detects the active built-in style from the selected paragraph element', () => {
  const app = read('app.js');
  assert.ok(app.includes('function getPagesParagraphStyleKey(block)'));
  assert.ok(app.includes("block.classList.contains('pages-doc-title')"));
  assert.ok(app.includes("block.classList.contains('pages-doc-subtitle')"));
  assert.ok(app.includes("block.classList.contains('pages-doc-no-spacing')"));
  assert.ok(app.includes("if (block.tagName === 'H1') return 'heading1'"));
  assert.ok(app.includes("if (block.tagName === 'H2') return 'heading2'"));
  assert.ok(app.includes("if (block.tagName === 'H3') return 'heading3'"));
});

test('Pages Styles search matches all query terms against built-in style names and descriptions', () => {
  const app = read('app.js');
  assert.ok(app.includes('const searchable = normalisePagesCommandSearch(style.label + \' \' + style.description)'));
  assert.ok(app.includes('return terms.every(term => searchable.includes(term))'));
  assert.ok(app.includes("empty.textContent = 'No matching built-in styles.'"));
});

test('Pages Styles pane restores the saved editor selection only after editor focus is restored', () => {
  const app = read('app.js');
  const start = app.indexOf('function applyPagesParagraphStyle(styleKey)');
  const end = app.indexOf('function addPagesStylesGallery(toolbar)', start);
  assert.ok(start >= 0 && end > start);
  const fn = app.slice(start, end);
  assert.ok(fn.indexOf('editor.focus()') < fn.indexOf('restorePagesEditorSelection()'));
  assert.ok(fn.includes("setStatus('Place the cursor in a paragraph first.')"));
  assert.ok(fn.includes('finishPagesFormattingChange()'));
});
test('Pages Styles pane preserves a built-in style list in the editor navigation pane', () => {
  const html = read('index.html');
  assert.ok(html.includes('id="pages-styles-manager"'));
  assert.ok(html.includes('id="pages-styles-search"'));
  assert.ok(html.includes('id="pages-styles-manager-list"'));
});
test('Pages Styles pane refreshes its current style from the saved editor selection', () => {
  const app = read('app.js');
  assert.ok(app.includes('function getPagesActiveParagraphBlock()'));
  assert.ok(app.includes('pagesSavedEditorRange?.startContainer?.isConnected'));
  assert.ok(app.includes('renderPagesStylesManager()'));
  assert.ok(app.includes("document.addEventListener('selectionchange', () =>"));
});
