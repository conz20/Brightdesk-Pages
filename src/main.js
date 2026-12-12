const { app, BrowserWindow, Menu, ipcMain, dialog } = require('electron');
const packageConfig = require('../package.json');
const { canGrantSpeechMediaPermission, canCheckSpeechMediaPermission } = require('./speech-permissions');
const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const { openOfficeFile, exportOfficeFile, cleanFileName, ensureExtension } = require('./file-service');
const { BUILTIN_LANGUAGES, validateLanguagePack, getBuiltinLanguage } = require('./language-service');
const { DictionaryService } = require('./dictionary-service');
const { PRODUCT_SLUGS, createDesktopDownload } = require('./desktop-downloads');
const { restrictProjectToStandalonePages } = require('./project-open-policy');
const { normalisePagesOpenPath, extractPagesOpenPaths } = require('./document-open');
const { getAppImageIntegrationStatus, integrateAppImage, removeAppImageIntegration } = require('./linux-appimage-integration');
const { getUpdaterPreferences } = require('./update-policy');
const { RecoveryService } = require('./recovery-service');
const { RecentDocumentsService } = require('./recent-documents');
const { DocxPackageStore } = require('./docx-package-store');
const { getDocxExportWarning } = require('./docx-export-policy');
const { normalisePrintOptions, PAPER_SIZES, derivePrinterCapabilitySummary, getDirectPrintCapabilityBlockers } = require('./pages-print');
const { queryNativePrinterCapabilities } = require('./native-printer-capability-provider');
const { createDocxSourceParagraphBindings, buildDocxTextEditsFromProjection } = require('./docx-edit-map');
let mainWindow;
let agreementWindow;
let mainWindowReady = false;
let startupReady = false;
let canStartApplication = true;
let termsAccepted = false;
let autoUpdater;
const updatePublishingConfigured = Array.isArray(packageConfig.build?.publish) && packageConfig.build.publish.some(item => item?.provider === 'github' && item?.owner && item.owner !== 'YOUR_GITHUB_ACCOUNT');
let updateCheckInProgress = false;
let lastUpdateCheckAt = 0;
let dictionaryService;
let recoveryService;
let recentDocumentsService;
let docxPackageStore;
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

let pendingPagesOpenPaths = selectedProductId === 'pages'
  ? extractPagesOpenPaths(process.argv.slice(1))
  : [];
const pendingPagesOpenPathSet = new Set(pendingPagesOpenPaths);

function flushPendingPagesOpenPaths() {
  if (
    selectedProductId !== 'pages' ||
    !mainWindowReady ||
    !mainWindow ||
    mainWindow.isDestroyed() ||
    mainWindow.webContents.isDestroyed()
  ) return;

  const queued = pendingPagesOpenPaths;
  pendingPagesOpenPaths = [];
  for (const filePath of queued) {
    pendingPagesOpenPathSet.delete(filePath);
    mainWindow.webContents.send('file:open-request', filePath);
  }
}

function queuePagesOpenPath(candidate, workingDirectory = process.cwd()) {
  if (selectedProductId !== 'pages') return;
  const filePath = normalisePagesOpenPath(candidate, workingDirectory);
  if (!filePath || pendingPagesOpenPathSet.has(filePath) || pendingPagesOpenPaths.length >= 16) return;
  pendingPagesOpenPaths.push(filePath);
  pendingPagesOpenPathSet.add(filePath);
  flushPendingPagesOpenPaths();
}

function focusMainWindow() {
  if (!startupReady) return;
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
    return;
  }
  if (agreementWindow && !agreementWindow.isDestroyed()) {
    if (agreementWindow.isMinimized()) agreementWindow.restore();
    if (!agreementWindow.isVisible()) agreementWindow.show();
    agreementWindow.focus();
    return;
  }
  if (termsAccepted) createWindow();
  else createAgreementWindow();
}

