'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  canGrantSpeechMediaPermission,
  canCheckSpeechMediaPermission
} = require('../src/speech-permissions');

const trustedRequest = {
  webContentsIsMain: true,
  permission: 'media',
  armed: true,
  isMainFrame: true,
  requestingUrl: 'file:///Applications/Brightdesk%20Pages.app/Contents/Resources/app.asar/src/index.html',
  expectedUrl: 'file:///Applications/Brightdesk%20Pages.app/Contents/Resources/app.asar/src/index.html',
  mediaTypes: ['audio']
};

test('microphone permission is denied by default until a Pages speech action arms it', () => {
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, armed: false }), false);
});

test('only audio-only requests from the trusted Pages main frame are granted', () => {
  assert.equal(canGrantSpeechMediaPermission(trustedRequest), true);
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, mediaTypes: ['audio', 'video'] }), false);
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, mediaTypes: ['video'] }), false);
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, permission: 'display-capture' }), false);
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, isMainFrame: false }), false);
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, webContentsIsMain: false }), false);
});

test('non-file and mismatched document URLs are never granted microphone access', () => {
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, requestingUrl: 'https://example.com' }), false);
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, expectedUrl: 'file:///other/index.html' }), false);
  assert.equal(canGrantSpeechMediaPermission({ ...trustedRequest, requestingUrl: undefined }), false);
});

test('permission checks require an armed, audio-only, main-frame request', () => {
  assert.equal(canCheckSpeechMediaPermission({ ...trustedRequest, mediaType: 'audio' }), true);
  assert.equal(canCheckSpeechMediaPermission({ ...trustedRequest, mediaType: 'video' }), false);
  assert.equal(canCheckSpeechMediaPermission({ ...trustedRequest, mediaType: undefined }), false);
});

test('main process gates permission requests with the Pages window and explicit arm/disarm IPC', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.match(main, /setPermissionCheckHandler/);
  assert.match(main, /setPermissionRequestHandler/);
  assert.match(main, /speech:arm-microphone/);
  assert.match(main, /speech:disarm-microphone/);
  assert.match(main, /event\.senderFrame === mainWindow\.webContents\.mainFrame/);
  assert.match(main, /selectedProductId !== 'pages'/);
  assert.match(main, /speechMicrophoneArmedUntil = 0/);
  assert.match(main, /speechMicrophoneIsArmed\(\)/);
});

test('both Electron permission handlers use the expiring microphone arm state', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  const handler = main.slice(main.indexOf("setPermissionRequestHandler"), main.indexOf("function termsFilePath"));
  assert.match(handler, /armed: speechMicrophoneIsArmed\(\)/);
  assert.doesNotMatch(handler, /armed: speechMicrophoneArmed,/);
  assert.match(main, /speechMicrophoneArmedUntil = Date\.now\(\) \+ 10_000/);
  assert.match(main, /function speechMicrophoneIsArmed\(\) \{ return Date\.now\(\) < speechMicrophoneArmedUntil; \}/);
});

test('preload exposes only explicit arm/disarm microphone methods, not arbitrary media grants', () => {
  const preload = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.js'), 'utf8');
  assert.match(preload, /window\.navigator\?\.userActivation\?\.isActive !== true/);
  assert.match(preload, /ipcRenderer\.invoke\('speech:arm-microphone'\)/);
  assert.match(preload, /disarmSpeechMicrophone: \(\) => ipcRenderer\.invoke\('speech:disarm-microphone'\)/);
  assert.doesNotMatch(preload, /grantMedia|setPermission|allowCamera|display-capture/i);
});

test('macOS declares a clear microphone privacy purpose for future Pages dictation', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.match(manifest.build.mac.extendInfo.NSMicrophoneUsageDescription, /only when you explicitly start dictation/i);
});
