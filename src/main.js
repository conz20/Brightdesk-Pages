const { app, BrowserWindow, Menu, ipcMain, dialog, shell, systemPreferences, utilityProcess } = require('electron');
const { installFonts } = require('./vendor/brightdesk-type-preview/electron/fonts.cjs');
installFonts(require('electron'));
const { createSpeechService } = require('./speech-service');
const { createVoiceManagerHost } = require('@brightdesk/voice/electron/voice-manager');
const { registerBackupDictation } = require('@brightdesk/voice/electron/dictation-backup');
const { buildEmailLink } = require('./pages-document-rules');
const { createPrintService } = require('./vendor/brightdesk-printing/desktop/print-service');
const { blockSpellCheckDownloads } = require('./spellcheck-network');
const { keepOfficialLanguageCopy } = require('./language-pack-store');
const { keepSavedWorkOnDisk } = require('./storage-durability');
const { guardUnsavedClose } = require('./unsaved-close-guard');
const { recoverStoppedWindow, readWords } = require('./window-recovery');
const { tellDamagedWork } = require('./damaged-work-message');
const { createWorkMemory } = require('./missing-work-message');

blockSpellCheckDownloads(app);
keepSavedWorkOnDisk(app);
const packageConfig = require('../package.json');
const { canGrantSpeechMediaPermission, canCheckSpeechMediaPermission } = require('./speech-permissions');
const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const { findSynonyms, spellingLanguageFor, SPELLING_LANGUAGES } = require('./words-service');
const { createGrammarService } = require('./grammar-service');
const { pageSizeOf } = require('./vendor/brightdesk-printing/desktop/print-settings');
const { PAGES_FILE_TYPES, findFile, createWaitingFile } = require('./open-from-computer');
const { openOfficeFile, exportOfficeFile, cleanFileName, ensureExtension, writeWordCraftDocxFromChunks, writeFileSafely } = require('./file-service');
const { BUILTIN_LANGUAGES, validateLanguagePack, validateWindowWords, getBuiltinLanguage } = require('./language-service');
const { readComputerLanguages, languageCatalogue } = require('./computer-language');
const { DictionaryService } = require('./dictionary-service');
const { PRODUCT_SLUGS } = require('./desktop-downloads');
const { createDesktopDownload } = require('./desktop-downloads');
const { getUpdaterPreferences } = require('./update-policy');
const { RecoveryService } = require('./recovery-service');
const { DocxPackageStore, MAX_DOCX_SOURCE_FILE_BYTES } = require('./docx-package-store');
const { PagesWordcraftModelStore } = require('./pages-wordcraft-model-store');
const { getDocxExportWarning } = require('./docx-export-policy');
const { createDocxSourceParagraphBindings, buildDocxTextEditsFromProjection } = require('./docx-edit-map');
const { buildDocxTextEdits } = require('./docx-text-map');
const { DOCUMENT_ENGINE_PROTOCOL_VERSION } = require('./document-engine-contract');
const { DocumentEngineProcess, resolveDocumentEnginePath } = require('./document-engine-process');
const { readDocxAsHtml } = require('./docx-document-engine');
const { createSingleFlight } = require('./single-flight');
let mainWindow;
let voiceManagerHost;
let agreementWindow;
const { shouldRequireFirstLaunchTerms } = require('./installer-terms-policy');
let termsAccepted = false;
let autoUpdater;
const updatePublishingConfigured = Array.isArray(packageConfig.build?.publish) && packageConfig.build.publish.some(item => item?.provider === 'github' && item?.owner && item.owner !== 'YOUR_GITHUB_ACCOUNT');
let updateCheckInProgress = false;
let lastUpdateCheckAt = 0;
let dictionaryService;
let recoveryService;
let docxPackageStore;
let pagesWordcraftModelStore;
let documentEngineProcess;
const runDocxImport = createSingleFlight('A retained DOCX import is already in progress.');
const runDocxExport = createSingleFlight('A WordCraft DOCX export is already in progress.');
let speechMicrophoneArmedUntil = 0;
function speechMicrophoneIsArmed() { return Date.now() < speechMicrophoneArmedUntil; }
const productNames = {
  pages: 'Pages', sheets: 'Sheets', slides: 'Decks', notes: 'Notes',
  database: 'Database', forms: 'Forms', lists: 'Lists', planner: 'Planner',
  todo: 'To Do', loop: 'Workspace'
};
const supportedProducts = new Set(Object.keys(PRODUCT_SLUGS));
const selectedProductId = packageConfig.brightdeskAppId || null;
if (selectedProductId && !supportedProducts.has(selectedProductId)) {
  throw new Error(`Unsupported Brightdesk product: ${selectedProductId}`);
}

function getDocumentEngineProcess() {
  if (selectedProductId !== 'pages' || (!app.isPackaged && process.env.BRIGHTDESK_DOCUMENT_ENGINE_ENABLED !== '1')) return null;
  if (!documentEngineProcess) {
    documentEngineProcess = new DocumentEngineProcess({
      executablePath: resolveDocumentEnginePath({
        isPackaged: app.isPackaged,
        resourcesPath: process.resourcesPath,
        projectRoot: app.getAppPath(),
        platform: process.platform,
        arch: process.arch
      })
    });
  }
  return documentEngineProcess;
}

