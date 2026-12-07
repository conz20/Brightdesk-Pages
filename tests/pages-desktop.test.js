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


test('standalone Pages file picker offers only Pages document formats and project files', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  assert.match(main, /selectedProductId === 'pages'\s*\?\s*\['docx', 'txt', 'md', 'html', 'bdesk'\]/);
  assert.match(main, /productId:\s*selectedProductId/);
});


test('Pages main process imports the canonical product catalogue before validating its app identity', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const productCatalogueImport = main.match(/^const \{ PRODUCT_SLUGS \} = require\(['"]\.\/desktop-downloads['"]\);$/m);
  assert.ok(productCatalogueImport, 'main.js must import PRODUCT_SLUGS from the canonical desktop-downloads module');
  assert.ok(
    main.indexOf(productCatalogueImport[0]) < main.indexOf('const supportedProducts = new Set(Object.keys(PRODUCT_SLUGS));'),
    'the canonical product catalogue must be available before app identity validation'
  );
});


test('standalone Pages import cannot switch the product window to another app', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.match(app, /if \(launchAppId && data\?\.kind && data\.kind !== launchAppId\) throw new Error\(/);
});


test('Pages main process registers one-instance OS document-open handlers before readiness', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const readyIndex = main.indexOf('app.whenReady()');
  const lockIndex = main.indexOf('const hasPagesSingleInstanceLock =');
  assert.ok(main.includes('app.requestSingleInstanceLock()'));
  assert.ok(main.includes("app.on('open-file'"));
  assert.ok(main.includes("app.on('second-instance'"));
  assert.ok(lockIndex > 0 && lockIndex < readyIndex);
  assert.ok(main.indexOf("app.on('open-file'") < readyIndex);
  assert.ok(main.indexOf("app.on('second-instance'") < readyIndex);
  assert.ok(main.includes("if (selectedProductId === 'pages' && !hasPagesSingleInstanceLock) return;"));
  assert.ok(main.includes("if (selectedProductId === 'pages' && hasPagesSingleInstanceLock)"));
  assert.ok(main.includes('queueExternalOpenPath(filePath);\n    focusExistingPagesWindow();'));
});

test('standalone Pages external open requests cross only the narrow preload API', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  assert.ok(main.includes("ipcMain.handle('file:open-path'"));
  assert.ok(main.includes('openOfficeFile(validatedPath, {'));
  assert.ok(main.includes('productId: selectedProductId'));
  assert.ok(preload.includes("openFilePath: (filePath) => ipcRenderer.invoke('file:open-path', filePath)"));
  assert.ok(preload.includes('onExternalFileOpen:'));
  assert.ok(preload.includes("ipcRenderer.on('file:open-request'"));
});

test('OS-opened Pages documents are preserved as separate local recovery history without blocking the new document', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.ok(app.includes('async function preservePagesDocumentBeforeExternalOpen'));
  assert.ok(app.includes('saveRecovery(recoveryPayload)'));
  assert.ok(app.includes('pages-open-'));
  assert.ok(app.includes('html: serializePagesDocument()'));
  assert.ok(app.includes('async function openExternalPagesFile'));
  const preserve = app.slice(
    app.indexOf('async function preservePagesDocumentBeforeExternalOpen'),
    app.indexOf('function persist()', app.indexOf('async function preservePagesDocumentBeforeExternalOpen'))
  );
  assert.ok(!preserve.includes('recoveryCandidate ='));
  assert.ok(!preserve.includes('pageRecoveryDirty = false'));
});
