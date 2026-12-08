'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const ribbonControls = require('../src/pages-ribbon-controls');
const keyboardShortcuts = require('../src/pages-keyboard-shortcuts');

test('Pages exposes a Quick Access Toolbar with local save, undo and redo commands', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.match(html, /id="pages-quick-access"[^>]*role="toolbar"/);
  for (const command of ['save', 'undo', 'redo']) {
    assert.ok(html.includes(`data-pages-command="${command}"`));
    assert.ok(app.includes(`executePagesQuickCommand('${command}')`));
  }
  assert.ok(app.includes('function executePagesQuickCommand(command)'));
  assert.ok(app.includes('pagesRibbonControls.executeQuickCommand(command'));
  assert.ok(app.includes('execCommand: name => document.execCommand(name)'));
  assert.ok(ribbonControls.executeQuickCommand);
  assert.deepEqual(keyboardShortcuts.getDefaultSettings('win32').assignments.save, ['Ctrl+KeyS']);
  assert.deepEqual(keyboardShortcuts.getDefaultSettings('darwin').assignments.save, ['Meta+KeyS']);
  assert.ok(app.includes("case 'save':"));
  assert.ok(app.includes("executePagesQuickCommand('save')"));
  assert.ok(app.includes("button.addEventListener('mousedown'"));
});

test('Pages ribbon collapse state is remembered locally and applied only to Pages', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.match(html, /id="pages-ribbon-toggle"[^>]*aria-controls="toolbar"/);
  assert.ok(app.includes('function togglePagesRibbon()'));
  assert.ok(app.includes('function applyPagesRibbonCollapsed()'));
  assert.ok(app.includes("localStorage.setItem('brightdesk-pages-ribbon-collapsed'"));
  assert.deepEqual(keyboardShortcuts.getDefaultSettings('win32').assignments['toggle-ribbon'], ['Ctrl+F1']);
  assert.ok(app.includes("case 'toggle-ribbon':"));
  assert.ok(app.includes('pagesKeyboardShortcuts.resolveShortcutCommand('));
  assert.ok(app.includes("button.addEventListener('dblclick', togglePagesRibbon)"));
  const collapsed = ribbonControls.getPresentationState('pages', true);
  assert.deepEqual({ collapsed: collapsed.collapsed, hidden: collapsed.toolbarHidden, expanded: collapsed.expanded },
    { collapsed: true, hidden: true, expanded: false });
  const otherProduct = ribbonControls.getPresentationState('sheets', true);
  assert.deepEqual({ collapsed: otherProduct.collapsed, hidden: otherProduct.toolbarHidden, expanded: otherProduct.expanded },
    { collapsed: false, hidden: false, expanded: true });
});

test('Pages ribbon uses a labelled tab panel and roving keyboard focus', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.match(html, /id="ribbon-tabs"[^>]*role="tablist"[^>]*aria-orientation="horizontal"/);
  assert.match(html, /id="toolbar"[^>]*role="tabpanel"/);
  assert.ok(app.includes("button.setAttribute('role', 'tab')"));
  assert.ok(app.includes("button.tabIndex = state.ribbonTab === tabKey ? 0 : -1"));
  assert.ok(app.includes("toolbar.setAttribute('aria-labelledby', button.id)"));
  assert.ok(app.includes("button.setAttribute('aria-controls', 'toolbar')"));
  assert.ok(app.includes('pagesRibbonControls.getNextTabKey(availableTabs, tabKey, event.key)'));
  assert.ok(app.includes("selectPagesRibbonTab(nextTabKey, true)"));
});

test('ribbon arrow navigation wraps and Home/End move to the first and last tab', () => {
  const tabs = ['home', 'insert', 'design', 'layout'];
  assert.equal(ribbonControls.getNextTabKey(tabs, 'home', 'ArrowLeft'), 'layout');
  assert.equal(ribbonControls.getNextTabKey(tabs, 'layout', 'ArrowRight'), 'home');
  assert.equal(ribbonControls.getNextTabKey(tabs, 'insert', 'ArrowRight'), 'design');
  assert.equal(ribbonControls.getNextTabKey(tabs, 'design', 'ArrowLeft'), 'insert');
  assert.equal(ribbonControls.getNextTabKey(tabs, 'design', 'Home'), 'home');
  assert.equal(ribbonControls.getNextTabKey(tabs, 'design', 'End'), 'layout');
});

test('ribbon navigation ignores unsupported keys and invalid tab state', () => {
  const tabs = ['home', 'insert'];
  assert.equal(ribbonControls.getNextTabKey(tabs, 'home', 'Escape'), null);
  assert.equal(ribbonControls.getNextTabKey(tabs, 'missing', 'ArrowRight'), null);
  assert.equal(ribbonControls.getNextTabKey([], 'home', 'ArrowRight'), null);
  assert.equal(ribbonControls.getNextTabKey(null, 'home', 'ArrowRight'), null);
});

test('ribbon expansion state handles a single tab without inventing another destination', () => {
  assert.equal(ribbonControls.getNextTabKey(['home'], 'home', 'ArrowRight'), 'home');
  assert.equal(ribbonControls.getNextTabKey(['home'], 'home', 'ArrowLeft'), 'home');
});

test('Quick Access Save updates the current Pages document and persists locally', () => {
  const doc = { title: 'Old title', html: '<p>Old</p>' };
  const calls = [];
  const saved = ribbonControls.executeQuickCommand('save', {
    appId: 'pages',
    getDocument: () => doc,
    title: 'New title',
    serializeDocument: () => '<p>Current content</p>',
    persist: () => { calls.push('persist'); return true; }
  });
  assert.equal(saved, true);
  assert.deepEqual(doc, { title: 'New title', html: '<p>Current content</p>' });
  assert.deepEqual(calls, ['persist']);
});

test('Quick Access Undo and Redo execute, persist and refresh document views', () => {
  for (const command of ['undo', 'redo']) {
    const calls = [];
    const doc = { title: 'Document', html: '' };
    const saved = ribbonControls.executeQuickCommand(command, {
      appId: 'pages',
      getDocument: () => doc,
      serializeDocument: () => `<p>${command}</p>`,
      persist: () => { calls.push('persist'); return true; },
      focusEditor: () => calls.push('focus'),
      execCommand: value => calls.push(value),
      refreshOutline: () => calls.push('outline'),
      schedulePagination: () => calls.push('pagination')
    });
    assert.equal(saved, true);
    assert.equal(doc.html, `<p>${command}</p>`);
    assert.deepEqual(calls, ['focus', command, 'persist', 'outline', 'pagination']);
  }
});

test('Quick Access rejects unsupported commands and non-Pages workspaces without side effects', () => {
  let calls = 0;
  const adapters = {
    appId: 'pages',
    getDocument: () => { calls++; return { title: '', html: '' }; },
    serializeDocument: () => { calls++; return ''; },
    persist: () => { calls++; return true; }
  };
  assert.equal(ribbonControls.executeQuickCommand('delete', adapters), false);
  assert.equal(ribbonControls.executeQuickCommand('save', { ...adapters, appId: 'sheets' }), false);
  assert.equal(calls, 0);
});
