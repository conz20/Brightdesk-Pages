'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('standalone Pages receives cold-launch and second-instance file requests before renderer readiness', () => {
  const main = read('main.js');
  assert.ok(main.indexOf("app.on('open-file'") < main.indexOf('app.whenReady()'));
  assert.ok(main.indexOf('app.requestSingleInstanceLock()') < main.indexOf('app.whenReady()'));
  assert.ok(main.includes("app.on('second-instance'"));
  assert.ok(main.includes('extractPagesOpenPaths(process.argv.slice(1))'));
  assert.ok(main.includes('normalisePagesOpenPath(candidate, workingDirectory)'));
  assert.ok(main.includes("mainWindow.webContents.once('did-finish-load'"));
  assert.ok(main.includes("mainWindow.webContents.send('file:open-request', filePath)"));
  assert.ok(main.includes("selectedProductId !== 'pages'"));
});

test('the OS-open preload API exposes only validated path requests and a removable event listener', () => {
  const preload = read('preload.js');
  assert.ok(preload.includes("openFilePath: filePath => ipcRenderer.invoke('file:open-path', filePath)"));
  assert.ok(preload.includes("ipcRenderer.on('file:open-request', listener)"));
  assert.ok(preload.includes("ipcRenderer.removeListener('file:open-request', listener)"));
  assert.ok(!preload.includes("ipcRenderer.send('file:open-path'"));
});

test('Pages confirms replacement and serialises multiple external document requests', () => {
  const app = read('app.js');
  assert.ok(app.includes('function confirmReplacingPagesDocument()'));
  assert.ok(app.includes('pageHasRecoverableState(state.docs.pages)'));
  assert.ok(app.includes('window.confirm('));
  assert.ok(app.includes('if (!data || !confirmReplacingPagesDocument()) return false;'));
  assert.ok(app.includes('async function openFilePath(filePath)'));
  assert.ok(app.includes('let pagesExternalOpenQueue = Promise.resolve();'));
  assert.ok(app.includes('pagesExternalOpenQueue = pagesExternalOpenQueue.then(() => openFilePath(filePath))'));
});

test('standalone Pages strips non-Pages project modules before importing project data', () => {
  const app = read('app.js');
  const main = read('main.js');
  assert.ok(app.includes("launchAppId === 'pages' && data?.docs"));
  assert.ok(app.includes("const projectDocs = launchAppId === 'pages' ? { pages: data.docs.pages } : data.docs"));
  assert.ok(main.includes("const document = path.extname(resolvedFilePath).toLowerCase() === '.bdesk'"));
  assert.ok(main.includes('restrictProjectToStandalonePages(imported, selectedProductId)'));
  assert.ok(main.includes('const project = await openLocalOfficeDocument(result.filePaths[0])'));
});

test('AppImage desktop integration is optional, Pages-only and never changes default associations', () => {
  const main = read('main.js');
  const preload = read('preload.js');
  const app = read('app.js');
  const html = read('index.html');
  const integration = read('linux-appimage-integration.js');
  assert.ok(main.includes("selectedProductId !== 'pages' || process.platform !== 'linux'"));
  for (const channel of ['appimage:integration-status', 'appimage:integrate', 'appimage:remove']) {
    assert.ok(main.includes("ipcMain.handle('" + channel + "'"));
  }
  assert.ok(preload.includes("ipcRenderer.invoke('appimage:integration-status')"));
  assert.ok(preload.includes("ipcRenderer.invoke('appimage:integrate')"));
  assert.ok(preload.includes("ipcRenderer.invoke('appimage:remove')"));
  assert.ok(app.includes('appimage-integration-button'));
  assert.ok(app.includes('Add Pages to this user account'));
  assert.ok(html.includes('id="appimage-integration-button" hidden'));
  assert.ok(html.includes('id="appimage-integration-status" role="status"'));
  assert.doesNotMatch(integration, /mimeapps\\.list|DefaultApplications|xdg-mime default/i);
});
