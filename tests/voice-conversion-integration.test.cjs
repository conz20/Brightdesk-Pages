'use strict';
const normaliseGitUrl = value => value.replace(/^git\\+ssh:\\/\\/git@github\\.com\\//, 'git+https://github.com/');


const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const packageJson = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
const voiceRevision = '4c2bb3d5d3c535bce2f1941eb9548388afac7150';
const dependency = `git+https://github.com/conz20/Brightdesk-Voice.git#${voiceRevision}`;

test('Pages pins the exact shared Brightdesk Voice runtime revision', () => {
  assert.equal(normaliseGitUrl(packageJson.dependencies['@brightdesk/voice']), dependency);
  assert.equal(normaliseGitUrl(lock.packages[''].dependencies['@brightdesk/voice']), dependency);
  assert.equal(normaliseGitUrl(lock.packages['node_modules/@brightdesk/voice'].resolved), dependency);
});

test('the Electron main process owns and disposes the voice manager', () => {
  const main = read('src/main.js');
  assert.match(main, /require\('@brightdesk\/voice\/electron\/voice-manager'\)/);
  assert.match(main, /createVoiceManagerHost\(/);
  assert.match(main, /getMainWindow:\s*\(\)\s*=>\s*mainWindow/);
  assert.match(main, /voiceManagerHost\?\.dispose\(\)/);
});

test('the isolated preload exposes only the manager open operation', () => {
  assert.match(read('src/preload.js'), /openVoiceConversion:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('brightdesk:voice-conversion:open-manager'\)/);
});

test('Pages displays a voice conversion launcher and connects it to the preload', () => {
  assert.match(read('src/index.html'), /id="manage-voice-conversion"/);
  assert.match(read('src/index.html'), /<b>Voice conversion<\/b>/);
  assert.match(read('src/app.js'), /window\.brightdesk\.openVoiceConversion\(\)/);
});

test('Pages preserves WordCraft and speech resources and packages the native voice runtime', () => {
  const config = read('electron-builder.app.config.js');
  assert.match(config, /release\/document-engine/);
  assert.match(config, /release\/speech-model/);
  assert.match(config, /prepareNativeHost\(/);
  assert.match(config, /release\/voice-native-host/);
  assert.match(config, /to:\s*'native-host'/);
});

test('Pages license audit records RVC and oneDNN notices', () => {
  const verifier = read('scripts/verify-licenses.js');
  assert.match(verifier, /requiredVoiceDependency/);
  assert.match(verifier, /BUNDLED_VOICE_NOTICE_LINES/);
  assert.match(verifier, /oneDNN 3\.14\.2/);
  assert.match(verifier, /source-voice permission/);
});