function sendUpdateState(state) { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('updates:state', state); }
const TITLE_BAR_HEIGHT = 40;
const TITLE_BAR_COLOURS = { light: { color: '#4650d0', symbolColor: '#ffffff' }, dark: { color: '#1f1f22', symbolColor: '#f1f1f4' } };
let closeGuard = null;
let closeReady = null;
let unsavedChanges = false;
let windowLanguage = 'en-AU';
let quitting = false;
// Pages draws its own title bar. Each system still supplies its own window buttons.
function pagesTitleBar() {
  if (selectedProductId !== 'pages') return {};
  return process.platform === 'darwin'
    ? { titleBarStyle: 'hidden', titleBarOverlay: { height: TITLE_BAR_HEIGHT }, trafficLightPosition: { x: 14, y: 13 } }
    : { titleBarStyle: 'hidden', titleBarOverlay: { ...TITLE_BAR_COLOURS.light, height: TITLE_BAR_HEIGHT } };
}
function askPageToFinish(choice) {
  return new Promise(resolve => {
    const giveUp = setTimeout(() => resolve(false), 10000);
    closeReady = ready => { clearTimeout(giveUp); closeReady = null; resolve(ready); };
    mainWindow.webContents.send('window:finish-close', choice);
  });
}
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 980, minHeight: 680,
    title: selectedProductId ? `Brightdesk ${productNames[selectedProductId]}` : 'Brightdesk', backgroundColor: '#f5f6fa', ...pagesTitleBar(),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, additionalArguments: selectedProductId ? [`--brightdesk-app=${selectedProductId}`] : [] }
  });
  if (selectedProductId === 'pages') {
    closeGuard = guardUnsavedClose({
      window: mainWindow,
      showMessageBox: options => dialog.showMessageBox(mainWindow, options),
      finish: askPageToFinish,
      words: () => readWords(path.join(__dirname, 'window-words'), windowLanguage),
      onCancelled: () => { quitting = false; },
      onFinished: () => { if (quitting) app.quit(); }
    });
    const window = mainWindow;
    recoverStoppedWindow({
      window,
      productName: 'Brightdesk Pages',
      showMessageBox: options => dialog.showMessageBox(window, options),
      hadUnsavedChanges: () => unsavedChanges,
      words: () => readWords(path.join(__dirname, 'window-words'), windowLanguage)
    });
    window.webContents.on('render-process-gone', () => { unsavedChanges = false; closeGuard.setUnsaved(false); });
  }
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', event => event.preventDefault());
  mainWindow.webContents.on('context-menu', (_event, { isEditable, x, y, misspelledWord, dictionarySuggestions }) => {
    if (isEditable) mainWindow.webContents.send('spelling:menu', { x, y, word: misspelledWord || '', fixes: (dictionarySuggestions || []).slice(0, 5) });
  });
  installSpeechPermissionHandlers();
  const ownerId = mainWindow.webContents.id;
  mainWindow.on('closed', () => { speechMicrophoneArmedUntil = 0; speechService.stop(); void backupDictation.ownerDestroyed(ownerId); });
  mainWindow.on('focus', () => { if (autoUpdater) checkForUpdates({ quiet: true }); });
}
// Two copies would save over each other's work, so a second start only shows the window that is open.
const waitingFile = createWaitingFile();
const startArguments = process.argv.slice(1);
const isOnlyCopy = app.requestSingleInstanceLock({ file: findFile(startArguments) });
if (isOnlyCopy) waitingFile.ask(startArguments);
// Asking to quit this early keeps the extra copy open for seconds. It has nothing to save, so it leaves at once.
else app.exit(0);
function showOpenWindow() {
  if (agreementWindow) { agreementWindow.focus(); return; }
  if (!mainWindow || mainWindow.isDestroyed()) {
    // Before the start is finished there is no window yet. On macOS the last one may have been closed.
    if (app.isReady() && termsAccepted) createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (waitingFile.isWaiting()) mainWindow.webContents.send('file:waiting');
}
app.on('second-instance', (_event, _argv, _folder, sent) => { waitingFile.ask([sent?.file]); showOpenWindow(); });
app.on('open-file', (event, filePath) => { event.preventDefault(); waitingFile.ask([filePath]); showOpenWindow(); });
function senderIsMain(event) { return mainWindow && event.sender === mainWindow.webContents; }
function senderIsMainFrame(event) {
  return senderIsMain(event) && event.senderFrame === mainWindow.webContents.mainFrame;
}
function installSpeechPermissionHandlers() {
  const mediaSession = mainWindow.webContents.session;
  mediaSession.setPermissionCheckHandler((webContents, permission, _requestingOrigin, details = {}) =>
    canCheckSpeechMediaPermission({
      webContentsIsMain: Boolean(mainWindow && webContents === mainWindow.webContents),
      permission,
      armed: speechMicrophoneIsArmed(),
      isMainFrame: details?.isMainFrame === true,
      requestingUrl: details?.requestingUrl,
      expectedUrl: mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.getURL() : '',
      mediaType: details?.mediaType
    })
  );
  mediaSession.setPermissionRequestHandler((webContents, permission, callback, details = {}) => {
    const allowed = canGrantSpeechMediaPermission({
      webContentsIsMain: Boolean(mainWindow && webContents === mainWindow.webContents),
      permission,
      armed: speechMicrophoneIsArmed(),
      isMainFrame: details.isMainFrame === true,
      requestingUrl: details.requestingUrl,
      expectedUrl: mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.getURL() : '',
      mediaTypes: details?.mediaTypes
    });
    callback(allowed);
  });
}

function termsFilePath() { return path.join(app.getAppPath(), 'TERMS_AND_CONDITIONS.txt'); }
async function readTerms() { return fs.readFile(termsFilePath(), 'utf8'); }
async function hasCurrentTermsAcceptance() {
  try {
    const [terms, record] = await Promise.all([
      readTerms(),
      fs.readFile(path.join(app.getPath('userData'), 'terms-acceptance.json'), 'utf8').then(JSON.parse)
    ]);
    const digest = crypto.createHash('sha256').update(terms).digest('hex');
    return record?.termsSha256 === digest && record?.accepted === true;
  } catch { return false; }
}
function createAgreementWindow() {
  agreementWindow = new BrowserWindow({
    width: 780, height: 820, minWidth: 620, minHeight: 620,
    title: 'Brightdesk Terms and Conditions',
    resizable: true, minimizable: false, maximizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'terms-preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  agreementWindow.loadFile(path.join(__dirname, 'terms.html'));
  agreementWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  agreementWindow.webContents.on('will-navigate', event => event.preventDefault());
  agreementWindow.on('closed', () => {
    agreementWindow = null;
    if (!termsAccepted) app.quit();
  });
}
function acceptTermsAndContinue() {
  if (!agreementWindow) return;
  termsAccepted = true;
  agreementWindow.close();
  createWindow();
  initUpdater();
}
ipcMain.handle('terms:get-text', async event => {
  if (!agreementWindow || event.sender !== agreementWindow.webContents) throw new Error('Invalid terms window.');
  return readTerms();
});
ipcMain.handle('terms:accept', async event => {
  if (!agreementWindow || event.sender !== agreementWindow.webContents) throw new Error('Invalid terms window.');
  const terms = await readTerms();
  const termsSha256 = crypto.createHash('sha256').update(terms).digest('hex');
  const record = { accepted: true, termsVersion: '1.0', termsSha256, acceptedAt: new Date().toISOString(), appVersion: app.getVersion() };
  await fs.mkdir(app.getPath('userData'), { recursive: true });
  await fs.writeFile(path.join(app.getPath('userData'), 'terms-acceptance.json'), `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  acceptTermsAndContinue();
  return { ok: true };
});
ipcMain.handle('terms:decline', event => {
  if (!agreementWindow || event.sender !== agreementWindow.webContents) throw new Error('Invalid terms window.');
  termsAccepted = false;
  app.quit();
  return { ok: true };
});
ipcMain.handle('window:unsaved', (event, unsaved, failed) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  unsavedChanges = unsaved === true;
  closeGuard?.setUnsaved(unsavedChanges, failed);
});
ipcMain.handle('window:language', (event, code) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  windowLanguage = code;
});
ipcMain.handle('work:damaged', (event, texts, language) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  return tellDamagedWork({
    texts,
    productName: 'Brightdesk Pages',
    showMessageBox: options => dialog.showMessageBox(mainWindow, options),
    showSaveDialog: options => dialog.showSaveDialog(mainWindow, options),
    words: readWords(path.join(__dirname, 'window-words'), language)
  });
});
let workMemory = null;
const savedWork = () =>
  (workMemory ??= createWorkMemory({
    folder: app.getPath('userData'),
    productName: 'Brightdesk Pages',
    showMessageBox: options => dialog.showMessageBox(mainWindow, options),
    words: code => readWords(path.join(__dirname, 'window-words'), code),
    reload: () => mainWindow?.webContents.reload(),
    restart: () => {
      // An AppImage has to be started from its own file, not from the folder it is opened in.
      app.relaunch(process.env.APPIMAGE ? { execPath: process.env.APPIMAGE } : {});
      app.exit(0);
    },
    close: () => mainWindow?.close()
  }));
ipcMain.handle('work:found', (event, language) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  return savedWork().found(language);
});
ipcMain.handle('work:missing', event => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  return savedWork().missing();
});
ipcMain.on('work:expected', event => {
  event.returnValue = senderIsMainFrame(event) && savedWork().expected();
});
ipcMain.handle('window:close-ready', (event, ready) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  closeReady?.(ready === true);
});
ipcMain.handle('window:title-bar-dark', (event, dark) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  if (selectedProductId !== 'pages' || process.platform === 'darwin') return;
  mainWindow.setTitleBarOverlay({ ...TITLE_BAR_COLOURS[dark === true ? 'dark' : 'light'], height: TITLE_BAR_HEIGHT });
});
ipcMain.handle('window:clipboard', (event, command) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  if (!['cut', 'copy', 'paste'].includes(command)) throw new Error('Unknown clipboard command.');
  event.sender[command]();
});
let lastPdfPath = null;
createPrintService({
  shell,
  handle: (channel, action) =>
    ipcMain.handle(channel, (event, ...values) => {
      if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
      if (selectedProductId !== 'pages') throw new Error('Printing is available only in Brightdesk Pages.');
      return action(...values);
    }),
  getWindow: () => mainWindow,
  showSaveDialog: options => dialog.showSaveDialog(mainWindow, options),
  rememberPdf: filePath => { lastPdfPath = filePath; }
});
// Opens the person's own mail program with a new message. Nothing is sent from here.
ipcMain.handle('email:compose', async (event, message) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid sender.');
  if (selectedProductId !== 'pages') throw new Error('Email is available only in Brightdesk Pages.');
  const { link, shortened } = buildEmailLink({ subject: message?.subject, body: message?.body });
  if (message?.showPdf === true && lastPdfPath) shell.showItemInFolder(lastPdfPath);
  await shell.openExternal(link);
  return { shortened };
});
ipcMain.handle('app:version', event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); return app.getVersion(); });
ipcMain.handle('document-engine:capabilities', async event => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid document engine capability request.');
  if (selectedProductId !== 'pages') throw new Error('The document engine is available only in Brightdesk Pages.');
  const engine = getDocumentEngineProcess();
  if (!engine) {
    return { protocolVersion: DOCUMENT_ENGINE_PROTOCOL_VERSION, state: 'disabled', enabled: false, operations: [], reason: 'NATIVE_ADAPTER_NOT_CONNECTED' };
  }
  try {
    const capabilities = await engine.start();
    return { protocolVersion: DOCUMENT_ENGINE_PROTOCOL_VERSION, state: 'ready', enabled: true, operations: capabilities.operations.filter(operation => operation !== 'engine.capabilities'), reason: null };
  } catch {
    engine.close();
    return { protocolVersion: DOCUMENT_ENGINE_PROTOCOL_VERSION, state: 'disabled', enabled: false, operations: [], reason: 'ADAPTER_START_FAILED' };
  }
});
ipcMain.handle('document-engine:request', async (event, operation, payload) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid document engine request.');
  if (selectedProductId !== 'pages') throw new Error('The document engine is available only in Brightdesk Pages.');
  const engine = getDocumentEngineProcess();
  if (!engine) throw new Error('The native document engine is disabled.');
  await engine.start();
  return engine.request(operation, payload);
});

ipcMain.handle('pages:wordcraft-model:read', async (event, payload) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid Pages WordCraft cache request.');
  if (selectedProductId !== 'pages') throw new Error('The WordCraft model cache is available only in Brightdesk Pages.');
  const engine = getDocumentEngineProcess();
  if (!engine || engine.state !== 'ready') throw new Error('The optional native document engine is not ready.');
  if (!pagesWordcraftModelStore) throw new Error('Local Pages WordCraft model storage is not ready.');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('The Pages WordCraft cache request is invalid.');
  }
  return pagesWordcraftModelStore.read(payload.documentId, payload.sourceHtml, payload.pageSettings);
});

ipcMain.handle('pages:wordcraft-model:write', async (event, payload) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid Pages WordCraft cache request.');
  if (selectedProductId !== 'pages') throw new Error('The WordCraft model cache is available only in Brightdesk Pages.');
  const engine = getDocumentEngineProcess();
  if (!engine || engine.state !== 'ready') throw new Error('The optional native document engine is not ready.');
  if (!pagesWordcraftModelStore) throw new Error('Local Pages WordCraft model storage is not ready.');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || typeof payload.engineDocumentId !== 'string' || !/^pages-doc-[0-9]{6,}$/.test(payload.engineDocumentId)) {
    throw new Error('A live WordCraft engine document identifier is required to retain the model.');
  }
  const engineDocumentId = payload.engineDocumentId;
  const snapshot = await engine.request('document.snapshot', { documentId: engineDocumentId });
  if (!snapshot || snapshot.schemaVersion !== 1 || !snapshot.model
      || JSON.stringify(snapshot.model) !== JSON.stringify(payload.model)) {
    throw new Error('The requested WordCraft model does not match the live engine session; the cache was not changed.');
  }
  return pagesWordcraftModelStore.write({
    documentId: payload.documentId,
    sourceHtml: payload.sourceHtml,
    pageSettings: payload.pageSettings,
    model: payload.model
  });
});
ipcMain.handle('pages:wordcraft-model:remove', async (event, payload) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid Pages WordCraft cache request.');
  if (selectedProductId !== 'pages') throw new Error('The WordCraft model cache is available only in Brightdesk Pages.');
  if (!pagesWordcraftModelStore) throw new Error('Local Pages WordCraft model storage is not ready.');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || typeof payload.documentId !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.documentId)) {
    throw new Error('The Pages WordCraft cache deletion request is invalid.');
  }
  return pagesWordcraftModelStore.remove(payload.documentId);
});

ipcMain.handle('document-engine:import-docx', async (event, payload) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid document engine request.');
  if (selectedProductId !== 'pages') throw new Error('The document engine is available only in Brightdesk Pages.');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || typeof payload.sourceId !== 'string' || !/^[a-f0-9]{64}$/.test(payload.sourceId)
      || typeof payload.title !== 'string' || !payload.title.trim() || payload.title.length > 256) {
    throw new Error('The retained DOCX import request is invalid.');
  }
  const sourceId = payload.sourceId;
  if (!docxPackageStore) throw new Error('Local DOCX package storage is not ready.');
  const engine = getDocumentEngineProcess();
  if (!engine) throw new Error('The native document engine is disabled.');

  return runDocxImport(async () => {
    await engine.start();

    // Read by the package store's SHA-256 identifier. The renderer never supplies a file path or raw package bytes.
    const packageBytes = await docxPackageStore.read(sourceId);
    if (!Buffer.isBuffer(packageBytes) || packageBytes.length === 0 || packageBytes.length > MAX_DOCX_SOURCE_FILE_BYTES) {
      throw new Error('The retained DOCX package is empty or exceeds the 50 MB import limit.');
    }
    const sha256 = crypto.createHash('sha256').update(packageBytes).digest('hex');
    if (sha256 !== sourceId) throw new Error('The retained DOCX package failed its source integrity check.');

    const transferId = crypto.randomUUID();
    const chunkSize = 256 * 1024;
    let transferStarted = false;
    try {
      await engine.request('document.importDocx.start', {
        transferId,
        title: payload.title.trim(),
        totalBytes: packageBytes.length,
        sha256
      });
      transferStarted = true;
      let index = 0;
      for (let offset = 0; offset < packageBytes.length; offset += chunkSize) {
        const chunk = packageBytes.subarray(offset, Math.min(offset + chunkSize, packageBytes.length));
        await engine.request('document.importDocx.chunk', {
          transferId,
          index,
          dataBase64: chunk.toString('base64')
        });
        index += 1;
      }
      return await engine.request('document.importDocx.finish', { transferId, sha256 });
    } catch (error) {
      if (transferStarted) {
        await engine.request('document.importDocx.cancel', { transferId }).catch(() => {});
      }
      throw error;
    }
  });
});
ipcMain.handle('document-engine:export-docx', async (event, payload) => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid document engine request.');
  if (selectedProductId !== 'pages') throw new Error('The document engine is available only in Brightdesk Pages.');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || typeof payload.documentId !== 'string' || !/^pages-doc-[0-9]{6,}$/.test(payload.documentId)
      || typeof payload.title !== 'string' || !payload.title.trim() || payload.title.length > 256) {
    throw new Error('The WordCraft DOCX export request is invalid.');
  }
  const engine = getDocumentEngineProcess();
  if (!engine) throw new Error('The native document engine is disabled.');

  return runDocxExport(async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: cleanFileName(payload.title),
      filters: [{ name: 'DOCX document', extensions: ['docx'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    const filePath = ensureExtension(result.filePath, 'docx');

    await engine.start();
    const transferId = crypto.randomUUID();
    let transferStarted = false;
    try {
      const started = await engine.request('document.exportDocx.start', {
        documentId: payload.documentId,
        transferId
      });
      transferStarted = true;
      const totalBytes = started?.totalBytes;
      const expectedSha256 = started?.sha256;
      const chunkBytes = started?.chunkBytes;
      const chunkCount = started?.chunkCount;
      if (started?.accepted !== true
          || !Number.isSafeInteger(totalBytes) || totalBytes < 4 || totalBytes > MAX_DOCX_SOURCE_FILE_BYTES
          || typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(expectedSha256)
          || chunkBytes !== 256 * 1024
          || !Number.isSafeInteger(chunkCount) || chunkCount !== Math.ceil(totalBytes / chunkBytes)) {
        throw new Error('The WordCraft DOCX export returned invalid transfer metadata.');
      }

      async function* readDocxChunks() {
        for (let index = 0; index < chunkCount; index++) {
          const value = await engine.request('document.exportDocx.chunk', { transferId, index });
          if (!value || value.index !== index || typeof value.dataBase64 !== 'string'
              || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.dataBase64)) {
            throw new Error('The WordCraft DOCX export returned an invalid chunk.');
          }
          const bytes = Buffer.from(value.dataBase64, 'base64');
          const expectedChunkBytes = Math.min(chunkBytes, totalBytes - index * chunkBytes);
          if (bytes.length !== expectedChunkBytes || bytes.toString('base64') !== value.dataBase64) {
            throw new Error('The WordCraft DOCX export chunk failed its size or encoding check.');
          }
          yield bytes;
        }
      }

      const saved = await writeWordCraftDocxFromChunks(filePath, {
        expectedBytes: totalBytes,
        expectedSha256,
        chunks: readDocxChunks(),
        finalize: async () => {
          const finished = await engine.request('document.exportDocx.finish', { transferId, sha256: expectedSha256 });
          if (finished?.completed !== true || finished.sha256 !== expectedSha256 || finished.totalBytes !== totalBytes) {
            throw new Error('The WordCraft DOCX export could not be finalised.');
          }
          transferStarted = false;
        }
      });
      return saved;
    } catch (error) {
      if (transferStarted) {
        await engine.request('document.exportDocx.cancel', { transferId }).catch(() => {});
      }
      throw error;
    }
  });
});

// Dictation runs in its own process on this computer. It has no network access to use and keeps no sound.
const speechService = createSpeechService({
  fork: (script, args) => utilityProcess.fork(script, args, { serviceName: 'Brightdesk dictation' }),
  folders: [path.join(process.resourcesPath, 'speech-model'), path.join(__dirname, '..', 'release', 'speech-model')]
});
// Brightdesk Voice, the backup when the speech service above cannot start. Its host and dictation
// pack are in resources/native-host; a copy without them registers nothing.
const backupDictation = registerBackupDictation({
  ipcMain,
  resourcesPath: process.resourcesPath || path.join(__dirname, '..'),
  isTrustedSender: event => senderIsMainFrame(event) && selectedProductId === 'pages'
});
app.on('before-quit', () => { void backupDictation.dispose(); });
function requireSpeechSender(event) {
  if (!senderIsMainFrame(event) || selectedProductId !== 'pages') throw new Error('Invalid dictation request.');
}
ipcMain.handle('speech:start', (event, language) => { requireSpeechSender(event); return speechService.start(language); });
ipcMain.handle('speech:recognise', (event, samples) => { requireSpeechSender(event); return speechService.recognise(samples); });
ipcMain.handle('speech:stop', event => { requireSpeechSender(event); speechService.stop(); });
ipcMain.handle('speech:backup-available', event => { requireSpeechSender(event); return backupDictation.available; });
ipcMain.handle('speech:arm-microphone', async event => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid speech permission request.');
  if (selectedProductId !== 'pages') throw new Error('Microphone access is available only in Brightdesk Pages.');
  if (process.platform === 'darwin') await systemPreferences.askForMediaAccess('microphone');
  speechMicrophoneArmedUntil = Date.now() + 10_000;
  return { armed: true, expiresAt: speechMicrophoneArmedUntil };
});
ipcMain.handle('speech:disarm-microphone', event => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid speech permission request.');
  speechMicrophoneArmedUntil = 0;
  return { armed: false };
});


function languagePackDirectory() {
  return path.join(app.getPath('userData'), 'language-packs');
}

async function readBundledLanguagePack(code) {
  const metadata = getBuiltinLanguage(code);
  if (!metadata) throw new Error('That language is not in the protected Brightdesk language catalogue.');
  const source = path.join(__dirname, 'languages', metadata.file);
  const pack = validateLanguagePack(JSON.parse(await fs.readFile(source, 'utf8')));
  if (pack.code !== metadata.code) throw new Error('The bundled language pack does not match its protected catalogue entry.');
  return { pack, bytes: await fs.readFile(source) };
}

// The words of the Pages window. They come with the program, so an update can change them.
async function readWindowWords(code) {
  if (code === 'en-AU') return {};
  return validateWindowWords(JSON.parse(await fs.readFile(path.join(__dirname, 'window-words', getBuiltinLanguage(code).file), 'utf8')));
}

async function ensureLanguagePackDirectory() {
  const directory = languagePackDirectory();
  await fs.mkdir(directory, { recursive: true });
  const defaultPath = path.join(directory, 'en-AU.json');
  const { bytes } = await readBundledLanguagePack('en-AU');
  await keepOfficialLanguageCopy(defaultPath, bytes);
  await fs.chmod(defaultPath, 0o444).catch(() => {});
  return directory;
}

async function readInstalledLanguagePacks() {
  const directory = await ensureLanguagePackDirectory();
  const packs = [];
  for (const metadata of BUILTIN_LANGUAGES) {
    const filename = `${metadata.code}.json`;
    const target = path.join(directory, filename);
    try {
      await fs.access(target);
      const bundled = await readBundledLanguagePack(metadata.code);
      await keepOfficialLanguageCopy(target, bundled.bytes);
      packs.push(bundled.pack);
      await fs.chmod(target, 0o444).catch(() => {});
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn(`Skipping language pack ${metadata.code}: ${error.message}`);
    }
  }
  if (!packs.some(pack => pack.code === 'en-AU')) throw new Error('The protected default English language pack is missing or has been modified.');
  return packs;
}

ipcMain.handle('languages:list', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const packs = await readInstalledLanguagePacks();
  const installed = await Promise.all(packs.map(async pack => ({ ...pack, windowWords: await readWindowWords(pack.code) })));
  const builtIn = BUILTIN_LANGUAGES.map(({ code, name, nativeName, proofingCode, isDefault }) => ({ code, name, nativeName, proofingCode, isDefault }));
  return {
    available: builtIn,
    installed,
    spellCheckerLanguages: process.platform === 'darwin' ? [] : [...SPELLING_LANGUAGES],
    usesNativeMacSpellChecker: process.platform === 'darwin',
    // Read from this computer's own settings, so the first start can follow its language and region.
    computer: readComputerLanguages(app),
    catalogue: languageCatalogue()
  };
});

ipcMain.handle('languages:install', async (event, code) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const metadata = getBuiltinLanguage(code);
  if (!metadata) throw new Error('That language is not in the protected Brightdesk language catalogue.');
  const { pack, bytes } = await readBundledLanguagePack(code);
  const directory = await ensureLanguagePackDirectory();
  const destination = path.join(directory, `${pack.code}.json`);
  try {
    const existing = await fs.readFile(destination);
    const existingHash = crypto.createHash('sha256').update(existing).digest();
    const bundledHash = crypto.createHash('sha256').update(bytes).digest();
    if (!crypto.timingSafeEqual(existingHash, bundledHash)) throw new Error('An installed language pack has been modified. Brightdesk will not overwrite it. Reinstall the official Brightdesk Pages desktop installer to restore the protected resource.');
    return { ok: true, code: pack.code, alreadyInstalled: true };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await fs.writeFile(destination, bytes, { flag: 'wx', mode: 0o444 });
  await fs.chmod(destination, 0o444).catch(() => {});
  return { ok: true, code: pack.code };
});

ipcMain.handle('languages:set-proofing', async (event, code) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const packs = await readInstalledLanguagePacks();
  const pack = packs.find(item => item.code === code || (item.proofingCode && item.proofingCode === code));
  if (!pack) throw new Error('Install this language pack before selecting it for proofing.');
  // Pages checks English itself, the same way on every computer. Other languages are left to the computer.
  const spelling = spellingLanguageFor(pack.proofingCode || pack.code, app.getPreferredSystemLanguages());
  if (process.platform === 'darwin') return { ok: true, usesNativeMacSpellChecker: true, supported: true, spelling };
  const session = mainWindow.webContents.session;
  const language = spelling || pack.proofingCode || pack.code;
  // Windows has word lists of its own. Linux has none, and downloading them is blocked.
  const known = process.platform === 'win32' && (session.availableSpellCheckerLanguages || []).includes(language);
  session.setSpellCheckerLanguages(known ? [language] : []);
  if (!spelling && !known) return { ok: false, supported: false, spelling, available: [...SPELLING_LANGUAGES] };
  return { ok: true, supported: true, code: language, spelling };
});

ipcMain.handle('dictionaries:list', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  return dictionaryService.installed();
});

ipcMain.handle('dictionaries:catalog', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const [installed, catalogue] = await Promise.all([dictionaryService.installed(), Promise.resolve(dictionaryService.catalogue())]);
  const installedCodes = new Set(installed.map(item => item.locale.toLowerCase()));
  return catalogue.map(item => ({ ...item, installed: installedCodes.has(item.locale.toLowerCase()) }));
});


// Grammar is checked in its own process on this computer, so Pages keeps answering.
const grammarService = createGrammarService({
  fork: script => utilityProcess.fork(script, [], { serviceName: 'Brightdesk grammar' })
});
ipcMain.handle('words:grammar', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  return grammarService.check(payload?.paragraphs, String(payload?.locale || 'en-AU'));
});
ipcMain.handle('words:spelling', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  return grammarService.checkWords(payload?.words, String(payload?.locale || ''));
});
ipcMain.handle('words:synonyms', async (event, word) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  return findSynonyms(word);
});
ipcMain.handle('dictionaries:check', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!payload || typeof payload.locale !== 'string' || typeof payload.text !== 'string') throw new Error('A dictionary language and document text are required.');
  return dictionaryService.checkText(payload.locale, payload.text);
});

async function checkForUpdates({ quiet = false, force = false } = {}) {
  if (!updatePublishingConfigured) return { ok: false, message: 'Automatic updates will be available after the Brightdesk GitHub release repository is configured.' };
  if (!autoUpdater) return { ok: false, message: 'The update service is not configured for this build yet.' };
  const now = Date.now();
  if (updateCheckInProgress) return { ok: true, message: 'An update check is already running.' };
  if (!force && now - lastUpdateCheckAt < 5 * 60 * 1000) return { ok: true, message: 'The update service checked recently.' };
  updateCheckInProgress = true; lastUpdateCheckAt = now;
  try { await autoUpdater.checkForUpdates(); return { ok: true }; }
  catch (error) {
    if (!quiet) sendUpdateState({ status: 'error', message: error.message || 'Could not check for updates.' });
    return { ok: false, message: error.message || 'Could not check for updates.' };
  } finally { updateCheckInProgress = false; }
}
function initUpdater() {
  if (!app.isPackaged) return;
  if (!updatePublishingConfigured) {
    sendUpdateState({ status: 'unavailable', message: 'Automatic updates are not configured for this build yet.' });
    return;
  }
  if (process.platform === 'linux' && !process.env.APPIMAGE) {
    sendUpdateState({ status: 'external', message: 'For .deb installs, update Brightdesk with your Linux package manager or install the latest .deb.' });
    return;
  }
  try {
    ({ autoUpdater } = require('electron-updater'));
    Object.assign(autoUpdater, getUpdaterPreferences());

    autoUpdater.allowUnverifiedLinuxPackages = false;
    autoUpdater.on('checking-for-update', () => sendUpdateState({ status: 'checking', message: 'Checking for updates…' }));
    autoUpdater.on('update-available', info => sendUpdateState({ status: 'available', message: `Brightdesk ${info.version} is available. Download it when you are ready.` }));
    autoUpdater.on('update-not-available', () => sendUpdateState({ status: 'current', message: 'Brightdesk is up to date.' }));
    autoUpdater.on('download-progress', p => sendUpdateState({ status: 'downloading', message: `Downloading update: ${Math.round(p.percent)}%` }));
    autoUpdater.on('update-downloaded', info => sendUpdateState({ status: 'downloaded', message: `Brightdesk ${info.version} and its updated product features are ready. Restart to apply the update.` }));
    autoUpdater.on('error', err => sendUpdateState({ status: 'error', message: err.message || 'Update check failed.' }));
    /* The suite installer contains the product features. A suite release updates the desktop software and its changed components together. */
    setTimeout(() => checkForUpdates({ quiet: true, force: true }), 12000);
    setInterval(() => checkForUpdates({ quiet: true, force: true }), 6 * 60 * 60 * 1000);
  } catch (error) { sendUpdateState({ status: 'unavailable', message: 'Update service is not configured in this build.' }); }
}

ipcMain.handle('file:open', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Office files', extensions: selectedProductId === 'pages' ? [...PAGES_FILE_TYPES] : ['docx','xlsx','xlsm','csv','tsv','pptx','txt','md','html','bdesk'] }, { name: 'All files', extensions: ['*'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  return openChosen(result.filePaths[0]);
});
// Templates someone imports: checked, cleaned and kept in this product's user-data folder (see template-library.js).
require('./template-ipc').registerTemplateHandlers({
  ipcMain, dialog, shell,
  userData: () => app.getPath('userData'),
  families: ['word'],
  isMainSender: senderIsMain,
  getWindow: () => mainWindow,
  open: file => openChosen(file),
  preview: file => openOfficeFile(file, { product: 'pages' })
});
// The window is only told that a file is waiting. It cannot name a file itself.
ipcMain.handle('file:is-waiting', event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  return selectedProductId === 'pages' && waitingFile.isWaiting();
});
ipcMain.handle('file:open-waiting', event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const filePath = waitingFile.take();
  return filePath ? openChosen(filePath) : null;
});
ipcMain.handle('file:forget-waiting', event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  waitingFile.take();
});
// A file with a password stays chosen until the right password is given, or another file is opened.
let lockedFile = null;
async function openChosen(filePath, password) {
  lockedFile = null;
  try {
    return await openFromDisk(filePath, password);
  } catch (error) {
    if (!['NEEDS_PASSWORD', 'WRONG_PASSWORD'].includes(error.code)) throw error;
    lockedFile = filePath;
    return { locked: true, name: path.basename(filePath), wrong: error.code === 'WRONG_PASSWORD' };
  }
}
ipcMain.handle('file:unlock', (event, password) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!lockedFile) throw new Error('Choose the file again.');
  return openChosen(lockedFile, String(password ?? ''));
});
const readPassword = value => (typeof value === 'string' && value ? { password: value } : {});
async function openFromDisk(filePath, password) {
  const opened = await openOfficeFile(filePath, {
    product: selectedProductId,
    password,
    readDocxAnotherWay: (bytes, title) => {
      const engine = getDocumentEngineProcess();
      if (!engine) throw new Error('The document engine is not part of this build.');
      return runDocxImport(() => readDocxAsHtml(engine, bytes, title));
    },
    retainDocxPackage: bytes => {
      if (!docxPackageStore) throw new Error('Local DOCX package storage is not ready.');
      return docxPackageStore.store(bytes);
    },
    retainDocxModel: (sourceId, model) => {
      if (!docxPackageStore) throw new Error('Local DOCX package storage is not ready.');
      return docxPackageStore.storeModel(sourceId, model);
    }
  });
  return opened?.docs ? checkRetainedWord(opened) : opened;
}
ipcMain.handle('docx:read-source-model', async (event, sourceId) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (selectedProductId && selectedProductId !== 'pages') {
    throw new Error('Structured Word source models are available only in Brightdesk Pages.');
  }
  if (!docxPackageStore) throw new Error('Local DOCX package storage is not ready.');
  return docxPackageStore.readModel(sourceId);
});
ipcMain.handle('docx:bind-source-paragraphs', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (selectedProductId && selectedProductId !== 'pages') throw new Error('DOCX source mapping is available only in Brightdesk Pages.');
  if (!docxPackageStore) throw new Error('Local DOCX package storage is not ready.');
  if (!payload || typeof payload.sourceId !== 'string' || !Array.isArray(payload.projection)) {
    throw new Error('The DOCX source mapping request is invalid.');
  }
  const model = await docxPackageStore.readModel(payload.sourceId);
  return createDocxSourceParagraphBindings(model, payload.projection);
});
// The words a changed Word document had before, so the window can check that only words were changed.
ipcMain.handle('docx:original-words', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (selectedProductId && selectedProductId !== 'pages') throw new Error('DOCX source mapping is available only in Brightdesk Pages.');
  if (!docxPackageStore) throw new Error('Local DOCX package storage is not ready.');
  if (!payload || typeof payload.sourceId !== 'string') throw new Error('The DOCX source mapping request is invalid.');
  const { supported, edits, originals } = await buildDocxTextEdits(await docxPackageStore.read(payload.sourceId), payload.words);
  return supported && edits.length > 0 ? originals : null;
});
const PAGES_FORMATS = [
  { name: 'OpenDocument text', extensions: ['odt'] },
  { name: 'Rich Text', extensions: ['rtf'] },
  { name: 'Markdown', extensions: ['md'] },
  { name: 'LaTeX document', extensions: ['tex'] },
  { name: 'Plain text', extensions: ['txt'] }
];
ipcMain.handle('file:export', async (event, payload, password) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!payload || !['pages','sheets','slides','notes'].includes(payload.kind)) throw new Error('Unsupported export request.');
  const filters = {
    pages: [{ name: 'DOCX document', extensions: ['docx'] }, { name: 'HTML', extensions: ['html'] }],
    sheets: [{ name: 'XLSX workbook', extensions: ['xlsx'] }, { name: 'CSV', extensions: ['csv'] }],
    slides: [{ name: 'PPTX presentation', extensions: ['pptx'] }],
    notes: [{ name: 'Markdown', extensions: ['md'] }, { name: 'Text', extensions: ['txt'] }]
  }[payload.kind];
  // A format that was chosen by name is the only one the window offers.
  const chosen = payload.kind === 'pages' && PAGES_FORMATS.find(format => format.extensions[0] === payload.format);
  if (chosen) filters.splice(0, filters.length, chosen);
  if (password) filters.splice(1);
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(payload.title), filters });
  if (result.canceled || !result.filePath) return { canceled: true };
  let filePath = ensureExtension(result.filePath, filters[0]?.extensions?.[0]);
  if (password && path.extname(filePath).toLowerCase() !== '.docx') filePath += '.docx';
  if (chosen && path.extname(filePath).toLowerCase() !== `.${chosen.extensions[0]}`) filePath += `.${chosen.extensions[0]}`;
  let preservingOriginalDocx = payload.kind === 'pages' && path.extname(filePath).toLowerCase() === '.docx' && payload.docxSourceId && payload.docxSourceUnchanged === true;
  let applyingDocxTextTransaction = false;
  let exportPayload = payload;
  if (preservingOriginalDocx) {
    let sourceAvailable = false;
    try { sourceAvailable = Boolean(docxPackageStore && await docxPackageStore.has(payload.docxSourceId)); } catch {}
    if (!sourceAvailable) {
      preservingOriginalDocx = false;
      exportPayload = {
        ...payload,
        docxSourceUnchanged: false,
        importWarnings: [
          ...(Array.isArray(payload.importWarnings) ? payload.importWarnings : []),
          'The retained original DOCX package is not available or failed its integrity check. DOCX export must rebuild the file and may lose unsupported Word content.'
        ]
      };
    }
  }
  if (!preservingOriginalDocx && payload.kind === 'pages' && path.extname(filePath).toLowerCase() === '.docx' &&
      payload.docxSourceId && payload.docxSourceUnchanged === false && payload.docxSourceLayoutUnchanged === true &&
      (Array.isArray(payload.docxProjection) || Array.isArray(payload.docxWords))) {
    try {
      if (!docxPackageStore || typeof docxPackageStore.readModel !== 'function') throw new Error('The retained Word source model is unavailable.');
      let mapped;
      if (Array.isArray(payload.docxProjection)) {
        const sourceModel = await docxPackageStore.readModel(payload.docxSourceId);
        mapped = buildDocxTextEditsFromProjection(sourceModel, payload.docxProjection);
      } else {
        mapped = await buildDocxTextEdits(await docxPackageStore.read(payload.docxSourceId), payload.docxWords);
      }
      if (mapped.supported && mapped.edits.length > 0) {
        const { docxProjection, docxWords, ...withoutProjection } = payload;
        exportPayload = { ...withoutProjection, docxTextEdits: mapped.edits };
        applyingDocxTextTransaction = true;
      } else {
        const reason = mapped.reason || 'Pages could not identify a supported text-only edit in the current document.';
        exportPayload = {
          ...payload,
          importWarnings: [...(Array.isArray(payload.importWarnings) ? payload.importWarnings : []), reason]
        };
      }
    } catch {
      applyingDocxTextTransaction = false;
      exportPayload = {
        ...payload,
        importWarnings: [...(Array.isArray(payload.importWarnings) ? payload.importWarnings : []), 'The retained Word source model could not be verified for safe text-only editing.']
      };
    }
  }
  const lossWarning = preservingOriginalDocx || applyingDocxTextTransaction ? null : getDocxExportWarning(exportPayload, path.extname(filePath));
  if (lossWarning) {
    const confirmation = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      title: lossWarning.title,
      message: lossWarning.message,
      detail: lossWarning.detail,
      buttons: lossWarning.buttons,
      defaultId: lossWarning.defaultId,
      cancelId: lossWarning.cancelId,
      noLink: true
    });
    if (confirmation.response !== 1) return { canceled: true };
  }
  let exportResult;
  try {
    exportResult = await exportOfficeFile(exportPayload, filePath, { docxPackageStore, ...readPassword(password) });
  } catch (error) {
    if (!applyingDocxTextTransaction || error?.code !== 'DOCX_TEXT_TRANSACTION_REJECTED') throw error;
    const fallbackPayload = {
      ...payload,
      docxSourceUnchanged: false,
      importWarnings: [
        ...(Array.isArray(payload.importWarnings) ? payload.importWarnings : []),
        `The safe text-only DOCX transaction could not be applied: ${String(error.message || 'The source mapping was rejected.').slice(0, 500)}`
      ]
    };
    const fallbackWarning = getDocxExportWarning(fallbackPayload, path.extname(filePath));
    if (fallbackWarning) {
      const confirmation = await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: fallbackWarning.title,
        message: fallbackWarning.message,
        detail: fallbackWarning.detail,
        buttons: fallbackWarning.buttons,
        defaultId: fallbackWarning.defaultId,
        cancelId: fallbackWarning.cancelId,
        noLink: true
      });
      if (confirmation.response !== 1) return { canceled: true };
    }
    applyingDocxTextTransaction = false;
    exportResult = await exportOfficeFile(fallbackPayload, filePath, { docxPackageStore, ...readPassword(password) });
  }
  return { canceled: false, filePath, ...(exportResult?.preservedSourcePackage ? { preservedSourcePackage: true } : {}), ...(exportResult?.appliedDocxTextTransaction ? { appliedDocxTextTransaction: true, changedRunCount: exportResult.changedRunCount, changedParagraphCount: exportResult.changedParagraphCount } : {}) };
});
ipcMain.handle('project:save', async (event, project, password) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(project?.title || 'Brightdesk project') + '.bdesk', filters: [{ name: 'Brightdesk project', extensions: ['bdesk'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, 'bdesk');
  await exportOfficeFile({ project }, filePath, readPassword(password)); return { canceled: false, filePath };
});
ipcMain.handle('project:open', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Brightdesk project', extensions: ['bdesk'] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  return openChosen(result.filePaths[0]);
});
async function checkRetainedWord(project) {
  const pagesDocument = project?.docs?.pages;
  if (pagesDocument?.docxSourceId && docxPackageStore) {
    let sourceAvailable = false;
    try { sourceAvailable = await docxPackageStore.has(pagesDocument.docxSourceId); } catch {}
    if (!sourceAvailable) {
      delete pagesDocument.docxSourceId;
      delete pagesDocument.docxSourceFingerprint;
      delete pagesDocument.docxSourceLayoutFingerprint;
      const warnings = Array.isArray(pagesDocument.importWarnings) ? pagesDocument.importWarnings : [];
      warnings.push('The original DOCX package copy is not available in this Brightdesk installation. DOCX export will use conversion and may lose unsupported Word content.');
      pagesDocument.importWarnings = [...new Set(warnings)].slice(0, 20);
    }
  }
  return project;
}
ipcMain.handle('file:pdf', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(payload?.title || 'Brightdesk document') + '.pdf', filters: [{ name: 'PDF document', extensions: ['pdf'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, 'pdf');
  const requestedPageSize = pageSizeOf(['A4', 'Letter', 'Legal', 'DL', 'C6', 'C5', 'Com10'].includes(payload?.pageSize) ? payload.pageSize : 'A4', 1 / 25.4);
  const pdf = await mainWindow.webContents.printToPDF({
    printBackground: true,
    pageSize: requestedPageSize,
    landscape: payload?.landscape === true,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    // A document with both upright and turned pages tells the size of each page itself.
    preferCSSPageSize: payload?.mixedPages === true
  });
  await writeFileSafely(filePath, pdf); lastPdfPath = filePath; return { canceled: false, filePath };
});
ipcMain.handle('recovery:list', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recoveryService) throw new Error('Document recovery is not ready.');
  return recoveryService.listSnapshots();
});
ipcMain.handle('recovery:save', async (event, snapshot) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recoveryService) throw new Error('Document recovery is not ready.');
  return recoveryService.saveSnapshot(snapshot);
});
ipcMain.handle('recovery:read', async (event, id) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recoveryService) throw new Error('Document recovery is not ready.');
  return recoveryService.readSnapshot(id);
});
ipcMain.handle('recovery:delete', async (event, id) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recoveryService) throw new Error('Document recovery is not ready.');
  return recoveryService.deleteSnapshot(id);
});

ipcMain.handle('updates:check', async event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); return checkForUpdates({ force: true }); });
ipcMain.handle('updates:download', async event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); if (!autoUpdater) return { ok: false }; await autoUpdater.downloadUpdate(); return { ok: true }; });
ipcMain.handle('updates:install', async event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); if (!autoUpdater) return { ok: false }; autoUpdater.quitAndInstall(); return { ok: true }; });

app.whenReady().then(async () => { if (!isOnlyCopy) return; app.setName(packageConfig.productName || 'Brightdesk'); docxPackageStore = new DocxPackageStore(app.getPath('userData')); pagesWordcraftModelStore = new PagesWordcraftModelStore(app.getPath('userData')); dictionaryService = new DictionaryService(app.getPath('userData')); recoveryService = new RecoveryService(app.getPath('userData'));
  voiceManagerHost = createVoiceManagerHost({
    electron: require('electron'),
    productName: 'Brightdesk Pages',
    getMainWindow: () => mainWindow
  }); Menu.setApplicationMenu(null); termsAccepted = !shouldRequireFirstLaunchTerms({ platform: process.platform, isPackaged: app.isPackaged }) || await hasCurrentTermsAcceptance(); if (termsAccepted) { createWindow(); initUpdater(); } else { createAgreementWindow(); } app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) { if (termsAccepted) createWindow(); else createAgreementWindow(); } }); });
app.on('before-quit', () => { void voiceManagerHost?.dispose(); });
app.on('before-quit', () => { documentEngineProcess?.close(); });
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
