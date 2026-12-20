'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file, folder = 'src') => fs.readFileSync(path.join(__dirname, '..', folder, file), 'utf8');

test('laying out the pages keeps the caret and leaves settled pages alone', () => {
  const app = read('app.js');
  const layout = app.slice(app.indexOf('function paginatePagesDocument()'), app.indexOf('function schedulePagesPagination()'));
  assert.ok(!layout.includes('cloneRange'), 'a range loses its place when the words are moved');
  assert.ok(layout.includes('selection.setBaseAndExtent(...held)'));
  assert.ok(layout.indexOf('if (settled) return') < layout.indexOf('existingPages.forEach(page => page.remove())'));
});

test('a new document has a line to type in', () => {
  const app = read('app.js');
  const layout = app.slice(app.indexOf('function paginatePagesDocument()'), app.indexOf('function schedulePagesPagination()'));
  assert.ok(layout.indexOf('if (!sourceNodes.length)') > 0);
  assert.ok(layout.indexOf('sourceNodes.push(line)') < layout.indexOf('const flowItems = []'));
  assert.ok(!read('styles.css').includes('.pages-document-page:empty'), 'the hint may not stand in for the line');
});

test('Pages loads the pagination helper before the editor application', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('src="page-pagination.js"') >= 0);
  assert.ok(html.indexOf('src="page-pagination.js"') < html.indexOf('src="app.js"'));
});

test('Pages editor renders one labelled paper surface per flowing page', () => {
  const app = read('app.js');
  assert.ok(app.includes('function paginatePagesDocument()'));
  assert.ok(app.includes('pages-document-page'));
  assert.ok(app.includes('pagePagination.paginateBlocks'));
  assert.ok(app.includes("setAttribute('aria-label', `Page ${pageIndex + 1}`)"));
});

test('Pages stores document content without transient page-surface wrappers', () => {
  const app = read('app.js');
  assert.ok(app.includes('function serializePagesDocument()'));
  assert.ok(app.includes("node.classList.contains('pages-document-page')"));
  assert.ok(app.includes('serializePagesDocument()'));
  assert.ok(app.includes('activeDoc().html = serializePagesDocument()'));
});

test('Pages Insert ribbon includes an explicit page-break command', () => {
  const app = read('app.js');
  assert.ok(app.includes('function insertPagesPageBreak()'));
  assert.ok(app.includes('data-pages-page-break'));
  assert.ok(app.includes("'Page break'"));
});

test('Ctrl+Enter and Command+Enter insert page breaks only from the editor', () => {
  const app = read('app.js');
  assert.ok(app.includes("if (event.key === 'Enter' && (event.target === editor || editor.contains(event.target)))"));
  assert.ok(app.includes('insertPagesPageBreak();'));
});

test('safe document import keeps only the exact page-break marker attribute on HR elements', () => {
  const app = read('app.js');
  assert.ok(app.includes("child.tagName === 'HR'"));
  assert.ok(app.includes("attr.name === 'data-pages-page-break'"));
  assert.ok(app.includes("attr.value === 'true'"));
});

test('PDF export respects the selected supported paper size', () => {
  const app = read('app.js');
  const main = read('main.js');
  assert.ok(app.includes('const settings=pageLayout.normalizePageLayout(activeDoc().pageSettings||{})'));
  assert.ok(app.includes('pageSize:settings.size'));
  assert.ok(app.includes("landscape:settings.orientation==='landscape'"));
  assert.ok(main.includes("['A4', 'Letter', 'Legal', 'DL', 'C6', 'C5', 'Com10'].includes(payload?.pageSize)"));
  assert.ok(main.includes("pageSize: requestedPageSize"));
  assert.ok(main.includes("landscape: payload?.landscape === true"));
});

test('print CSS isolates Pages and preserves page boundaries', () => {
  const css = read('styles.css');
  assert.ok(css.includes('.pages-document-page'));
  assert.ok(css.includes('@media print'));
  assert.ok(css.includes('break-after:page'));
  assert.ok(css.includes('page-break-after:always'));
  assert.ok(css.includes('counter-reset:pages-page'));
  assert.ok(css.includes('content:"Page " counter(pages-page)'));
});

test('DOCX extraction walks through visual page wrappers without merging a page into one paragraph', () => {
  const app = read('app.js');
  assert.ok(app.includes("if (el.classList?.contains('pages-document-page')) { el.childNodes.forEach(n=>walk(n,type)); return; }"));
});
