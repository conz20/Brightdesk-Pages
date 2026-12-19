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

test('Pages main process imports the canonical product catalogue before validating its app identity', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const productCatalogueImport = "const { PRODUCT_SLUGS } = require('./desktop-downloads');";
  assert.ok(main.includes(productCatalogueImport), 'main.js must import PRODUCT_SLUGS from the canonical desktop-downloads module');
  assert.ok(
    main.indexOf(productCatalogueImport) < main.indexOf('const supportedProducts = new Set(Object.keys(PRODUCT_SLUGS));'),
    'the canonical product catalogue must be available before app identity validation'
  );
});


test('Pages packaged document-engine activation and uses fixed preload operations', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  assert.ok(main.includes("developmentOptIn: process.env.BRIGHTDESK_DOCUMENT_ENGINE_ENABLED === '1'"));
  assert.ok(main.includes('shouldEnableDocumentEngine({'));
  assert.ok(main.includes('isPackaged: app.isPackaged'));
  assert.match(main, /ipcMain\.handle\('document-engine:request', async \(event, operation, payload\) =>/);
  assert.match(main, /if \(!senderIsMainFrame\(event\)\) throw new Error\('Invalid document engine request\.'\)/);
  assert.match(main, /app\.on\('before-quit', \(\) => \{ documentEngineProcess\?\.close\(\); \}\)/);
  for (const method of ['createNativeDocument', 'openNativeDocument', 'snapshotNativeDocument', 'layoutNativeDocument', 'renderNativeDocumentPage', 'replaceNativeDocumentText', 'undoNativeDocument', 'redoNativeDocument', 'closeNativeDocument', 'exportNativeHtmlDocument']) {
    assert.ok(preload.includes(method + ': payload => ipcRenderer.invoke('), method + ' must use a fixed main-process IPC operation');
  }
  assert.doesNotMatch(preload, /ipcRenderer\.send\('document-engine:/);
});

test('Pages serializes retained DOCX imports to protect the adapter single-transfer slot', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  assert.match(main, /const runDocxImport = createSingleFlight\('A retained DOCX import is already in progress\.'\)/);
  const handlerStart = main.indexOf("ipcMain.handle('document-engine:import-docx'");
  const guard = main.indexOf('return runDocxImport(async () => {', handlerStart);
  const packageRead = main.indexOf('docxPackageStore.read(sourceId)', handlerStart);
  const transferStart = main.indexOf("'document.importDocx.start'", handlerStart);
  const transferFinish = main.indexOf("'document.importDocx.finish'", handlerStart);
  const handlerEnd = main.indexOf("ipcMain.handle('speech:arm-microphone'", handlerStart);
  assert.ok(handlerStart >= 0 && guard > handlerStart && packageRead > guard
    && transferStart > packageRead && transferFinish > transferStart && handlerEnd > transferFinish,
    'the single-flight guard must cover package reads and the entire chunked transfer');
});

test('Pages packages the native document-engine sidecar only for the Pages product', () => {
  const root = path.resolve(__dirname, '..');
  const config = fs.readFileSync(path.join(root, 'electron-builder.app.config.js'), 'utf8');
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-app.js'), 'utf8');
  assert.match(config, /appId === 'pages'.*extraResources/s);
  assert.match(config, /release\/document-engine/);
  assert.match(build, /if \(appId === 'pages'\)/);
  assert.match(build, /build-document-engine\.js/);
});


test('Pages loads its fixed document-engine client before the application and negotiates only for standalone Pages', () => {
  const root = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const client = fs.readFileSync(path.join(root, 'src', 'pages-document-engine-client.js'), 'utf8');
  assert.ok(html.indexOf('pages-document-engine-client.js') < html.indexOf('app.js'));
  assert.match(app, /window\.BrightdeskPagesDocumentEngine\?\.createClient\(window\.brightdesk\)/);
  assert.match(app, /launchAppId === 'pages' && pagesDocumentEngineClient/);
  assert.match(app, /pagesDocumentEngineClient\.getCapabilities\(\)/);
  assert.match(client, /replaceNativeDocumentText/);
});


test('Pages exposes the native preview only after the opt-in engine capability is ready', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.match(app, /state\.documentEngineCapabilities\?\.enabled === true/);
  assert.match(app, /function openPagesNativeEnginePreview\(sourceKind = 'html'\)/);
  assert.match(app, /await pagesDocumentEngineClient\.importHtmlDocument/);
  assert.match(app, /serializePagesDocument\(\)/);
  assert.match(app, /await pagesDocumentEngineClient\.layout\(\)/);
  assert.match(app, /await pagesDocumentEngineClient\.renderPage\(0, 0\.5\)/);
  assert.match(app, /await pagesDocumentEngineClient\.closeDocument\(\)/);
  assert.match(app, /WordCraft Pages preview/);
  assert.match(app, /Original Word package preview/);
});


