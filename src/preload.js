const { contextBridge, ipcRenderer } = require('electron');

const launchArgument = process.argv.find(argument => argument.startsWith('--brightdesk-app='));
const launchAppId = launchArgument ? launchArgument.slice('--brightdesk-app='.length) : null;
const supportedApps = new Set(['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']);

contextBridge.exposeInMainWorld('brightdesk', {
  launchAppId: supportedApps.has(launchAppId) ? launchAppId : null,
  platform: process.platform,
  version: process.env.npm_package_version || '0.1.0',
  getVersion: () => ipcRenderer.invoke('app:version'),
  getAppImageIntegrationStatus: () => ipcRenderer.invoke('appimage:integration-status'),
  integrateAppImageDesktop: () => ipcRenderer.invoke('appimage:integrate'),
  removeAppImageDesktopIntegration: () => ipcRenderer.invoke('appimage:remove'),
  armSpeechMicrophone: () => {
    if (typeof window === 'undefined' || window.navigator?.userActivation?.isActive !== true) {
      return Promise.reject(new Error('Start dictation from a direct user action.'));
    }
    return ipcRenderer.invoke('speech:arm-microphone');
  },
  disarmSpeechMicrophone: () => ipcRenderer.invoke('speech:disarm-microphone'),
  openFile: () => ipcRenderer.invoke('file:open'),
  openFilePath: filePath => ipcRenderer.invoke('file:open-path', filePath),
  onOpenFileRequest: callback => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, filePath) => callback(filePath);
    ipcRenderer.on('file:open-request', listener);
    return () => ipcRenderer.removeListener('file:open-request', listener);
  },
  listRecentDocuments: () => ipcRenderer.invoke('recent-documents:list'),
  openRecentDocument: id => ipcRenderer.invoke('recent-documents:open', id),
  setRecentDocumentPinned: (id, pinned) => ipcRenderer.invoke('recent-documents:pin', { id, pinned }),
  removeRecentDocument: id => ipcRenderer.invoke('recent-documents:remove', id),
  clearRecentDocuments: () => ipcRenderer.invoke('recent-documents:clear'),
  readDocxSourceModel: (sourceId) => ipcRenderer.invoke('docx:read-source-model', sourceId),
  bindDocxSourceParagraphs: (sourceId, projection) => ipcRenderer.invoke('docx:bind-source-paragraphs', { sourceId, projection }),
  exportFile: (payload) => ipcRenderer.invoke('file:export', payload),
  saveProject: (project) => ipcRenderer.invoke('project:save', project),
  loadProject: () => ipcRenderer.invoke('project:open'),
  exportPdf: (payload) => ipcRenderer.invoke('file:pdf', payload),
  listPrinters: () => ipcRenderer.invoke('printers:list'),
  printDocument: (payload) => ipcRenderer.invoke('file:print', payload),
  openSystemPrintDialog: (payload) => ipcRenderer.invoke('file:print-dialog', payload),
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
