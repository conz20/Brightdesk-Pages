'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const asar = require('@electron/asar');
const { gitBlobSha, normalizeArchivePath, toPlatformArchivePath, verifyPackagedApp } = require('../scripts/verify-packaged-app');

async function createFixture(options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-packaged-email-'));
  const source = path.join(root, 'payload');
  const appDirectory = path.join(root, 'win-unpacked');
  const archive = path.join(appDirectory, 'resources', 'app.asar');
  const write = (relative, content) => {
    const filename = path.join(source, relative);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, content);
  };

  fs.mkdirSync(source, { recursive: true });
  write('package.json', JSON.stringify({
    name: 'brightdesk-pages',
    version: '0.1.0',
    brightdeskAppId: 'pages'
  }));
  write('src/main.js', "const { createDefaultMailHandoff } = require('./pages-email-main');\nipcMain.handle('email:open-default-mail');");
  write('src/preload.js', "openDefaultMailApp: payload => ipcRenderer.invoke('email:open-default-mail', payload)");
  write('src/index.html', '<button id="pages-email-open"></button><dialog id="pages-email-dialog"></dialog><strong>The current document is not attached.</strong>');
  write('src/pages-email-mailto.js', 'module.exports = { buildDefaultMailto };');
  write('src/pages-email-main.js', 'module.exports = { createDefaultMailHandoff };');
  write('src/pages-email.mjs', "window.brightdesk?.launchAppId === 'pages';");
  write('src/pages-email.css', '.pages-email-dialog { display: grid; }');

  const component = Buffer.from('export function createEmailComposer() { return {}; }');
  const stylesheet = Buffer.from('.bd-email-composer { display: grid; }');
  write('src/vendor/brightdesk-design-system/email.js', component);
  write('src/vendor/brightdesk-design-system/email.css', stylesheet);
  const manifest = {
    upstreamRepository: 'conz20/Brightdesk-Design-System',
    files: {
      'email.js': {
        testedSnapshotCommit: '0d238c4645876450d30c942fbbbaa894455242dd',
        gitBlobSha: options.badComponentHash ? '0000000000000000000000000000000000000000' : gitBlobSha(component)
      },
      'email.css': { gitBlobSha: gitBlobSha(stylesheet) }
    }
  };
  write('src/vendor/brightdesk-design-system/UPSTREAM.json', JSON.stringify(manifest));
  if (options.missingModule) fs.rmSync(path.join(source, 'src/pages-email.mjs'));

  fs.mkdirSync(path.dirname(archive), { recursive: true });
  await asar.createPackage(source, archive);
  return { root, appDirectory, archive };
}

test('Git blob hashes are stable across LF and Windows CRLF text files', () => {
  const source = Buffer.from('first line\nsecond line\n', 'utf8');
  const windowsCheckout = Buffer.from('first line\r\nsecond line\r\n', 'utf8');
  assert.equal(gitBlobSha(source), gitBlobSha(windowsCheckout));
});

test('ASAR archive paths normalize consistently and extraction uses the host platform separator', () => {
  assert.equal(normalizeArchivePath('\\src\\main.js'), '/src/main.js');
  assert.equal(normalizeArchivePath('/src/main.js'), '/src/main.js');
  assert.equal(normalizeArchivePath('src/main.js'), '/src/main.js');
  assert.equal(toPlatformArchivePath('src/main.js'), path.join('src', 'main.js'));
});

test('packaged app verifier checks Pages Email IPC, UI and exact vendored composer hashes inside ASAR', async () => {
  const fixture = await createFixture();
  try {
    const result = verifyPackagedApp({
      appDirectory: fixture.appDirectory,
      productId: 'pages'
    });
    assert.equal(result.productId, 'pages');
    assert.equal(result.verifiedFileCount, 11);
    assert.match(result.archivePath, /app\.asar$/);
    assert.match(result.emailComponentBlobSha, /^[a-f0-9]{40}$/);
    assert.match(result.emailStylesheetBlobSha, /^[a-f0-9]{40}$/);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('packaged app verifier rejects an ASAR missing the Email renderer module', async () => {
  const fixture = await createFixture({ missingModule: true });
  try {
    assert.throws(
      () => verifyPackagedApp({ appDirectory: fixture.appDirectory, productId: 'pages' }),
      /missing required files: src\/pages-email\.mjs/
    );
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('packaged app verifier rejects a vendored Email composer whose blob hash differs from its manifest', async () => {
  const fixture = await createFixture({ badComponentHash: true });
  try {
    assert.throws(
      () => verifyPackagedApp({ appDirectory: fixture.appDirectory, productId: 'pages' }),
      /do not match their pinned, tested Design-System source hashes/
    );
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('packaged app verifier rejects another product ID and ambiguous ASAR outputs', async () => {
  const fixture = await createFixture();
  try {
    assert.throws(
      () => verifyPackagedApp({ appDirectory: fixture.appDirectory, productId: 'sheets' }),
      /currently targets the approved Pages product/
    );
    const second = path.join(fixture.appDirectory, 'other', 'app.asar');
    fs.mkdirSync(path.dirname(second), { recursive: true });
    fs.copyFileSync(fixture.archive, second);
    assert.throws(
      () => verifyPackagedApp({ appDirectory: fixture.appDirectory, productId: 'pages' }),
      /Expected exactly one packaged app\.asar/
    );
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});