test('WordCraft HTML preview exposes guarded native text edits and applies only safe HTML to Pages', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.match(app, /pagesDocumentEngineClient\.replaceText/);
  assert.match(app, /block\?\.kind === 'table'/);
  assert.match(app, /paragraphPath: blockPath/);
  assert.match(app, /MAX_NATIVE_TABLE_DEPTH = 18/);
  assert.match(app, /Undo WordCraft edit/);
  assert.match(app, /Redo WordCraft edit/);
  assert.match(app, /pagesDocumentEngineClient\.undo\(\)/);
  assert.match(app, /pagesDocumentEngineClient\.redo\(\)/);
  assert.match(app, /nativeCanUndo/);
  assert.match(app, /nativeCanRedo/);
  assert.match(app, /MAX_EDITABLE_NATIVE_RUNS = 200/);
  assert.match(app, /JSON\.stringify\(latestSnapshot\.model\) !== JSON\.stringify\(startingSnapshot\.model\)/);
  assert.match(app, /startOffset,/);
  assert.match(app, /pagesDocumentEngineClient\.exportHtmlDocument/);
  assert.match(app, /safeHtml\(exported\.html\)/);
  assert.match(app, /parsed\.body\.innerHTML !== normalizedSanitized/);
  assert.match(app, /countFeatures\(originalParsed\.body\)/);
  assert.match(app, /countFeatures\(parsed\.body\)/);
  assert.match(app, /pages-native-editor-panel/);
  assert.match(app, /serializePagesDocument\(\) !== sourceHtmlAtOpen/);
  assert.match(app, /if \(!persist\(\)\) throw new Error/);
  assert.match(app, /Keep the retained-source fingerprints as the immutable baseline/);
  assert.doesNotMatch(app, /docxSourceFingerprint = null/);
  assert.match(app, /The retained original Word package is unchanged/);
});

test('WordCraft DOCX preview reads only a retained package in the trusted main process', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const client = fs.readFileSync(path.join(root, 'src', 'pages-document-engine-client.js'), 'utf8');

  for (const fragment of [
    "ipcMain.handle('document-engine:import-docx', async (event, payload) =>",
    'docxPackageStore.read(sourceId)',
    'document.importDocx.start',
    'document.importDocx.chunk',
    'document.importDocx.finish',
    'document.importDocx.cancel'
  ]) assert.ok(main.includes(fragment), 'main process must include ' + fragment);
  assert.ok(preload.includes("importNativeDocxDocument: payload => ipcRenderer.invoke('document-engine:import-docx', payload)"));
  assert.ok(client.includes('importDocxSource'));
  assert.ok(app.includes('pagesDocumentEngineClient.importDocxSource'));
  assert.ok(app.includes('pagesDocumentEngineClient.importHtmlDocument'));
  assert.ok(app.includes('serializePagesDocument()'));
  assert.ok(app.includes('pageSettings: pageLayout.normalizePageLayout(currentDocument.pageSettings || {})'));
  assert.ok(app.includes('WordCraft Pages preview'));
  assert.ok(app.includes('Original Word package preview'));
  assert.ok(app.includes('Original Word package preview'));
  assert.ok(app.includes('pages-native-preview-previous'));
  assert.ok(app.includes('pages-native-preview-next'));
  assert.ok(app.includes("pageNumber.textContent = 'Page 1 of ' + pageCount"));
  assert.ok(app.includes('pagesDocumentEngineClient.renderPage(pageIndex, 0.5)'));
  assert.doesNotMatch(main, /payload\.filePath/);
});

test('WordCraft apply excludes concurrent edits until the apply operation exits', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const start = app.indexOf("applyChanges.addEventListener('click'");
  const end = app.indexOf("\n    const close =", start);
  assert.ok(start >= 0 && end > start, 'the native apply handler must be present');
  const handler = app.slice(start, end);
  const acquire = handler.indexOf('nativeEditBusy = true;');
  const exportStart = handler.indexOf('pagesDocumentEngineClient.exportHtmlDocument');
  const release = handler.indexOf('nativeEditBusy = false;');
  assert.ok(acquire >= 0 && exportStart > acquire, 'apply must acquire the edit lock before exporting');
  assert.ok(release > exportStart, 'apply must release the edit lock after the export/apply decision');
  assert.match(handler, /finally\s*\{[\s\S]*nativeEditBusy = false;/);
});


