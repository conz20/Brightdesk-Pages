'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const keyboardShortcuts = require('../src/pages-keyboard-shortcuts');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages exposes a local-only command search field and accessible results list', () => {
  const html = read('index.html');
  const app = read('app.js');
  const styles = read('styles.css');
  assert.ok(html.includes('id="pages-command-search"'));
  assert.ok(html.includes('id="pages-command-results"'));
  assert.ok(html.includes('role="listbox"'));
  assert.ok(html.includes('aria-controls="pages-command-results"'));
  assert.ok(app.includes('const PAGES_LOCAL_COMMANDS'));
  assert.ok(app.includes('function filterPagesCommands(query)'));
  assert.ok(app.includes('function renderPagesCommandResults(query)'));
  assert.match(app, /function executePagesCommand\(commandId(?:,\s*options\s*=\s*\{\})?\)/);
  assert.ok(styles.includes('.pages-command-results'));
});

test('Pages command search filters a fixed local command catalogue and never calls a remote service', () => {
  const app = read('app.js');
  assert.ok(app.includes('PAGES_LOCAL_COMMANDS.filter'));
  assert.ok(app.includes('command.searchText'));
  assert.ok(app.includes('toLocaleLowerCase()'));
  assert.ok(app.includes('function normalisePagesCommandSearch(value)'));
  assert.ok(!app.includes('fetch('));
  assert.ok(!app.includes('https://'));
});

test('Pages command search runs existing local document actions and opens the relevant ribbon control when needed', () => {
  const app = read('app.js');
  assert.ok(app.includes("case 'bold':"));
  assert.ok(app.includes("case 'italic':"));
  assert.ok(app.includes("case 'underline':"));
  assert.ok(app.includes("case 'align-left':"));
  assert.ok(app.includes("case 'bullets':"));
  assert.ok(app.includes("case 'find-replace':"));
  assert.ok(app.includes("case 'save':"));
  assert.ok(app.includes('definition.targetId'));
  assert.ok(app.includes('restorePagesEditorSelection()'));
});

test('Pages command search uses the shared Word-familiar Alt+Q shortcut and keyboard-accessible results', () => {
  const app = read('app.js');
  assert.deepEqual(keyboardShortcuts.getDefaultSettings('win32').assignments['open-command-search'], ['Alt+KeyQ']);
  assert.deepEqual(keyboardShortcuts.getDefaultSettings('darwin').assignments['open-command-search'], ['Meta+Alt+KeyQ']);
  assert.ok(app.includes('pagesKeyboardShortcuts.resolveShortcutCommand('));
  assert.ok(app.includes("case 'open-command-search':"));
  assert.ok(app.includes("event.key === 'ArrowDown'"));
  assert.ok(app.includes("event.key === 'ArrowUp'"));
  assert.ok(app.includes("event.key === 'Enter'"));
  assert.ok(app.includes("event.key === 'Escape'"));
  assert.ok(app.includes('executePagesCommand('));
});

test('Pages command results use button-based keyboard accessible options and are hidden when empty', () => {
  const app = read('app.js');
  assert.ok(app.includes("button.setAttribute('role', 'option')"));
  assert.ok(app.includes('button.addEventListener(\'click\''));
  assert.ok(app.includes('results.hidden = pagesCommandMatches.length === 0'));
  assert.ok(app.includes("search.setAttribute('aria-expanded'"));
});


test('Pages command search supports multi-word matching and bounds the result list', () => {
  const app = read('app.js');
  assert.ok(app.includes('const terms = normalised.split(/\\s+/).filter(Boolean)'));
  assert.ok(app.includes('return terms.every(term => searchText.includes(term))'));
  assert.ok(app.includes('}).slice(0, 8)'));
});

test('Pages command execution restores editor focus and the saved selection before formatting', () => {
  const app = read('app.js');
  const commandMatch = app.match(/function executePagesCommand\(commandId(?:,\s*options\s*=\s*\{\})?\)\s*\{/);
  assert.ok(commandMatch, 'Pages command executor must remain present');
  const commandStart = commandMatch.index;
  const commandEnd = app.indexOf('\nfunction ', commandStart + commandMatch[0].length);
  const command = app.slice(commandStart, commandEnd);
  assert.ok(command.includes("editor.focus();\n      if (!restorePagesEditorSelection())"));
  assert.ok(command.includes("case 'heading-1':\n      editor.focus();\n      restorePagesEditorSelection();\n      applyPagesParagraphStyle('heading1')"));
  const styleStart = app.indexOf('function applyPagesParagraphStyle(styleKey)');
  const styleEnd = app.indexOf('\nfunction addPagesStylesGallery', styleStart);
  const style = app.slice(styleStart, styleEnd);
  assert.ok(style.includes('editor.focus();\n  if (!restorePagesEditorSelection()) rememberPagesEditorSelection();'));
  assert.ok(style.includes('if (!restorePagesEditorSelection()) {'));
  assert.ok(style.indexOf('restorePagesEditorSelection();') < style.indexOf("document.execCommand('formatBlock'"));
  assert.ok(app.includes("button.addEventListener('pointerdown', rememberPagesEditorSelection)"));
});
test('Pages command search input exposes combobox/listbox relationships to assistive technology', () => {
  const html = read('index.html');
  assert.ok(html.includes('role="combobox"'));
  assert.ok(html.includes('aria-autocomplete="list"'));
  assert.ok(html.includes('aria-haspopup="listbox"'));
});

test('Pages command result clicks use one execution path and cannot run a command twice', () => {
  const app = read('app.js');
  assert.ok(app.includes("button.addEventListener('click', () => executePagesCommand(command.id))"));
  assert.ok(!app.includes("$('pages-command-results').addEventListener('click'"));
  assert.ok(!app.includes('executePagesCommand(button.dataset.pagesCommandResult)'));
});
