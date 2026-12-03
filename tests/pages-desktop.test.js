'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { APP_REPOSITORIES, createAppRepositorySeeds } = require('../scripts/create-app-repository-seeds');
const { createDesktopDownload } = require('../src/desktop-downloads');

test('Brightdesk Pages has the correct desktop product identity', () => {
  const pages = APP_REPOSITORIES.find(item => item.appId === 'pages');
  assert.ok(pages);
  assert.equal(pages.repository, 'Brightdesk-Pages');
  assert.equal(pages.packageName, 'brightdesk-pages');
  assert.equal(pages.name, 'Brightdesk Pages');
});

test('Brightdesk Pages installer package is configured for Pages only', () => {
  const root = path.resolve(__dirname, '..');
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pages-'));
  try {
    const result = createAppRepositorySeeds({ rootDir: root, outputDir: output });
    const pages = result.repositories.find(item => item.appId === 'pages');
    assert.ok(pages);
    const destination = pages.path;
    const pkg = JSON.parse(fs.readFileSync(path.join(destination, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'brightdesk-pages');
    assert.equal(pkg.brightdeskAppId, 'pages');
    assert.equal(pkg.build.appId, 'org.brightdesk.pages');
    assert.equal(pkg.build.productName, 'Brightdesk Pages');
    assert.equal(JSON.parse(fs.readFileSync(path.join(destination, 'package-lock.json'), 'utf8')).name, 'brightdesk-pages');
    assert.ok(fs.statSync(path.join(destination, 'assets', 'brightdesk-app.svg')).size > 0);
    assert.ok(fs.statSync(path.join(destination, 'assets', 'social-preview.svg')).size > 0);
    assert.ok(fs.existsSync(path.join(root, '.github', 'workflows', 'desktop-installers.yml')));
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
});

test('Brightdesk Pages macOS installer resolves to the expected release file', () => {
  const download = createDesktopDownload({ productId: 'pages', platform: 'darwin', version: '0.1.0' });
  assert.equal(download.productId, 'pages');
  assert.equal(download.filename, 'Brightdesk-Pages-0.1.0-universal.dmg');
  assert.match(download.url, /Brightdesk-Pages-0\.1\.0-universal\.dmg$/);
});


test('Pages retains structured Word source models only in its private main-process store', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  assert.match(main, /retainDocxModel:\s*\(sourceId, model\)\s*=>\s*\{/);
  assert.match(main, /return docxPackageStore\.storeModel\(sourceId, model\)/);
  assert.match(main, /ipcMain\.handle\('docx:read-source-model'/);
  assert.match(main, /selectedProductId && selectedProductId !== 'pages'/);
  assert.match(main, /return docxPackageStore\.readModel\(sourceId\)/);
  assert.match(preload, /readDocxSourceModel:\s*\(sourceId\)\s*=>\s*ipcRenderer\.invoke\('docx:read-source-model', sourceId\)/);
  assert.doesNotMatch(preload, /readDocxSourceModel:\s*\(.*\)\s*=>\s*ipcRenderer\.send/);
});


test('Pages loads its DOCX text mapper before the editor application', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const mapperIndex = html.indexOf('<script src="docx-text-edit-mapper.js"></script>');
  const appIndex = html.indexOf('<script src="app.js"></script>');
  assert.ok(mapperIndex >= 0);
  assert.ok(appIndex > mapperIndex);
});


test('Pages maps DOCX source edits only from plain attributed-free editor paragraphs', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.match(app, /node\.attributes\.length === 0 && node\.childNodes\.length === 1/);
  assert.match(app, /docxSourceLayoutFingerprint/);
  assert.match(app, /fingerprintPagesDocxLayoutState/);
  assert.match(app, /baselineMapping\.supported && baselineMapping\.edits\.length === 0/);
  assert.match(app, /mapDocxTextEdits\(/);
  assert.match(app, /!mapping\.supported \|\| !mapping\.edits\.length/);
});
