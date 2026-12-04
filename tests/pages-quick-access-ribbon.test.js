'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const ribbonControls = require('../src/pages-ribbon-controls');

test('Pages exposes a Quick Access Toolbar with local save, undo and redo commands', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.match(html, /id="pages-quick-access"[^>]*role="toolbar"/);
  for (const command of ['save', 'undo', 'redo']) {
    assert.ok(html.includes(`data-pages-command="${command}"`));
    assert.ok(app.includes(`executePagesQuickCommand('${command}')`));
  }
  assert.ok(app.includes('function executePagesQuickCommand(command)'));
  assert.ok(app.includes("activeDoc().html = serializePagesDocument()"));
  assert.ok(app.includes("document.execCommand(command)"));
  assert.ok(app.includes("event.key.toLowerCase() === 's'"));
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
  assert.ok(app.includes("event.key === 'F1'"));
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