if (selectedProductId === 'pages') {
  // Register before app readiness so Finder can deliver files during a cold launch.
  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    queuePagesOpenPath(filePath);
    focusMainWindow();
  });

  if (!app.requestSingleInstanceLock()) {
    canStartApplication = false;
    app.quit();
  } else {
    app.on('second-instance', (_event, commandLine, workingDirectory) => {
      for (const filePath of extractPagesOpenPaths(commandLine, workingDirectory)) {
        queuePagesOpenPath(filePath, workingDirectory);
      }
      focusMainWindow();
    });
  }
}

function sendUpdateState(state) { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('updates:state', state); }
function createWindow() {
  mainWindowReady = false;
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 980, minHeight: 680,
    title: selectedProductId ? `Brightdesk ${productNames[selectedProductId]}` : 'Brightdesk', backgroundColor: '#f5f6fa',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, additionalArguments: selectedProductId ? [`--brightdesk-app=${selectedProductId}`] : [] }
  });
  mainWindow.webContents.once('did-finish-load', () => {
    mainWindowReady = true;
    flushPendingPagesOpenPaths();
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', event => event.preventDefault());
  installSpeechPermissionHandlers();
  mainWindow.on('closed', () => {
    speechMicrophoneArmedUntil = 0;
    mainWindowReady = false;
    mainWindow = null;
  });
  mainWindow.on('focus', () => { if (autoUpdater) checkForUpdates({ quiet: true }); });
}
function senderIsMain(event) { return mainWindow && event.sender === mainWindow.webContents; }

async function readNativePrinterCapabilities(printers) {
  if (process.platform === 'linux') return new Map();
  try {
    return await queryNativePrinterCapabilities(
      printers.map(printer => printer.name),
      process.platform,
      {
        isPackaged: app.isPackaged,
        resourcesPath: process.resourcesPath,
        sourceRoot: path.resolve(__dirname, '..')
      }
    );
  } catch {
    return new Map();
  }
}

function getPrinterCapabilitySummary(printer, nativeCapabilities) {
  if (process.platform === 'linux') {
    return derivePrinterCapabilitySummary(printer?.options, process.platform);
  }
  const evidence = nativeCapabilities?.get(printer?.name);
  return derivePrinterCapabilitySummary(evidence?.options, process.platform, evidence?.source || null);
}


async function rememberRecentDocument(filePath) {
  if (!recentDocumentsService) return;
  try { await recentDocumentsService.addRecent(filePath); }
  catch { console.warn('Recent document history could not be updated.'); }
}

async function openLocalOfficeDocument(filePath) {
  const resolvedFilePath = selectedProductId === 'pages'
    ? normalisePagesOpenPath(filePath)
    : path.resolve(filePath);
  if (!resolvedFilePath) {
    throw new Error('Pages can open DOCX, TXT, Markdown, HTML and Brightdesk project files only.');
  }
  const imported = await openOfficeFile(resolvedFilePath, {
    productId: selectedProductId,
    retainDocxPackage: bytes => {
      if (!docxPackageStore) throw new Error('Local DOCX package storage is not ready.');
      return docxPackageStore.store(bytes);
    },
    retainDocxModel: (sourceId, model) => {
      if (!docxPackageStore) throw new Error('Local DOCX package storage is not ready.');
      return docxPackageStore.storeModel(sourceId, model);
    }
  });
  const document = path.extname(resolvedFilePath).toLowerCase() === '.bdesk'
    ? restrictProjectToStandalonePages(imported, selectedProductId)
    : imported;
  if (document?.kind === 'pages' || document?.docs?.pages) await rememberRecentDocument(resolvedFilePath);
  return document;
}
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
ipcMain.handle('app:version', event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); return app.getVersion(); });

function assertPagesLinuxIntegrationRequest(event) {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (selectedProductId !== 'pages' || process.platform !== 'linux') {
    throw new Error('AppImage desktop integration is available only in standalone Brightdesk Pages on Linux.');
  }
}

ipcMain.handle('appimage:integration-status', async event => {
  assertPagesLinuxIntegrationRequest(event);
  return getAppImageIntegrationStatus({
    appImagePath: process.env.APPIMAGE,
    homeDir: app.getPath('home')
  });
});

