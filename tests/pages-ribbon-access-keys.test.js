'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const controls = require('../src/pages-ribbon-controls');
const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Word-style ribbon access keys select only tabs available in the active product', () => {
  const pagesTabs = ['home', 'insert', 'design', 'layout', 'references', 'review', 'view'];
  assert.equal(controls.getAccessKeyTab(pagesTabs, 'h'), 'home');
  assert.equal(controls.getAccessKeyTab(pagesTabs, 'N'), 'insert');
  assert.equal(controls.getAccessKeyTab(pagesTabs, 'g'), 'design');
  assert.equal(controls.getAccessKeyTab(pagesTabs, 'p'), 'layout');
  assert.equal(controls.getAccessKeyTab(pagesTabs, 's'), 'references');
  assert.equal(controls.getAccessKeyTab(pagesTabs, 'r'), 'review');
  assert.equal(controls.getAccessKeyTab(pagesTabs, 'w'), 'view');
  assert.equal(controls.getAccessKeyTab(pagesTabs, 'm'), null);
  assert.equal(controls.getAccessKeyTab(pagesTabs, 'l'), null);
});

test('Ribbon access-key lookup safely ignores invalid keys and unavailable tab collections', () => {
  assert.equal(controls.getAccessKeyTab(null, 'h'), null);
  assert.equal(controls.getAccessKeyTab([], 'h'), null);
  assert.equal(controls.getAccessKeyTab(['home'], ''), null);
  assert.equal(controls.getAccessKeyTab(['home'], 'x'), null);
  assert.equal(controls.getAccessKeyTab(['home'], null), null);
});

test('Pages keyboard handler routes Word access keys to the existing ribbon tab selector', () => {
  const app = read('app.js');
  assert.ok(app.includes('pagesRibbonControls.getAccessKeyTab(ribbonTabs[state.app] || [\'home\'], event.key)'));
  assert.ok(app.includes('selectPagesRibbonTab(accessKeyTab, true)'));
  assert.ok(app.indexOf("event.altKey && event.key.toLowerCase() === 'q'") < app.indexOf('pagesRibbonControls.getAccessKeyTab'));
  assert.ok(app.indexOf("event.altKey && event.key.toLowerCase() === 'f'") < app.indexOf('pagesRibbonControls.getAccessKeyTab'));
});

test('Word-style KeyTip labels are available for supported Pages ribbon tabs', () => {
  assert.equal(controls.getAccessKeyForTab('home'), 'H');
  assert.equal(controls.getAccessKeyForTab('insert'), 'N');
  assert.equal(controls.getAccessKeyForTab('design'), 'G');
  assert.equal(controls.getAccessKeyForTab('layout'), 'P');
  assert.equal(controls.getAccessKeyForTab('references'), 'S');
  assert.equal(controls.getAccessKeyForTab('review'), 'R');
  assert.equal(controls.getAccessKeyForTab('view'), 'W');
  assert.equal(controls.getAccessKeyForTab('mailings'), 'M');
  assert.equal(controls.getAccessKeyForTab('not-a-tab'), null);
  assert.equal(controls.getAccessKeyForTab(null), null);
});

test('Pages ribbon renders hidden KeyTips and reveals them after Alt is released', () => {
  const app = read('app.js');
  assert.ok(app.includes("hint.className = 'ribbon-keytip'"));
  assert.ok(app.includes("event.key !== 'Alt'"));
  assert.ok(app.includes("tabs.classList.toggle('show-keytips', visible === true)"));
  assert.ok(app.includes("if (keyTipsVisible && event.key === 'Escape')"));
});

test('Alt shortcut use does not reopen KeyTips on Alt release', () => {
  const app = read('app.js');
  assert.ok(app.includes('let pagesAltAccessKeyUsed = false;'));
  assert.ok(app.includes('const shouldShowHints = !pagesAltAccessKeyUsed;'));
  assert.ok(app.includes('setPagesRibbonKeyTipsVisible(false);\n    event.preventDefault();\n    rememberPagesEditorSelection();'));
});
