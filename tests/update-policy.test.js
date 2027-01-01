'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getUpdaterPreferences } = require('../src/update-policy');

test('Electron updater always waits for explicit download and installation actions', () => {
  assert.deepEqual(getUpdaterPreferences(), {
    autoDownload: false,
    autoInstallOnAppQuit: false, requestHeaders: { 'x-user-staging-id': 'none' }
  });
});

test('main process applies the safe updater preferences and cannot enable background updates', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  assert.ok(main.includes('Object.assign(autoUpdater, getUpdaterPreferences())'));
  assert.doesNotMatch(main, /autoUpdater\.autoDownload\s*=\s*true/);
  assert.doesNotMatch(main, /autoUpdater\.autoInstallOnAppQuit\s*=\s*true/);
});

test('the canonical product slug catalogue is imported exactly once before identity validation', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const imports = main.match(/^const \{[^}]*PRODUCT_SLUGS[^}]*\} = require\(['"]\.\/desktop-downloads['"]\);$/gm) || [];
  assert.equal(imports.length, 1);
  assert.ok(main.indexOf(imports[0]) < main.indexOf('const supportedProducts = new Set(Object.keys(PRODUCT_SLUGS));'));
});

test('the UI requires a separate customer action to download and then install an update', () => {
  const ui = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');
  assert.match(ui, /updateState\.status === 'available'[\s\S]*Download update/);
  assert.match(ui, /updateState\.status === 'downloaded'[\s\S]*Install update/);
});

test('automatic update checks remain scheduled independently of download and installation consent', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  assert.match(main, /setTimeout\(\(\) => checkForUpdates/);
  assert.match(main, /setInterval\(\(\) => checkForUpdates/);
});