ipcMain.handle('appimage:integrate', async event => {
  assertPagesLinuxIntegrationRequest(event);
  const iconSvg = await fs.readFile(path.join(__dirname, 'assets', 'icons', 'pages.svg'), 'utf8');
  return integrateAppImage({
    appImagePath: process.env.APPIMAGE,
    homeDir: app.getPath('home'),
    iconSvg
  });
});

ipcMain.handle('appimage:remove', async event => {
  assertPagesLinuxIntegrationRequest(event);
  return removeAppImageIntegration({ homeDir: app.getPath('home') });
});

ipcMain.handle('speech:arm-microphone', event => {
  if (!senderIsMainFrame(event)) throw new Error('Invalid speech permission request.');
  if (selectedProductId !== 'pages') throw new Error('Microphone access is available only in Brightdesk Pages.');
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

async function ensureLanguagePackDirectory() {
  const directory = languagePackDirectory();
  await fs.mkdir(directory, { recursive: true });
  const defaultPath = path.join(directory, 'en-AU.json');
  const { pack, bytes } = await readBundledLanguagePack('en-AU');
  try {
    const existing = await fs.readFile(defaultPath);
    if (!crypto.timingSafeEqual(crypto.createHash('sha256').update(existing).digest(), crypto.createHash('sha256').update(bytes).digest())) {
      throw new Error('The installed default language pack has been changed. Brightdesk will not replace or accept modified language resources. Reinstall the official Brightdesk Pages desktop installer to restore it.');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await fs.writeFile(defaultPath, bytes, { flag: 'wx', mode: 0o444 });
  }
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
      const [installedBytes, bundled] = await Promise.all([fs.readFile(target), readBundledLanguagePack(metadata.code)]);
      const actualHash = crypto.createHash('sha256').update(installedBytes).digest();
      const bundledHash = crypto.createHash('sha256').update(bundled.bytes).digest();
      if (!crypto.timingSafeEqual(actualHash, bundledHash)) {
        console.warn(`Ignoring modified language pack ${metadata.code}; only unmodified Brightdesk catalogue resources are accepted.`);
        continue;
      }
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
  const installed = await readInstalledLanguagePacks();
  const builtIn = BUILTIN_LANGUAGES.map(({ code, name, nativeName, proofingCode, isDefault }) => ({ code, name, nativeName, proofingCode, isDefault }));
  const session = mainWindow.webContents.session;
  return {
    available: builtIn,
    installed,
    spellCheckerLanguages: process.platform === 'darwin' ? [] : (session.availableSpellCheckerLanguages || []),
    usesNativeMacSpellChecker: process.platform === 'darwin'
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
  if (process.platform === 'darwin') return { ok: true, usesNativeMacSpellChecker: true, supported: true };
  const session = mainWindow.webContents.session;
  const proofingCode = pack.proofingCode || pack.code;
  const available = session.availableSpellCheckerLanguages || [];
  if (!available.includes(proofingCode)) return { ok: false, supported: false, available };
  session.setSpellCheckerLanguages([proofingCode]);
  return { ok: true, supported: true, code: proofingCode };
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
  const fileExtensions = selectedProductId === 'pages'
    ? ['docx', 'txt', 'md', 'html', 'bdesk']
    : ['docx','xlsx','xlsm','csv','tsv','pptx','txt','md','html','bdesk'];
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: selectedProductId === 'pages' ? 'Pages documents' : 'Office files', extensions: fileExtensions }, { name: 'All files', extensions: ['*'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  return openLocalOfficeDocument(result.filePaths[0]);
});
ipcMain.handle('file:open-path', async (event, filePath) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (selectedProductId !== 'pages') throw new Error('Operating-system document opening is available only in standalone Brightdesk Pages.');
  return openLocalOfficeDocument(filePath);
});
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
ipcMain.handle('file:export', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!payload || !['pages','sheets','slides','notes'].includes(payload.kind)) throw new Error('Unsupported export request.');
  const filters = {
    pages: [{ name: 'DOCX document', extensions: ['docx'] }, { name: 'HTML', extensions: ['html'] }],
    sheets: [{ name: 'XLSX workbook', extensions: ['xlsx'] }, { name: 'CSV', extensions: ['csv'] }],
    slides: [{ name: 'PPTX presentation', extensions: ['pptx'] }],
    notes: [{ name: 'Markdown', extensions: ['md'] }, { name: 'Text', extensions: ['txt'] }]
  }[payload.kind];
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(payload.title), filters });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, filters[0]?.extensions?.[0]);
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
      Array.isArray(payload.docxProjection)) {
    try {
      if (!docxPackageStore || typeof docxPackageStore.readModel !== 'function') throw new Error('The retained Word source model is unavailable.');
      const sourceModel = await docxPackageStore.readModel(payload.docxSourceId);
      const mapped = buildDocxTextEditsFromProjection(sourceModel, payload.docxProjection);
      if (mapped.supported && mapped.edits.length > 0) {
        const { docxProjection, ...withoutProjection } = payload;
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
    exportResult = await exportOfficeFile(exportPayload, filePath, { docxPackageStore });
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
    exportResult = await exportOfficeFile(fallbackPayload, filePath, { docxPackageStore });
  }
  if (payload.kind === 'pages') await rememberRecentDocument(filePath);
  return { canceled: false, filePath, ...(exportResult?.preservedSourcePackage ? { preservedSourcePackage: true } : {}), ...(exportResult?.appliedDocxTextTransaction ? { appliedDocxTextTransaction: true, changedRunCount: exportResult.changedRunCount, changedParagraphCount: exportResult.changedParagraphCount } : {}) };
});
ipcMain.handle('project:save', async (event, project) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(project?.title || 'Brightdesk project') + '.bdesk', filters: [{ name: 'Brightdesk project', extensions: ['bdesk'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, 'bdesk');
  await exportOfficeFile({ project }, filePath);
  if (project?.docs?.pages && typeof project.docs.pages === 'object') await rememberRecentDocument(filePath);
  return { canceled: false, filePath };
});
ipcMain.handle('project:open', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Brightdesk project', extensions: ['bdesk'] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  const project = await openLocalOfficeDocument(result.filePaths[0]);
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
});
ipcMain.handle('printers:list', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const printers = await mainWindow.webContents.getPrintersAsync();
  const nativeCapabilities = await readNativePrinterCapabilities(printers);
  return printers.map(printer => ({
    name: String(printer.name || '').slice(0, 256),
    displayName: String(printer.displayName || printer.name || 'Printer').slice(0, 256),
    isDefault: printer.isDefault === true,
    status: Number.isFinite(printer.status) ? printer.status : null,
    capabilities: getPrinterCapabilitySummary(printer, nativeCapabilities)
  })).filter(printer => printer.name);
});
ipcMain.handle('file:print', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!Number.isInteger(payload?.pageCount) || payload.pageCount < 1 || payload.pageCount > 100000) {
    throw new RangeError('The document page count is invalid.');
  }
  const printers = await mainWindow.webContents.getPrintersAsync();
  const options = normalisePrintOptions(payload, payload.pageCount, printers.map(printer => printer.name));
  const selectedPrinter = printers.find(printer => printer.name === payload.deviceName);
  const nativeCapabilities = selectedPrinter && process.platform !== 'linux'
    ? await readNativePrinterCapabilities([selectedPrinter])
    : new Map();
  const capabilities = getPrinterCapabilitySummary(selectedPrinter, nativeCapabilities);
  const blockers = getDirectPrintCapabilityBlockers(payload, capabilities);
  if (blockers.length) {
    throw new Error(`Direct printing cannot confirm support for ${blockers.join(', ')} on this printer. Use More printer options to continue in the operating system's print dialog.`);
  }
  return new Promise(resolve => {
    try {
      mainWindow.webContents.print(options, (success, failureReason) => {
        resolve({
          success: success === true,
          failureReason: success === true ? null : String(failureReason || 'Print job failed').slice(0, 300)
        });
      });
    } catch (error) {
      resolve({ success: false, failureReason: String(error?.message || 'Print job failed').slice(0, 300) });
    }
  });
});
ipcMain.handle('file:print-dialog', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const pageSize = PAPER_SIZES.has(payload?.pageSize) ? payload.pageSize : 'A4';
  const options = {
    silent: false,
    printBackground: payload?.printBackground === true,
    landscape: payload?.landscape === true,
    pageSize,
    margins: { marginType: 'none' }
  };
  if (typeof payload?.color === 'boolean') options.color = payload.color;
  return new Promise(resolve => {
    try {
      mainWindow.webContents.print(options, (success, failureReason) => {
        resolve({
          success: success === true,
          failureReason: success === true ? null : String(failureReason || 'Print job failed').slice(0, 300)
        });
      });
    } catch (error) {
      resolve({ success: false, failureReason: String(error?.message || 'Print dialog failed').slice(0, 300) });
    }
  });
});

