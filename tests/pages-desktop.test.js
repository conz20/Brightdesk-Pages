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


test('Pages main process accepts OS document-open events and focuses a single existing instance', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  assert.match(main, /app\.requestSingleInstanceLock\(/);
  assert.match(main, /app\.on\(['"]open-file['"]/);
  assert.match(main, /app\.on\(['"]second-instance['"]/);
  assert.match(main, /extractPagesOpenPaths/);
  assert.match(main, /file:open-request/);
});

test('Pages preload exposes only a narrow file-open path request and event subscription', () => {
  const root = path.resolve(__dirname, '..');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  assert.match(preload, /openFilePath:\s*\(filePath\)\s*=>\s*ipcRenderer\.invoke\('file:open-path', filePath\)/);
  assert.match(preload, /onOpenFileRequest:\s*\(callback\)\s*=>/);
  assert.doesNotMatch(preload, /send\(['"]file:open-path/);
});

test('Pages renderer receives OS file-open requests without switching products', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.match(app, /onOpenFileRequest/);
  assert.match(app, /openFilePath/);
  assert.match(app, /pageHasRecoverableState/);
});


test('Pages offers AppImage desktop integration only through a narrow, user-initiated Linux control', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  assert.match(main, /appimage:integration-status/);
  assert.match(main, /appimage:integrate/);
  assert.match(main, /appimage:remove/);
  assert.match(main, /selectedProductId !== 'pages' \|\| process\.platform !== 'linux'/);
  assert.match(preload, /getAppImageIntegrationStatus/);
  assert.match(preload, /integrateAppImageDesktop/);
  assert.match(preload, /removeAppImageDesktopIntegration/);
  assert.match(app, /appimage-integration-button/);
  assert.match(app, /window\.confirm\(/);
  assert.match(html, /id="appimage-integration-button" hidden/);
  assert.match(html, /id="appimage-integration-status" role="status"/);
});


test('Pages processes multiple operating-system file-open requests sequentially', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.match(app, /let pagesExternalOpenQueue = Promise\.resolve\(\);/);
  assert.match(app, /pagesExternalOpenQueue = pagesExternalOpenQueue\.then\(\(\) => openFilePath\(filePath\)\)/);
  assert.doesNotMatch(app, /onOpenFileRequest\?\.\(filePath => \{\s*void openFilePath\(filePath\)/);
});


test('standalone Pages receives only its Pages document from Brightdesk project files', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.ok(main.includes("const { restrictProjectToStandalonePages } = require('./project-open-policy')"));
  assert.ok(main.includes('return restrictProjectToStandalonePages(imported, selectedProductId)'));
  assert.ok(main.includes('return restrictProjectToStandalonePages(project, selectedProductId)'));
  assert.ok(app.includes("const projectDocs = launchAppId === 'pages' ? { pages: data.docs.pages } : data.docs"));
});
