const { contextBridge, ipcRenderer } = require('electron');

const launchArgument = process.argv.find(argument => argument.startsWith('--brightdesk-app='));
const launchAppId = launchArgument ? launchArgument.slice('--brightdesk-app='.length) : null;
const supportedApps = new Set(['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']);

contextBridge.exposeInMainWorld('brightdesk', {
  launchAppId: supportedApps.has(launchAppId) ? launchAppId : null,
  openVoiceConversionManager: () => {
    if (typeof window === 'undefined' || window.navigator?.userActivation?.isActive !== true) {
      return Promise.reject(new Error('Open voice conversion from a direct user action.'));
    }
    return ipcRenderer.invoke('brightdesk:voice-conversion:open-manager');
  },
  platform: process.platform,
  version: process.env.npm_package_version || '0.1.0',
  getVersion: () => ipcRenderer.invoke('app:version'),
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
  startSpeech: () => ipcRenderer.invoke('speech:start'),
  recogniseSpeech: samples => ipcRenderer.invoke('speech:recognise', samples),
  stopSpeech: () => ipcRenderer.invoke('speech:stop'),
  composeEmail: message => ipcRenderer.invoke('email:compose', message),
  useClipboard: command => ipcRenderer.invoke('window:clipboard', command),
  listPrinters: () => ipcRenderer.invoke('print:printers'),
  printPreview: choices => ipcRenderer.invoke('print:preview', choices),
  printDocument: (choices, pages, count) => ipcRenderer.invoke('print:send', choices, pages, count),
  printWithSystem: choices => ipcRenderer.invoke('print:system', choices),
  savePrintedPdf: (choices, pages, count, title) => ipcRenderer.invoke('print:save-pdf', choices, pages, count, title),
  setTitleBarDark: dark => ipcRenderer.invoke('window:title-bar-dark', dark === true),
  setUnsavedChanges: unsaved => ipcRenderer.invoke('window:unsaved', unsaved === true),
  onFinishClose: finish => ipcRenderer.on('window:finish-close', async (_event, choice) => {
    let ready = false;
    try { ready = await finish(choice) === true; } catch (error) { console.error('The document could not be saved before closing.', error); }
    await ipcRenderer.invoke('window:close-ready', ready);
  }),
  openFile: () => ipcRenderer.invoke('file:open'),
  readDocxSourceModel: (sourceId) => ipcRenderer.invoke('docx:read-source-model', sourceId),
  bindDocxSourceParagraphs: (sourceId, projection) => ipcRenderer.invoke('docx:bind-source-paragraphs', { sourceId, projection }),
  exportFile: (payload) => ipcRenderer.invoke('file:export', payload),
  saveProject: (project) => ipcRenderer.invoke('project:save', project),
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
  checkSpelling: (payload) => ipcRenderer.invoke('dictionaries:check', payload),
  listRecoveries: () => ipcRenderer.invoke('recovery:list'),
  saveRecovery: (snapshot) => ipcRenderer.invoke('recovery:save', snapshot),
  readRecovery: (id) => ipcRenderer.invoke('recovery:read', id),
  deleteRecovery: (id) => ipcRenderer.invoke('recovery:delete', id)
});

window.addEventListener('DOMContentLoaded', () => {
  const actions = document.querySelector('.top-actions');
  if (!actions || document.getElementById('open-voice-conversion')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'open-voice-conversion';
  button.className = 'secondary';
  button.textContent = 'Voice conversion';
  button.addEventListener('click', () => {
    if (window.navigator?.userActivation?.isActive !== true) return;
    ipcRenderer.invoke('brightdesk:voice-conversion:open-manager').catch(() => {
      button.textContent = 'Voice conversion unavailable';
    });
  });
  actions.append(button);
});
