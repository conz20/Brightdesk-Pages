'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');

test('Electron main process constructs the default-mail handoff with the trusted sender and Pages guards', () => {
  assert.match(main, /createDefaultMailHandoff/);
  assert.match(main, /isTrustedSender:\s*event\s*=>\s*senderIsMain\(event\)/);
  assert.match(main, /isPagesApp:\s*\(\)\s*=>\s*selectedProductId\s*===\s*'pages'/);
});

test('the only external open in the main process is the validated mailto handoff', () => {
  assert.equal((main.match(/shell\.openExternal/g) || []).length, 1);
  assert.match(main, /openExternal:\s*uri\s*=>\s*shell\.openExternal\(uri\)/);
  assert.match(main, /ipcMain\.handle\('email:open-default-mail',\s*\(event,\s*payload\)\s*=>\s*defaultMailHandoff\(event,\s*payload\)\)/);
});

test('the preload exposes one narrow payload handoff and no arbitrary URL-opening method', () => {
  assert.match(preload, /openDefaultMailApp:\s*payload\s*=>\s*ipcRenderer\.invoke\('email:open-default-mail',\s*payload\)/);
  assert.doesNotMatch(preload, /openExternal|openUrl|openURL|shell/);
});
