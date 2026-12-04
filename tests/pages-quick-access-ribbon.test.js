'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages exposes a persistent Quick Access Toolbar with local save, undo and redo commands', () => {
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
});

test('Pages ribbon can collapse and expand with a remembered local preference', () => {
  const html = read('index.html');
  const app = read('app.js');
  const styles = read('styles.css');
  assert.match(html, /id="pages-ribbon-toggle"[^>]*aria-controls="toolbar"/);
  assert.ok(app.includes('function togglePagesRibbon()'));
  assert.ok(app.includes('function applyPagesRibbonCollapsed()'));
  assert.ok(app.includes("localStorage.setItem('brightdesk-pages-ribbon-collapsed'"));
  assert.ok(app.includes("event.key === 'F1'"));
  assert.ok(app.includes("button.addEventListener('dblclick', togglePagesRibbon)"));
  assert.ok(styles.includes('.pages-ribbon-collapsed #toolbar'));
});

test('Pages ribbon tabs support roving focus and arrow/Home/End keyboard navigation', () => {
  const app = read('app.js');
  assert.ok(app.includes('function selectPagesRibbonTab(tabKey, focus = false)'));
  assert.ok(app.includes("button.setAttribute('role', 'tab')"));
  assert.ok(app.includes("button.tabIndex = state.ribbonTab === tabKey ? 0 : -1"));
  assert.ok(app.includes("event.key === 'ArrowRight'"));
  assert.ok(app.includes("event.key === 'ArrowLeft'"));
  assert.ok(app.includes("event.key === 'Home'"));
  assert.ok(app.includes("event.key === 'End'"));
  assert.ok(app.includes("button.setAttribute('aria-controls', 'toolbar')"));
});
