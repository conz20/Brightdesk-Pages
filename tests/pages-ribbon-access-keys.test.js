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
