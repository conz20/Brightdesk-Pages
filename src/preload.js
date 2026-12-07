const { contextBridge, ipcRenderer } = require('electron');

const launchArgument = process.argv.find(argument => argument.startsWith('--brightdesk-app='));
const launchAppId = launchArgument ? launchArgument.slice('--brightdesk-app='.length) : null;
const supportedApps = new Set(['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']);
const externalOpenListeners = new Set();
const pendingExternalOpenPaths = [];
const MAX_PENDING_EXTERNAL_OPENS = 12;

function notifyExternalOpenListener(listener, filePath) {
  try {
    const result = listener(filePath);
    if (result && typeof result.catch === 'function') {
      result.catch(error => console.error('The OS-opened document could not be handled.', error));
    }
  } catch (error) {
    console.error('The OS-opened document could not be handled.', error);
  }
}

ipcRenderer.on('file:open-request', (_event, filePath) => {
  if (typeof filePath !== 'string' || !filePath) return;
  if (externalOpenListeners.size === 0) {
    if (pendingExternalOpenPaths.length < MAX_PENDING_EXTERNAL_OPENS) pendingExternalOpenPaths.push(filePath);
    return;
  }
  for (const listener of externalOpenListeners) notifyExternalOpenListener(listener, filePath);
});

function onExternalFileOpen(callback) {
  if (typeof callback !== 'function') return () => {};
  externalOpenListeners.add(callback);
  while (pendingExternalOpenPaths.length) {
    notifyExternalOpenListener(callback, pendingExternalOpenPaths.shift());
  }
  return () => externalOpenListeners.delete(callback);
}

contextBridge.exposeInMainWorld('brightdesk', {
  launchAppId: supportedApps.has(launchAppId) ? launchAppId : null,
  platform: process.platform,
  version: process.env.npm_package_version || '0.1.0',
  getVersion: () => ipcRenderer.invoke('app:version'),
  openFile: () => ipcRenderer.invoke('file:open'),
  openFilePath: (filePath) => ipcRenderer.invoke('file:open-path', filePath),
  onExternalFileOpen,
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
