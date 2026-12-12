'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages navigation contains an accessible built-in Styles pane', () => {
  const html = read('index.html');
  const styles = read('styles.css');
  assert.ok(html.includes('id="pages-styles-manager"'));
  assert.ok(html.includes('id="pages-styles-search"'));
  assert.ok(html.includes('id="pages-styles-manager-list"'));
  assert.ok(html.includes('id="pages-styles-current"'));
  assert.ok(html.includes('Built-in paragraph styles'));
  assert.ok(styles.includes('.pages-styles-manager'));
});

test('Pages Styles pane lists seven built-in paragraph styles and filters locally', () => {
  const app = read('app.js');
  for (const key of ['normal', 'noSpacing', 'title', 'subtitle', 'heading1', 'heading2', 'heading3']) {
    assert.ok(app.includes(`styleKey: '${key}'`));
  }
  assert.ok(app.includes('const PAGES_BUILT_IN_STYLES'));
  assert.ok(app.includes('PAGES_BUILT_IN_STYLES.filter'));
  assert.ok(app.includes('normalisePagesStyleSearch(query)'));
  assert.ok(app.includes('button.dataset.pagesStyleKey = style.styleKey'));
});

test('Pages Styles pane detects the current style from the caret or saved editor selection', () => {
  const app = read('app.js');
  assert.ok(app.includes('function getPagesActiveParagraphBlock()'));
  assert.ok(app.includes('pagesSavedEditorRange?.startContainer?.isConnected'));
  assert.ok(app.includes('function getPagesParagraphStyleKey(block)'));
  assert.ok(app.includes("block.classList.contains('pages-doc-title')"));
  assert.ok(app.includes("if (block.tagName === 'H1') return 'heading1'"));
  assert.ok(app.includes("if (block.tagName === 'H2') return 'heading2'"));
  assert.ok(app.includes("if (block.tagName === 'H3') return 'heading3'"));
});

test('Pages applies a built-in paragraph style through the existing editor and preserves selection', () => {
  const app = read('app.js');
  assert.ok(app.includes('function applyPagesParagraphStyle(styleKey)'));
  assert.ok(app.includes("document.execCommand('formatBlock', false, style.tag)"));
  assert.ok(app.includes('restorePagesEditorSelection()'));
  assert.ok(app.includes("button.addEventListener('pointerdown', rememberPagesEditorSelection)"));
  assert.ok(app.includes('finishPagesFormattingChange()'));
});

test('Pages Styles pane refreshes after search, editor selection, rendering and style changes', () => {
  const app = read('app.js');
  assert.ok(app.includes("document.querySelector('#pages-styles-search')?.addEventListener('input', renderPagesStylesManager)"));
  assert.ok(app.includes("document.addEventListener('selectionchange', () =>"));
  assert.ok(app.includes('if ($(\'pages-styles-manager\')?.open) renderPagesStylesManager()'));
  const renderIndex = app.indexOf("editor.innerHTML = state.app === 'pages' ? safeHtml(doc.html) : '';");
  const stylesIndex = app.indexOf('renderPagesStylesManager();', renderIndex);
  assert.ok(renderIndex >= 0 && stylesIndex > renderIndex);
});

test('Pages Styles pane clearly distinguishes built-in styles from custom style editing', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.ok(html.includes('Built-in paragraph styles'));
  assert.ok(app.includes('const PAGES_BUILT_IN_STYLES'));
  assert.ok(!html.includes('Create custom style'));
});

test('Pages Styles pane identifies a current style and marks the matching choice as pressed', () => {
  const app = read('app.js');
  assert.ok(app.includes('Current style:'));
  assert.ok(app.includes("button.setAttribute('aria-pressed', String(activeStyle === style.styleKey))"));
  assert.ok(app.includes('aria-label'));
  assert.ok(app.includes('No matching built-in styles.'));
});

test('Pages Styles pane restores the document selection only after editor focus is restored', () => {
  const app = read('app.js');
  const start = app.indexOf('function applyPagesParagraphStyle(styleKey)');
  const end = app.indexOf('function addPagesStylesGallery(toolbar)', start);
  assert.ok(start >= 0 && end > start);
  const fn = app.slice(start, end);
  assert.ok(fn.indexOf('editor.focus()') < fn.indexOf('restorePagesEditorSelection()'));
  assert.ok(fn.includes("setStatus('Place the cursor in a paragraph first.')"));
  assert.ok(fn.includes('finishPagesFormattingChange()'));
});
