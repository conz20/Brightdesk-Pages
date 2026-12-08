#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const appId = process.argv[2];
const platform = process.argv[3];
const apps = new Set(['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']);
const targets = {
  win: ['--win', 'nsis', '--x64'],
  mac: ['--mac', 'dmg', 'pkg', 'zip', '--universal'],
  linux: ['--linux', 'AppImage', 'deb', '--x64']
};

if (!apps.has(appId) || !targets[platform]) {
  console.error('Usage: node scripts/build-app.js <pages|sheets|slides|notes|database|forms|lists|planner|todo|loop> <win|mac|linux>');
  process.exit(2);
}

if (appId === 'pages' && platform === 'mac' && process.platform !== 'darwin') {
  throw new Error('The Brightdesk Pages universal macOS printer helper must be built on a macOS host.');
}

const helperDirectory = path.join(root, 'release', 'native', 'macos');
let exitCode = 1;
try {
  if (appId === 'pages' && platform === 'mac') {
    const helper = spawnSync(process.execPath, ['scripts/build-macos-printer-capabilities.js'], {
      cwd: root,
      stdio: 'inherit',
      shell: false
    });
    if (helper.error) throw helper.error;
    if (helper.status !== 0) throw new Error('The macOS printer-capability helper could not be built.');
  }

  const npmExec = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(npmExec, [
    'electron-builder',
    ...targets[platform],
    '--publish', 'never',
    '--config', path.join(root, 'electron-builder.app.config.js')
  ], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      BRIGHTDESK_APP_ID: appId,
      BRIGHTDESK_BUILD_PLATFORM: platform
    }
  });
  if (result.error) throw result.error;
  exitCode = result.status ?? 1;
} finally {
  if (appId === 'pages' && platform === 'mac') {
    fs.rmSync(helperDirectory, { recursive: true, force: true });
  }
}

process.exitCode = exitCode;
