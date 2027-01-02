const { contextBridge, ipcRenderer } = require('electron');

// The built-in checker marks wrong words itself. For the languages of src/own-spelling.js this asks that module.
// A checker set here stays until the window closes, so afterwards it passes the words on to the built-in one.
const { ipcRenderer: spellingBridge, webFrame } = require('electron');
let ownSpelling = null;
let passesWordsOn = false;
const followOwnSpelling = () => spellingBridge.on('spelling:own', (_event, language, builtIn) => {
  ownSpelling = language;
  if (!language && !passesWordsOn) return;
  passesWordsOn = true;
  webFrame.setSpellCheckProvider(language || builtIn, {
    spellCheck(words, done) {
      if (ownSpelling) spellingBridge.invoke('spelling:own-check', words).then(done, () => done([]));
      else done(words.filter(word => webFrame.isWordMisspelled(word)));
    }
  });
});
// The built-in checker gives no corrections of its own for words that were passed on, so they are asked for.
const withCorrections = place =>
  passesWordsOn && !ownSpelling && place.word && !place.fixes.length ? { ...place, fixes: webFrame.getWordSuggestions(place.word).slice(0, 5) } : place;

const launchArgument = process.argv.find(argument => argument.startsWith('--brightdesk-app='));
const launchAppId = launchArgument ? launchArgument.slice('--brightdesk-app='.length) : null;
const supportedApps = new Set(['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']);

