'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages has a dedicated File backstage with real local document actions', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.ok(html.includes('id="pages-file-button"'));
  assert.ok(html.includes('id="pages-file-backstage"'));
  assert.ok(html.includes('id="pages-file-back"'));
  for (const action of ['new', 'open', 'save', 'save-project', 'export', 'pdf', 'print']) {
    assert.ok(html.includes(`data-pages-file-action="${action}"`));
    assert.ok(app.includes(`case '${action}'`));
  }
  assert.ok(app.includes('function openPagesBackstage()'));
  assert.ok(app.includes('function closePagesBackstage()'));
  assert.ok(app.includes('async function executePagesFileAction(action)'));
});

test('Pages New protects a non-empty document by requiring a successful project save first', () => {
  const app = read('app.js');
  const actionStart = app.indexOf('async function executePagesFileAction(action)');
  const actionEnd = app.indexOf('\nfunction setApp(', actionStart);
  const action = app.slice(actionStart, actionEnd);
  assert.ok(action.includes("case 'new':"));
  assert.ok(action.includes('pageHasRecoverableState(activeDoc())'));
  assert.ok(action.includes('await saveProject()'));
  assert.ok(action.includes('if (!saved) return'));
  assert.ok(action.includes('state.docs.pages = clone(defaults.pages)'));
});

test('Pages backstage routes Open, Save, Save Project, Export, PDF and Print to existing local actions', () => {
  const app = read('app.js');
  const actionStart = app.indexOf('async function executePagesFileAction(action)');
  const actionEnd = app.indexOf('\nfunction renderPagesFileDetails()', actionStart);
  const action = app.slice(actionStart, actionEnd);
  assert.ok(action.includes('await openFile()'));
  assert.ok(action.includes("executePagesQuickCommand('save')"));
  assert.ok(action.includes('await saveProject()'));
  assert.ok(action.includes('await exportCurrent()'));
  assert.ok(action.includes('await exportPdf()'));
  assert.ok(action.includes('window.print()'));
});

test('Pages File backstage closes with Escape and prints only the document workspace', () => {
  const html = read('index.html');
  const app = read('app.js');
  const styles = read('styles.css');
  assert.ok(html.includes('aria-label="File actions"'));
  assert.ok(html.includes('id="pages-file-word-count"'));
  assert.ok(html.includes('id="pages-file-page-count"'));
  assert.ok(app.includes("event.key === 'Escape'"));
  assert.ok(app.includes('closePagesBackstage()'));
  assert.ok(styles.includes('@media print'));
  assert.ok(styles.includes('.pages-file-open > :not(#pages-file-backstage)'));
});


test('Pages File supports familiar Alt+F, Ctrl/Command+N and Ctrl/Command+P shortcuts', () => {
  const app = read('app.js');
  assert.ok(app.includes("event.altKey && event.key.toLowerCase() === 'f'"));
  assert.ok(app.includes("event.key.toLowerCase() === 'n'"));
  assert.ok(app.includes("event.key.toLowerCase() === 'p'"));
  assert.ok(app.includes('openPagesBackstage()'));
  assert.ok(app.includes("executePagesFileAction('new')"));
  assert.ok(app.includes("executePagesFileAction('print')"));
});