ipcMain.handle('file:pdf', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(payload?.title || 'Brightdesk document') + '.pdf', filters: [{ name: 'PDF document', extensions: ['pdf'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, 'pdf');
  const requestedPageSize = ['A4', 'Letter', 'Legal'].includes(payload?.pageSize) ? payload.pageSize : 'A4';
  const pdf = await mainWindow.webContents.printToPDF({
    printBackground: true,
    pageSize: requestedPageSize,
    landscape: payload?.landscape === true,
    margins: { top: 0, bottom: 0, left: 0, right: 0 }
  });
  await fs.writeFile(filePath, pdf); return { canceled: false, filePath };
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

ipcMain.handle('file:pdf', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(payload?.title || 'Brightdesk document') + '.pdf', filters: [{ name: 'PDF document', extensions: ['pdf'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, 'pdf');
  const requestedPageSize = ['A4', 'Letter', 'Legal'].includes(payload?.pageSize) ? payload.pageSize : 'A4';
  const pdf = await mainWindow.webContents.printToPDF({
    printBackground: true,
    pageSize: requestedPageSize,
    landscape: payload?.landscape === true,
    margins: { top: 0, bottom: 0, left: 0, right: 0 }
  });
  await fs.writeFile(filePath, pdf); return { canceled: false, filePath };
});
ipcMain.handle('recent-documents:list', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recentDocumentsService) throw new Error('Recent document history is not ready.');
  return recentDocumentsService.listRecent();
});
ipcMain.handle('recent-documents:open', async (event, id) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recentDocumentsService) throw new Error('Recent document history is not ready.');
  const filePath = await recentDocumentsService.resolvePath(id);
  if (!filePath) throw new Error('This recent document is no longer available at its saved location.');
  return openLocalOfficeDocument(filePath);
});
ipcMain.handle('recent-documents:pin', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recentDocumentsService) throw new Error('Recent document history is not ready.');
  return recentDocumentsService.setPinned(payload?.id, payload?.pinned);
});
ipcMain.handle('recent-documents:remove', async (event, id) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recentDocumentsService) throw new Error('Recent document history is not ready.');
  return recentDocumentsService.removeRecent(id);
});
ipcMain.handle('recent-documents:clear', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!recentDocumentsService) throw new Error('Recent document history is not ready.');
  return recentDocumentsService.clearRecent();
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

if (canStartApplication) {
  app.whenReady().then(async () => {
    app.setName(packageConfig.productName || 'Brightdesk');
    docxPackageStore = new DocxPackageStore(app.getPath('userData'));
    dictionaryService = new DictionaryService(app.getPath('userData'));
    recoveryService = new RecoveryService(app.getPath('userData'));
    recentDocumentsService = new RecentDocumentsService(app.getPath('userData'));
    Menu.setApplicationMenu(null);
    termsAccepted = await hasCurrentTermsAcceptance();
    if (termsAccepted) { createWindow(); initUpdater(); }
    else createAgreementWindow();
    startupReady = true;
    focusMainWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        if (termsAccepted) createWindow();
        else createAgreementWindow();
      }
    });
  });
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