contextBridge.exposeInMainWorld('brightdesk', {
  launchAppId: supportedApps.has(launchAppId) ? launchAppId : null,
  platform: process.platform,
  version: process.env.npm_package_version || '0.1.0',
  getVersion: () => ipcRenderer.invoke('app:version'),
  openVoiceConversion: () => ipcRenderer.invoke('brightdesk:voice-conversion:open-manager'),
  getDocumentEngineCapabilities: () => ipcRenderer.invoke('document-engine:capabilities'),
  createNativeDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.create', payload),
  openNativeDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.open', payload),
  snapshotNativeDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.snapshot', payload),
  layoutNativeDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.layout', payload),
  renderNativeDocumentPage: payload => ipcRenderer.invoke('document-engine:request', 'document.render', payload),
  replaceNativeDocumentText: payload => ipcRenderer.invoke('document-engine:request', 'document.replaceText', payload),
  undoNativeDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.undo', payload),
  redoNativeDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.redo', payload),
  closeNativeDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.close', payload),
  importNativeDocxDocument: payload => ipcRenderer.invoke('document-engine:import-docx', payload),
  importNativeHtmlDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.importHtml', payload),
  exportNativeHtmlDocument: payload => ipcRenderer.invoke('document-engine:request', 'document.exportHtml', payload),
  exportNativeDocxDocument: payload => ipcRenderer.invoke('document-engine:export-docx', payload),
  readCachedWordCraftModel: payload => ipcRenderer.invoke('pages:wordcraft-model:read', payload),
  writeCachedWordCraftModel: payload => ipcRenderer.invoke('pages:wordcraft-model:write', payload),
  removeCachedWordCraftModel: payload => ipcRenderer.invoke('pages:wordcraft-model:remove', payload),
  armSpeechMicrophone: () => {
    if (typeof window === 'undefined' || window.navigator?.userActivation?.isActive !== true) {
      return Promise.reject(new Error('Start dictation from a direct user action.'));
    }
    return ipcRenderer.invoke('speech:arm-microphone');
  },
  disarmSpeechMicrophone: () => ipcRenderer.invoke('speech:disarm-microphone'),
  startSpeech: language => ipcRenderer.invoke('speech:start', language),
  recogniseSpeech: samples => ipcRenderer.invoke('speech:recognise', samples),
  stopSpeech: () => ipcRenderer.invoke('speech:stop'),
  speechBackup: {
    available: () => ipcRenderer.invoke('speech:backup-available'),
    start: () => ipcRenderer.invoke('brightdesk:dictation:v1:start', { languageTag: 'en', device: { kind: 'system-default' } }),
    stop: sessionId => ipcRenderer.invoke('brightdesk:dictation:v1:stop', { sessionId }),
    onEvent: listener => {
      const forward = (_event, value) => listener(value);
      ipcRenderer.on('brightdesk:dictation:v1:event', forward);
      return () => ipcRenderer.removeListener('brightdesk:dictation:v1:event', forward);
    }
  },
  composeEmail: message => ipcRenderer.invoke('email:compose', message),
  useClipboard: command => ipcRenderer.invoke('window:clipboard', command),
  listPrinters: () => ipcRenderer.invoke('print:printers'),
  printerAbilities: name => ipcRenderer.invoke('print:abilities', name),
  addPrinter: () => ipcRenderer.invoke('print:add-printer'),
  printInReverse: on => ipcRenderer.invoke('print:reverse', on === true),
  printPreview: choices => ipcRenderer.invoke('print:preview', choices),
  printDocument: (choices, pages, count) => ipcRenderer.invoke('print:send', choices, pages, count),
  printWithSystem: (choices, pages, count) => ipcRenderer.invoke('print:system', choices, pages, count),
  savePrintedPdf: (choices, pages, count, title) => ipcRenderer.invoke('print:save-pdf', choices, pages, count, title),
  setTitleBarDark: dark => ipcRenderer.invoke('window:title-bar-dark', dark === true),
  setUnsavedChanges: unsaved => ipcRenderer.invoke('window:unsaved', unsaved === true),
  onFinishClose: finish => ipcRenderer.on('window:finish-close', async (_event, choice) => {
    let ready = false;
    try { ready = await finish(choice) === true; } catch (error) { console.error('The document could not be saved before closing.', error); }
    await ipcRenderer.invoke('window:close-ready', ready);
  }),
  openFile: () => ipcRenderer.invoke('file:open'),
  // Imported templates. The window refers to them only by id; it never sees where they are kept.
  templates: Object.freeze({
    list: () => ipcRenderer.invoke('templates:list'),
    import: () => ipcRenderer.invoke('templates:import'),
    open: id => ipcRenderer.invoke('templates:open', String(id)),
    preview: id => ipcRenderer.invoke('templates:preview', String(id)),
    rename: (id, name) => ipcRenderer.invoke('templates:rename', String(id), String(name)),
    remove: id => ipcRenderer.invoke('templates:remove', String(id)),
    findOnline: () => ipcRenderer.invoke('templates:find-online')
  }),
  onFileWaiting: tell => ipcRenderer.on('file:waiting', () => tell()),
  isFileWaiting: () => ipcRenderer.invoke('file:is-waiting'),
  openWaitingFile: () => ipcRenderer.invoke('file:open-waiting'),
  forgetWaitingFile: () => ipcRenderer.invoke('file:forget-waiting'),
  unlockFile: password => ipcRenderer.invoke('file:unlock', password),
  readDocxSourceModel: (sourceId) => ipcRenderer.invoke('docx:read-source-model', sourceId),
  originalDocxWords: (sourceId, words) => ipcRenderer.invoke('docx:original-words', { sourceId, words }),
  bindDocxSourceParagraphs: (sourceId, projection) => ipcRenderer.invoke('docx:bind-source-paragraphs', { sourceId, projection }),
  exportFile: (payload, password) => ipcRenderer.invoke('file:export', payload, password),
  saveProject: (project, password) => ipcRenderer.invoke('project:save', project, password),
  loadProject: () => ipcRenderer.invoke('project:open'),
  exportPdf: (payload) => ipcRenderer.invoke('file:pdf', payload),
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  downloadUpdate: () => ipcRenderer.invoke('updates:download'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  onUpdateState: (callback) => ipcRenderer.on('updates:state', (_event, value) => callback(value)),
  listLanguagePacks: () => ipcRenderer.invoke('languages:list'),
  installLanguagePack: (code) => ipcRenderer.invoke('languages:install', code),
  setProofingLanguage: (code) => ipcRenderer.invoke('languages:set-proofing', code),
  listDictionaries: () => ipcRenderer.invoke('dictionaries:list'),
  listDictionaryCatalogue: () => ipcRenderer.invoke('dictionaries:catalog'),
  // The words that are wrong, with corrections, worked out on this computer.
  checkWords: payload => ipcRenderer.invoke('words:spelling', payload),
  onSpellingMenu: callback => { followOwnSpelling(); ipcRenderer.on('spelling:menu', (_event, place) => callback(withCorrections(place))); },
  checkGrammar: payload => ipcRenderer.invoke('words:grammar', payload),
  findSynonyms: word => ipcRenderer.invoke('words:synonyms', word),
  checkSpelling: (payload) => ipcRenderer.invoke('dictionaries:check', payload),
  listRecoveries: () => ipcRenderer.invoke('recovery:list'),
  saveRecovery: (snapshot) => ipcRenderer.invoke('recovery:save', snapshot),
  readRecovery: (id) => ipcRenderer.invoke('recovery:read', id),
  deleteRecovery: (id) => ipcRenderer.invoke('recovery:delete', id)
});
