'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { verifyDesktopInstallers } = require('../scripts/verify-desktop-installers');

// These are the names electron-builder 26 gives the files, as seen in a real Linux build.
test('the Linux check accepts the installer names that the build really produces', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-linux-names-'));
  try {
    const files = ['brightdesk-pages-0.1.0-x86_64.AppImage', 'brightdesk-pages-0.1.0-amd64.deb'];
    fs.mkdirSync(path.join(directory, 'pages'));
    for (const file of files) fs.writeFileSync(path.join(directory, 'pages', file), 'installer');
    const result = verifyDesktopInstallers({ directory, platform: 'linux', version: '0.1.0', productId: 'pages' });
    assert.deepEqual(result.products[0].files.map(item => path.basename(item.file)), files);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