test('Pages WordCraft models use a separate content-bound local store behind fixed opt-in IPC', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const store = fs.readFileSync(path.join(root, 'src', 'pages-wordcraft-model-store.js'), 'utf8');

  assert.match(main, /new PagesWordcraftModelStore\(app\.getPath\('userData'\)\)/);
  assert.match(main, /ipcMain\.handle\('pages:wordcraft-model:read'/);
  assert.match(main, /ipcMain\.handle\('pages:wordcraft-model:write'/);
  assert.match(main, /engine\.request\('document\.snapshot',\s*\{ documentId: engineDocumentId \}\)/);
  assert.match(main, /JSON\.stringify\(snapshot\.model\) !== JSON\.stringify\(payload\.model\)/);
  assert.match(main, /engine\.state !== 'ready'/);
  assert.match(main, /senderIsMainFrame\(event\)/);
  assert.match(preload, /readCachedWordCraftModel: payload => ipcRenderer\.invoke\('pages:wordcraft-model:read', payload\)/);
  assert.match(preload, /writeCachedWordCraftModel: payload => ipcRenderer\.invoke\('pages:wordcraft-model:write', payload\)/);
  assert.match(app, /ensurePagesWordCraftDocumentId/);
  assert.match(app, /pagesDocumentEngineClient\.readStoredModel/);
  assert.match(app, /pagesDocumentEngineClient\.writeStoredModel/);
  assert.match(app, /sourceHtml: currentDocument\.html/);
  assert.match(store, /sourceHtmlSha256/);
  assert.match(store, /pageSettingsSha256/);
  assert.match(store, /modelSha256/);
  assert.match(app, /pageSettings: cachePageSettings/);
  assert.match(store, /O_NOFOLLOW/);
  assert.match(store, /pages-wordcraft-models/);
  assert.doesNotMatch(store, /DocxPackageStore/);
});


test('Pages recovery creates a new local WordCraft cache identity for the recovered document', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const start = app.indexOf("$('recovery-open').addEventListener");
  const end = app.indexOf("$('recovery-discard').addEventListener", start);
  assert.ok(start >= 0 && end > start, 'the recovery-open action must exist');
  const handler = app.slice(start, end);
  assert.match(handler, /state\.docs\.pages\s*=\s*\{/);
  assert.match(handler, /ensurePagesWordCraftDocumentId\(state\.docs\.pages\)/);
  assert.ok(
    handler.indexOf('ensurePagesWordCraftDocumentId(state.docs.pages)') < handler.indexOf('persist();'),
    'the recovered Pages document identity must be assigned before persistence'
  );
});


test('Pages exposes explicit deletion of the local WordCraft model cache without touching the Pages document', () => {
  const root = path.resolve(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  const client = fs.readFileSync(path.join(root, 'src', 'pages-document-engine-client.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');

  assert.match(main, /ipcMain\.handle\('pages:wordcraft-model:remove'/);
  assert.match(main, /pagesWordcraftModelStore\.remove\(payload\.documentId\)/);
  assert.match(preload, /removeCachedWordCraftModel: payload => ipcRenderer\.invoke\('pages:wordcraft-model:remove', payload\)/);
  assert.match(client, /removeStoredModel: async input =>/);
  assert.match(app, /Forget saved WordCraft model/);
  assert.match(app, /pagesDocumentEngineClient\.removeStoredModel/);
  assert.match(app, /The Pages document and retained original Word package are unchanged/);
});

test('Pages native preview exposes a Microsoft Word DOCX handoff action', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const client = fs.readFileSync(path.join(root, 'src', 'pages-document-engine-client.js'), 'utf8');
  const fileService = fs.readFileSync(path.join(root, 'src', 'file-service.js'), 'utf8');
  assert.match(app, /Export DOCX for Microsoft Word/);
  assert.match(app, /pagesDocumentEngineClient\.exportDocxDocument\(\{ title: created\.title \}\)/);
  assert.match(app, /saved\.bytes\.toLocaleString\(\)/);
  assert.match(client, /document\.exportDocx/);
  assert.match(fileService, /writeWordCraftDocxFromChunks/);
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  assert.match(main, /ipcMain\.handle\('document-engine:export-docx'/);
  assert.match(main, /document\.exportDocx\.start/);
  assert.match(main, /document\.exportDocx\.chunk/);
  assert.match(main, /document\.exportDocx\.finish/);
  assert.match(main, /document\.exportDocx\.cancel/);
});


test('WordCraft can edit a retained Microsoft Word DOCX and export a separate edited DOCX copy', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const docxImport = app.indexOf('pagesDocumentEngineClient.importDocxSource');
  const snapshot = app.indexOf('startingSnapshot = await pagesDocumentEngineClient.snapshotDocument()', docxImport);
  const editorRefresh = app.indexOf('if (startingSnapshot?.model)', snapshot);
  // The export listener is registered before the initial preview renders its editable controls.
  const exportHandler = app.indexOf("exportWordDocx.addEventListener('click'", docxImport);
  const exportGuard = app.indexOf('if (nativeEditBusy || previewDialogClosed || exportWordDocx.disabled) return;', exportHandler);
  assert.ok(docxImport >= 0 && snapshot > docxImport,
    'the retained Word DOCX must be opened as a WordCraft document model');
  assert.ok(editorRefresh > snapshot && app.indexOf('await refreshNativeTextControls(startingSnapshot.model)', editorRefresh) > editorRefresh,
    'the supported text editor must be available for an imported Word DOCX model');
  assert.ok(!app.slice(editorRefresh, app.indexOf('dialog.append', editorRefresh)).includes("previewMode === 'html' && startingSnapshot?.model"),
    'the Word DOCX source mode must not be forced into read-only preview');
  assert.ok(exportHandler >= 0 && exportGuard > exportHandler,
    'DOCX export must be available for the edited imported Word document');
  assert.ok(!app.slice(exportHandler, app.indexOf("applyChanges.addEventListener('click'", exportHandler)).includes("previewMode !== 'html'"),
    'WordCraft DOCX export must not be limited to Pages HTML sessions');
  assert.match(app, /The retained original Word package and Pages document remain unchanged/);
});

test('Pages packaged-app smoke test waits for renderer readiness and records launch diagnostics', () => {
  const root = path.resolve(__dirname, '..');
  const smoke = fs.readFileSync(path.join(root, 'scripts', 'smoke-packaged-pages-app.js'), 'utf8');
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'desktop-installers.yml'), 'utf8');
  for (const fragment of [
    'Brightdesk Pages.exe',
    'Brightdesk Pages.app',
    'linux-unpacked',
    'remote-debugging-port=',
    'terms.html',
    "document.querySelector('#agree')",
    "document.querySelector('#accept').click()",
    "document.querySelector('#app-title')",
    'Terms prompt reappeared after acceptance',
    'async function waitForPage',
    'document.readyState',
    'processDiagnostics',
    'stderr tail'
  ]) assert.ok(smoke.includes(fragment), 'packaged launch smoke test must include ' + fragment);
  assert.doesNotMatch(smoke, /--no-sandbox/, 'the packaged app test must not disable Electron sandboxing');
  assert.match(workflow, /smoke-packaged-pages-app\.js \$\{\{ matrix\.platform \}\} release\/apps\/pages/);
  assert.match(workflow, /xvfb-run -a node scripts\/smoke-packaged-pages-app\.js linux release\/apps\/pages/);
});

test('Linux packaged Electron smoke test uses a scoped AppArmor userns rule instead of disabling the Chromium sandbox', () => {
  const root = path.resolve(__dirname, '..');
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'desktop-installers.yml'), 'utf8');
  const step = workflow.match(/- name: Prepare a scoped AppArmor user-namespace profile for packaged Electron \(Linux\)[\s\S]*?(?=\n      - name: Launch packaged Pages, accept first-run terms and verify restart \(Linux\))/)?.[0];
  assert.ok(step, 'Linux GUI validation must prepare an AppArmor policy step');
  assert.match(step, /kernel\.apparmor_restrict_unprivileged_userns/);
  assert.match(step, /apparmor_parser -r/);
  assert.match(step, /flags=\(unconfined\)/);
  assert.match(step, /userns,/);
  assert.match(step, /linux-unpacked\/brightdesk-pages/);
  assert.doesNotMatch(step, /sysctl\s+-w|echo\s+0\s*>\s*\/proc\/sys\/kernel\/apparmor_restrict_unprivileged_userns/);
});

