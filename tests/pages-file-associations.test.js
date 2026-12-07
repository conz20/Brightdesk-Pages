'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

test('only standalone Pages registers the supported macOS and Linux document types', () => {
  const configPath = require.resolve('../electron-builder.app.config');
  const previousAppId = process.env.BRIGHTDESK_APP_ID;
  const products = ['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop'];
  try {
    const supportedExtensions = ['docx', 'txt', 'md', 'html', 'bdesk'];
    for (const appId of products) {
      process.env.BRIGHTDESK_APP_ID = appId;
      delete require.cache[configPath];
      const config = require(configPath);
      if (appId === 'pages') {
        assert.deepEqual(config.mac.fileAssociations.map(item => item.ext), supportedExtensions);
        assert.ok(config.mac.fileAssociations.every(item => item.role === 'Editor' && item.rank === 'Alternate'));
        assert.deepEqual(config.linux.fileAssociations.map(item => item.ext), supportedExtensions);
        assert.ok(config.linux.fileAssociations.every(item => typeof item.mimeType === 'string' && item.mimeType.includes('/')));
        assert.deepEqual(config.linux.target, ['AppImage', 'deb']);
      } else {
        assert.equal(config.mac.fileAssociations, undefined, appId + ' must not register Pages file types');
        assert.equal(config.linux.fileAssociations, undefined, appId + ' must not register Pages file types');
      }
    }
  } finally {
    if (previousAppId === undefined) delete process.env.BRIGHTDESK_APP_ID;
    else process.env.BRIGHTDESK_APP_ID = previousAppId;
    delete require.cache[configPath];
  }
});

test('Windows Pages installer uses per-user Open With and does not take file defaults', () => {
  const fs = require('node:fs');
  const root = path.join(__dirname, '..');
  const configPath = require.resolve('../electron-builder.app.config');
  const previousAppId = process.env.BRIGHTDESK_APP_ID;
  let config;
  try {
    process.env.BRIGHTDESK_APP_ID = 'pages';
    delete require.cache[configPath];
    config = require(configPath);
  } finally {
    if (previousAppId === undefined) delete process.env.BRIGHTDESK_APP_ID;
    else process.env.BRIGHTDESK_APP_ID = previousAppId;
    delete require.cache[configPath];
  }

  const installer = fs.readFileSync(path.join(root, 'build', 'pages-file-associations.nsh'), 'utf8');
  assert.equal(config.nsis.perMachine, false);
  assert.equal(config.nsis.allowElevation, false);
  assert.equal(config.nsis.include, path.join(root, 'build', 'pages-file-associations.nsh'));
  assert.ok(installer.includes('StrCpy $isForceCurrentInstall "1"'));
  assert.ok(installer.includes('!macro customUnInit'));
  assert.ok(installer.includes('!macro customUnInstall'));
  assert.ok(installer.includes('${ifNot} ${isUpdated}'));
  assert.ok(installer.includes('ms-settings:defaultapps'));
  assert.doesNotMatch(installer, /\\bHKLM\\b/);

  for (const extension of ['.docx', '.txt', '.md', '.html', '.bdesk']) {
    const registration = 'Software\\Classes\\' + extension + '\\OpenWithProgids';
    const defaultValue = 'WriteRegStr HKCU "Software\\Classes\\' + extension + '" ""';
    const userChoice = 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\' + extension + '\\UserChoice';
    assert.ok(installer.includes(registration), 'missing Open With registration for ' + extension);
    assert.ok(!installer.includes(defaultValue), 'installer must not set the default handler for ' + extension);
    assert.ok(installer.includes(userChoice), 'uninstaller must check whether ' + extension + ' still defaults to Pages');
  }

  assert.doesNotMatch(installer, /WriteRegStr HKCU .*UserChoice/);
  assert.doesNotMatch(installer, /DeleteReg.*UserChoice/);
  assert.ok(installer.includes('Run the uninstaller again after changing them.'));
});
