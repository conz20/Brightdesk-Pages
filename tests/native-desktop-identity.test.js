'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

process.env.BRIGHTDESK_APP_ID = 'pages';
delete require.cache[require.resolve('../electron-builder.app.config.js')];
const buildConfig = require('../electron-builder.app.config.js');

test('Linux packages use the canonical Brightdesk desktop-entry identity', () => {
  assert.equal(buildConfig.appId, 'org.brightdesk.pages');
  assert.equal(buildConfig.extraMetadata.desktopName, 'org.brightdesk.pages.desktop');
  assert.equal(buildConfig.linux.syncDesktopName, true);
  assert.deepEqual(buildConfig.linux.target, ['AppImage', 'deb']);
});
