'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'src', file), 'utf8');
const { buildEmailLink } = require('../src/pages-document-rules');
const app = read('app.js');
const main = read('main.js');
const preload = read('preload.js');

test('product UI does not offer separate desktop installer downloads', () => {
  assert.doesNotMatch(app, /Download desktop (?:installer|version)/i);
  assert.doesNotMatch(app, /downloadDesktopInstaller|downloadStandaloneApp/);
});

test('renderer bridge and main process do not expose external installer downloads', () => {
  assert.doesNotMatch(preload, /downloadDesktopInstaller|downloadStandaloneApp|downloads:(desktop-installer|standalone-app)/);
  assert.doesNotMatch(main, /downloads:(desktop-installer|standalone-app)/);
  // The one allowed exception: a new message in the person's own mail program, never a web address.
  assert.deepEqual(main.match(/openExternal.*/g), ['openExternal(link);']);
  assert.match(main, /const \{ link, shortened \} = buildEmailLink\(/);
  const { link } = buildEmailLink({ subject: 'https://example.com', body: 'file:///x' });
  assert.ok(link.startsWith('mailto:?subject='));
});

test('official update checking remains available', () => {
  assert.match(main, /checkForUpdates/);
  assert.match(preload, /updates:check/);
});