test('Pages desktop validation and installer jobs do not depend on remote npm cache restores', () => {
  const root = path.resolve(__dirname, '..');
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'desktop-installers.yml'), 'utf8');
  const testJob = workflow.match(/\n  test:\n([\s\S]*?)(?=\n  native-engine:)/)?.[1];
  const buildJob = workflow.match(/\n  build:\n([\s\S]*?)(?=\n  publish:)/)?.[1];
  assert.ok(testJob && buildJob, 'standalone validation and installer jobs must remain present');
  for (const [name, job] of [['test', testJob], ['build', buildJob]]) {
    assert.match(job, /package-manager-cache:\s*false/, name + ' job must disable optional remote npm cache restores');
    assert.doesNotMatch(job, /^\s+cache:\s*npm\s*$/m, name + ' job must not configure a remote npm cache');
  }
});


test('packaged Pages launch smoke test requires the local Rust document engine before and after restart', () => {
  const root = path.resolve(__dirname, '..');
  const smoke = fs.readFileSync(path.join(root, 'scripts', 'smoke-packaged-pages-app.js'), 'utf8');
  assert.match(smoke, /async function assertNativeDocumentEngineReady\\(/);
  assert.match(smoke, /capabilities\\?\\.enabled === true/);
  assert.match(smoke, /capabilities\\?\\.state === 'ready'/);
  assert.equal((smoke.match(/await assertNativeDocumentEngineReady\\(/g) || []).length, 2);
});
