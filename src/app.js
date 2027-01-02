const $ = (id) => document.getElementById(id);
const t = (key) => window.BrightdeskI18n.t(key);
// True the first time Pages opens, before anybody has chosen a language.
let firstLanguageChoice = false;
const defaults = {
  pages: { title: 'Untitled document', html: '', styleSet: 'brightdesk', watermark: 'none', pageColor: 'white', pageBorder: 'subtle' },
  sheets: { title: 'Untitled spreadsheet', cells: Array.from({ length: 20 }, () => Array(12).fill('')) },
  slides: { title: 'Untitled presentation', slides: [{ title: 'Your presentation title', body: 'Add a subtitle or a few words to introduce your idea.' }], current: 0 },
  notes: { title: 'Untitled note', text: '' },
  todo: { title: 'My tasks', tasks: [] },
  lists: { title: 'My lists', lists: [] },
  forms: { title: 'My forms' },
  planner: { title: 'My plans' },
  database: { title: 'My database' },
  loop: { title: 'My workspace' }
};
const configs = {
  pages: { title: 'Brightdesk Pages', heading: 'Make room for your ideas.', desc: 'Write letters, reports and documents.' },
  sheets: { title: 'Brightdesk Sheets', heading: 'Make numbers make sense.', desc: 'Organise information, use formulas and build tables.' },
  slides: { title: 'Brightdesk Decks', heading: 'Bring your ideas to life.', desc: 'Build a presentation one slide at a time.' },
  notes: { title: 'Brightdesk Notes', heading: 'Catch that thought.', desc: 'Keep quick notes and reminders together.' },
  todo: { title: 'Brightdesk To Do', heading: 'Make time for what matters.', desc: 'Plan your day, keep track of tasks and celebrate what you finish.' },
  lists: { title: 'Brightdesk Lists', heading: 'Track the details that matter.', desc: 'Create structured lists, custom columns and records.' },
  forms: { title: 'Brightdesk Forms', heading: 'Ask. Collect. Understand.', desc: 'Create forms and surveys, then review responses.' },
  planner: { title: 'Brightdesk Planner', heading: 'Turn plans into progress.', desc: 'Organise work into buckets, tasks and priorities.' },
  database: { title: 'Brightdesk Database', heading: 'Give your information structure.', desc: 'Build tables, define fields and manage records on your device.' },
  loop: { title: 'Brightdesk Workspace', heading: 'Bring your work together.', desc: 'Create pages, notes, checklists and project information in one place.' }
};
const genericConfigs = Object.fromEntries((window.BrightdeskAppCatalog || []).filter(item => !['pages','sheets','slides','notes'].includes(item.id)).map(item => [item.id, { title: item.name, heading: item.name, desc: item.description }]));
const fullCatalog = window.BrightdeskAppCatalog || [];
const launchAppId = window.brightdesk.launchAppId || null;
const pagesDocumentEngineClient = window.BrightdeskPagesDocumentEngine?.createClient(window.brightdesk) || null;
if (launchAppId) document.documentElement.classList.add('is-product-window');
const catalog = fullCatalog;
const installableCatalog = catalog.filter(item => item.availability === 'available');
const state = {
  app: launchAppId || 'pages', view: 'workspace', docs: structuredClone(defaults),
  todoView: 'my-day', todoQuery: '',
  selectedCell: { row: 0, col: 0 }, update: null, ribbonTab: 'home', ribbonCollapsed: false, ribbonPeek: false, fileBackstageOpen: false,
  installedApps: [], setupComplete: false, firstRunSelection: new Set(installableCatalog.map(item => item.id)),
  slideTheme: 'lavender', focusMode: false, showRuler: true, theme: 'light', editorZoom: 100, sheetZoom: 100,
  languageCatalog: [], installedLanguagePacks: [], spellCheckerLanguages: [], usesNativeMacSpellChecker: false,
  displayLanguage: 'en-AU', proofingLanguage: 'en-AU',
  installedDictionaries: [], dictionaryCatalogue: [], selectedDictionary: localStorage.getItem('brightdesk-selected-dictionary') || '',
  languageCatalogue: [], computerLanguages: null, computerLanguage: null, fontFamilies: [], typingFont: localStorage.getItem('brightdesk-typing-font') || '',
  documentEngineCapabilities: null
};
if (launchAppId === 'pages' && pagesDocumentEngineClient) {
  pagesDocumentEngineClient.getCapabilities().then(capabilities => {
    state.documentEngineCapabilities = capabilities;
    if (state.app === 'pages' && state.view === 'workspace') renderToolbar();
  }).catch(error => {
    state.documentEngineCapabilities = {
      protocolVersion: 1,
      state: 'unavailable',
      enabled: false,
      operations: [],
      reason: error?.code || 'ADAPTER_UNAVAILABLE'
    };
    console.warn('The optional native Pages document engine is unavailable.', error);
    if (state.app === 'pages' && state.view === 'workspace') renderToolbar();
  });
}
let pagesFileReturnFocus = null;
let pagesAutosave = null;
let recoveryCandidate = null;
let recoveryDismissed = false;
let pageRecoveryDirty = false;
let pageRecoveryHasSnapshot = false;
let pageRecoveryRevision = 0;
let pageRecoveryInFlight = null;
let pagesReadAloudQueue = [];
let pagesReadAloudIndex = 0;
let pagesReadAloudVoice = null;
let pagesReadAloudRunId = 0;
const editor = $('editor'), sheetWrap = $('sheet-wrap'), slideWrap = $('slide-wrap'), notesWrap = $('notes-wrap');
const pageLayout = window.BrightdeskPageLayout;
const pagePagination = window.BrightdeskPagePagination;
const pagesStyleSets = window.BrightdeskPagesStyleSets;
const pagesReferences = window.BrightdeskPagesReferences;
const pagesReadAloud = window.BrightdeskPagesReadAloud;
const pagesTheme = window.BrightdeskPagesTheme;
const pagesRibbonControls = window.BrightdeskPagesRibbonControls;
const pagesRibbonIcons = window.BrightdeskPagesRibbonIcons;
const systemDarkMode = window.matchMedia('(prefers-color-scheme: dark)');
const commonJsonStorage = window.BrightdeskCommonLibs;
if (!commonJsonStorage) throw new Error('Brightdesk common storage helper was not loaded.');
if (!pagesStyleSets) throw new Error('Brightdesk Pages style-set definitions were not loaded.');
if (!pagesReferences) throw new Error('Brightdesk Pages references helpers were not loaded.');
if (!pagesReadAloud) throw new Error('Brightdesk Pages Read Aloud helpers were not loaded.');
if (!pagesTheme) throw new Error('Brightdesk Pages theme helpers were not loaded.');
if (!pagesRibbonControls) throw new Error('Brightdesk Pages ribbon controls were not loaded.');
if (!pagesRibbonIcons) throw new Error('Brightdesk Pages ribbon icons were not loaded.');

function clone(value) { return commonJsonStorage.cloneJsonValue(value); }
const WORDCRAFT_PAGES_DOCUMENT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function createWordCraftPagesDocumentId() {
  if (typeof window.crypto?.randomUUID === 'function') return window.crypto.randomUUID();
  if (typeof window.crypto?.getRandomValues !== 'function') throw new Error('Secure local document identity generation is unavailable.');
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
function ensurePagesWordCraftDocumentId(doc = state.docs.pages) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('The active Pages document is invalid.');
  if (typeof doc.wordcraftDocumentId === 'string' && WORDCRAFT_PAGES_DOCUMENT_ID_PATTERN.test(doc.wordcraftDocumentId)) {
    return doc.wordcraftDocumentId.toLowerCase();
  }
  const documentId = createWordCraftPagesDocumentId();
  doc.wordcraftDocumentId = documentId;
  if (pagesAutosave && !pagesAutosave.isEnabled()) return documentId; // nothing is written until Save
  try {
    commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-docs-v3', state.docs);
  } catch (error) {
    // The cache is optional; a failed ID write simply means it cannot be reused after restart.
    console.warn('The local WordCraft document identity could not be retained.', error);
  }
  return documentId;
}
function pagesDocxFingerprintInput(doc) {
  return {
    html: String(doc.html || ''),
    pageSettings: pageLayout.normalizePageLayout(doc.pageSettings || {}),
    styleSet: pagesStyleSets.normalizeStyleSet(doc.styleSet),
    watermark: pagesStyleSets.normalizeWatermark(doc.watermark),
    pageColor: pagesStyleSets.normalizePageColor(doc.pageColor),
    pageBorder: pagesStyleSets.normalizePageBorder(doc.pageBorder),
    ...(pagesRunning.runningOf(doc) ? { running: pagesRunning.runningOf(doc) } : {}),
    ...(pagesExtrasOf(doc) ? { extras: pagesExtrasOf(doc) } : {})
  };
}
async function fingerprintPagesDocxState(doc) {
  if (!window.crypto?.subtle || typeof TextEncoder !== 'function') return null;
  const bytes = new TextEncoder().encode(JSON.stringify(pagesDocxFingerprintInput(doc)));
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}
function pagesDocxLayoutFingerprintInput(doc) {
  const { html, ...layout } = pagesDocxFingerprintInput(doc);
  return layout;
}
async function fingerprintPagesDocxLayoutState(doc) {
  if (!window.crypto?.subtle || typeof TextEncoder !== 'function') return null;
  const bytes = new TextEncoder().encode(JSON.stringify(pagesDocxLayoutFingerprintInput(doc)));
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}
function activeDoc() { return state.docs[state.app]; }
function setStatus(message) { $('save-status').textContent = message; if (launchAppId === 'pages') returnToPagesSaveState(); }
let pagesDarkPage = null;
// The Advanced page of Options. It needs the editor, so it is made when the window is ready.
let pagesAdvancedOptions = null;
function applyPagesTheme() {
  state.theme = pagesTheme.normalizeTheme(state.theme);
  const dark = state.app === 'pages' && (state.view === 'workspace' || launchAppId === 'pages')
    && pagesTheme.resolveTheme(state.theme, systemDarkMode.matches) === 'dark';
  document.documentElement.classList.toggle('pages-dark-mode', dark);
  // The page itself turns dark too, like Word. Only the screen changes, never the saved document.
  pagesDarkPage ||= window.BrightdeskPagesDarkPage?.createDarkPage({ editors: () => [...document.querySelectorAll('#editor, .pages-split-view > .editor')] });
  pagesDarkPage?.setActive(dark && !pagesAdvancedOptions?.is('whitePage'));
  if (launchAppId === 'pages') void window.brightdesk.setTitleBarDark?.(dark)?.catch(error => console.warn('The window buttons could not be recoloured.', error));
}
function setPagesTheme(choice) {
  state.theme = pagesTheme.normalizeTheme(choice);
  localStorage.setItem('brightdesk-pages-theme', state.theme);
  applyPagesTheme();
  renderToolbar();
  setStatus({
    light: 'Light workspace enabled.',
    dark: 'Dark mode on. Your pages show dark; printing and saved files stay as they are.',
    system: 'Pages now matches the light or dark setting on this computer.'
  }[state.theme]);
}
// A document without a name is called 'Untitled document' in the chosen language. The document itself
// keeps the English words, because they say that nobody has named it yet.
function shownPagesTitle(title) {
  return title === defaults.pages.title ? window.BrightdeskWindowWords.say(title) : title;
}
function storedPagesTitle(shown) {
  return shown === shownPagesTitle(defaults.pages.title) ? defaults.pages.title : shown;
}
function pageHasRecoverableState(doc) {
  const layout = pageLayout.normalizePageLayout(doc.pageSettings || {});
  const defaultLayout = pageLayout.normalizePageLayout();
  return Boolean(String(doc.html || '').trim())
    || (doc.title || defaults.pages.title) !== defaults.pages.title
    || Object.keys(defaultLayout).some(key => layout[key] !== defaultLayout[key])
    || pagesStyleSets.normalizeStyleSet(doc.styleSet) !== pagesStyleSets.DEFAULT_STYLE_SET
    || pagesStyleSets.normalizeWatermark(doc.watermark) !== 'none'
    || pagesStyleSets.normalizePageColor(doc.pageColor) !== 'white'
    || pagesStyleSets.normalizePageBorder(doc.pageBorder) !== 'subtle'
    || pagesRunning.runningOf(doc) !== null
    || pagesExtrasOf(doc) !== null
    || normalisePagesImportWarnings(doc.importWarnings).length > 0;
}
function markPageRecoveryDirty() {
  const doc = state.docs.pages;
  if (state.app !== 'pages' || !doc || (recoveryCandidate && !recoveryDismissed)) return;
  if (!pageHasRecoverableState(doc) && !pageRecoveryHasSnapshot) return;
  pageRecoveryDirty = true;
  pageRecoveryRevision++;
}
function renderRecoveryBanner() {
  const banner = $('recovery-banner');
  if (!banner) return;
  const visible = state.view === 'workspace' && state.app === 'pages' && Boolean(recoveryCandidate) && !recoveryDismissed;
  banner.hidden = !visible;
  if (!visible) return;
  const savedAt = new Date(recoveryCandidate.savedAt);
  const dateText = Number.isNaN(savedAt.getTime()) ? 'Saved previously' : `Saved ${savedAt.toLocaleString()}`;
  $('recovery-summary').textContent = `${shownPagesTitle(recoveryCandidate.title)} · ${dateText}. This copy is stored only on this device.`;
}
function normalisePagesImportWarnings(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .filter(item => typeof item === 'string')
    .map(item => item.trim().slice(0, 1000))
    .filter(item => item && !seen.has(item) && seen.add(item))
    .slice(0, 20);
}
async function refreshRecoveryCandidate() {
  if (!window.brightdesk.listRecoveries) return;
  try {
    const snapshots = await window.brightdesk.listRecoveries();
    recoveryCandidate = snapshots.find(item => item.productId === 'pages') || null;
    pageRecoveryHasSnapshot = Boolean(recoveryCandidate);
    recoveryDismissed = false;
    renderRecoveryBanner();
  } catch (error) {
    console.warn('Local recovery copies could not be checked.', error);
  }
}
async function flushPageRecovery() {
  if (!pageRecoveryDirty || pageRecoveryInFlight || state.app !== 'pages' || !window.brightdesk.saveRecovery) return;
  const doc = state.docs.pages || defaults.pages;
  const revision = pageRecoveryRevision;
  if (!pageHasRecoverableState(doc)) {
    try {
      await window.brightdesk.deleteRecovery('pages-active');
      pageRecoveryHasSnapshot = false;
      pageRecoveryDirty = false;
      recoveryCandidate = null;
      renderRecoveryBanner();
    } catch (error) {
      console.warn('The empty Pages recovery copy could not be cleared.', error);
    }
    return;
  }
  const payload = {
    id: 'pages-active',
    productId: 'pages',
    title: String(doc.title || defaults.pages.title),
    html: String(doc.html || ''),
    pageSettings: doc.pageSettings || {},
    styleSet: pagesStyleSets.normalizeStyleSet(doc.styleSet),
    watermark: pagesStyleSets.normalizeWatermark(doc.watermark),
    pageColor: pagesStyleSets.normalizePageColor(doc.pageColor),
    pageBorder: pagesStyleSets.normalizePageBorder(doc.pageBorder),
    running: pagesRunning.runningOf(doc) || undefined,
    extras: pagesExtrasOf(doc) || undefined,
    importWarnings: normalisePagesImportWarnings(doc.importWarnings),
    ...(doc.docxSourceId && doc.docxSourceFingerprint ? {
      docxSourceId: doc.docxSourceId,
      docxSourceFingerprint: doc.docxSourceFingerprint,
      ...(doc.docxSourceLayoutFingerprint ? { docxSourceLayoutFingerprint: doc.docxSourceLayoutFingerprint } : {})
    } : {})
  };
  const pending = window.brightdesk.saveRecovery(payload);
  pageRecoveryInFlight = pending;
  try {
    await pending;
    pageRecoveryHasSnapshot = true;
    if (revision === pageRecoveryRevision) pageRecoveryDirty = false;
  } catch (error) {
    console.warn('The local recovery copy could not be saved.', error);
    setStatus('Recovery copy could not be saved');
  } finally {
    if (pageRecoveryInFlight === pending) pageRecoveryInFlight = null;
  }
}
async function clearPageRecoverySnapshot() {
  if (recoveryCandidate && !recoveryDismissed) return;
  pageRecoveryDirty = false;
  pageRecoveryRevision++;
  const pending = pageRecoveryInFlight;
  if (pending) await pending.catch(() => {});
  pageRecoveryDirty = false;
  pageRecoveryHasSnapshot = false;
  try {
    await window.brightdesk.deleteRecovery('pages-active');
    recoveryCandidate = null;
    recoveryDismissed = true;
    renderRecoveryBanner();
  } catch (error) {
    console.warn('The saved document recovery copy could not be removed.', error);
  }
}
function storeDocuments() {
  try {
    commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-docs-v3', state.docs);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}
// Called after every change. AutoSave decides whether it is written now or waits for Save.
function persist() {
  const ok = pagesAutosave.change();
  if (ok) markPageRecoveryDirty();
  return ok;
}
function savePagesNow() {
  const ok = pagesAutosave.save();
  if (ok) markPageRecoveryDirty();
  return ok;
}
function startAutosave() {
  // Only the separate Pages program has the switch. Everywhere else changes are always saved.
  const choice = launchAppId === 'pages' ? localStorage.getItem(window.BrightdeskPagesAutosave.STORAGE_KEY) : 'on';
  pagesAutosave = window.BrightdeskPagesAutosave.createAutosave({
    enabled: choice !== 'off',
    read: () => JSON.stringify(state.docs),
    write: storeDocuments,
    onChange: showPagesSaveState
  });
}
function loadLocal() {
  try {
    const stored = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-docs-v3', {
      fallbackKeys: ['brightdesk-docs-v2'],
      fallbackValue: null
    });
    if (stored && typeof stored === 'object') state.docs = { ...clone(defaults), ...stored };
    ensurePagesWordCraftDocumentId(state.docs.pages);
    const appSetup = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-app-setup-v1', { fallbackValue: null });
    if (appSetup && Array.isArray(appSetup.installedApps)) {
      state.installedApps = launchAppId ? [launchAppId] : appSetup.installedApps.filter(id => installableCatalog.some(item => item.id === id));
      state.setupComplete = launchAppId ? true : appSetup.setupComplete === true && state.installedApps.length > 0;
    } else {
      // Fresh installs start with every app that is already bundled in Brightdesk.
      // Users should not have to complete a second app-selection wizard after setup.
      state.installedApps = launchAppId ? [launchAppId] : installableCatalog.map(item => item.id);
      state.setupComplete = state.installedApps.length > 0;
      if (!launchAppId) saveAppSetup();
    }
    if (launchAppId) { state.app = launchAppId; state.view = 'workspace'; }
    else if (!state.setupComplete) state.view = 'manager';
    else if (!installedApp(state.app)) state.app = state.installedApps[0] || 'pages';
    state.theme = pagesTheme.normalizeTheme(localStorage.getItem('brightdesk-pages-theme'));
    state.ribbonCollapsed = localStorage.getItem('brightdesk-pages-ribbon-collapsed') === 'true';
    firstLanguageChoice = !localStorage.getItem('brightdesk-display-language');
    state.displayLanguage = localStorage.getItem('brightdesk-display-language') || 'en-AU';
    state.proofingLanguage = localStorage.getItem('brightdesk-proofing-language') || state.displayLanguage;
  } catch (error) { console.warn('Local project or app settings could not be read.', error); state.view = 'manager'; }
}
function saveAppSetup() {
  commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-app-setup-v1', { installedApps: state.installedApps, setupComplete: state.setupComplete });
}
function installedApp(id) { return state.installedApps.includes(id) || ['todo','lists','forms','planner','database','loop'].includes(id); }
function appLabel(id) { return catalog.find(item => item.id === id)?.name || id; }

const SAFE_PAGES_FONT_FAMILIES = Object.freeze({
  'Inter': 'Inter',
  'Source Sans 3': '"Source Sans 3"',
  'Source Serif 4': '"Source Serif 4"',
  'JetBrains Mono': '"JetBrains Mono"',
  'Archivo': 'Archivo',
  'Geist Mono': '"Geist Mono"',
  'Roboto': 'Roboto',
  'Open Sans': '"Open Sans"',
  'IBM Plex Sans': '"IBM Plex Sans"',
  'Playfair Display': '"Playfair Display"',
  'Carter One': '"Carter One"',
  // Microsoft Aptos is OS-installed only; Brightdesk must not bundle or embed these binaries.
  'Aptos': 'Aptos',
  'Aptos Display': '"Aptos Display"',
  'Aptos Mono': '"Aptos Mono"',
  'Aptos Narrow': '"Aptos Narrow"',
  'Aptos Serif': '"Aptos Serif"',
  'Arial': 'Arial, sans-serif',
  'Calibri': 'Calibri, Arial, sans-serif',
  'Courier New': '"Courier New", monospace',
  'Georgia': 'Georgia, serif',
  'Times New Roman': '"Times New Roman", serif',
  'Verdana': 'Verdana, sans-serif'
});
const SAFE_PAGES_FONT_SIZES = new Set(['8pt','9pt','10pt','11pt','12pt','14pt','16pt','18pt','20pt','22pt','24pt','26pt','28pt','36pt','48pt','72pt']);
// The list above is only where the menu starts. Any font on the computer or in Brightdesk's font list works, as a plain name.
const PAGES_FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;
// The size menu is a short list. A document can hold any size from 1 to 400 points, in halves, as Word does.
const PAGES_FONT_POINTS = /^(?:[1-9]\d?|[1-3]\d\d)(?:\.5)?pt$|^400pt$/;
function pagesFontStyle(name) {
  if (Object.hasOwn(SAFE_PAGES_FONT_FAMILIES, name)) return SAFE_PAGES_FONT_FAMILIES[name];
  return typeof name === 'string' && PAGES_FONT_NAME.test(name) ? `"${name}"` : null;
}

function isSafePagesInlineStyle(value) {
  if (typeof value !== 'string' || value.length > 256) return false;
  const declarations = value.split(';').map(item => item.trim()).filter(Boolean);
  // Up to one of each approved text style: typing after choosing several at the cursor puts them on one span.
  if (!declarations.length || declarations.length > 5) return false;
  const seen = new Set();
  return declarations.every(declaration => {
    const separator = declaration.indexOf(':');
    if (separator < 1) return false;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const rawValue = declaration.slice(separator + 1).trim();
    const normalValue = rawValue.replace(/'/g, '"').replace(/\s+/g, ' ').toLowerCase();
    if (seen.has(property)) return false;
    seen.add(property);
    if (property === 'font-family') {
      return Object.values(SAFE_PAGES_FONT_FAMILIES).some(font => font.replace(/\s+/g, ' ').toLowerCase() === normalValue)
        || PAGES_FONT_NAME.test(normalValue.replace(/^"(.*)"$/, '$1'));
    }
    if (property === 'font-size') return PAGES_FONT_POINTS.test(normalValue);
    if (property === 'letter-spacing') return /^-?\d{1,2}(?:\.\d)?pt$/.test(normalValue);
    if (property === 'color') return PAGES_TEXT_COLOURS.some(([, colour]) => colour === normalValue);
    if (property === 'background-color') return PAGES_HIGHLIGHTS.some(([, colour]) => colour === normalValue);
    return false;
  });
}
function isSafePagesBlockStyle(value) {
  if (typeof value !== 'string' || value.length > 256) return false;
  const declarations = value.split(';').map(item => item.trim()).filter(Boolean);
  const properties = declarations.map(declaration => declaration.split(':')[0].trim().toLowerCase());
  if (!declarations.length || new Set(properties).size !== properties.length) return false;
  return declarations.every(declaration => {
    const match = declaration.toLowerCase().match(/^(text-align|line-height|margin-left|margin-top|margin-bottom)\s*:\s*([a-z0-9.]+)$/);
    if (!match) return false;
    if (match[1] === 'text-align') return ['left', 'center', 'right', 'justify'].includes(match[2]);
    if (match[1] === 'line-height') return PAGES_LINE_SPACINGS.includes(match[2]);
    if (match[1] !== 'margin-left') return ['0px', '6px', '12px', '24px'].includes(match[2]);
    const indent = /^\d{1,3}px$/.test(match[2]) ? Number.parseInt(match[2], 10) : 0;
    return indent > 0 && indent <= PAGES_INDENT_LIMIT && indent % PAGES_INDENT_STEP === 0;
  });
}

function safeHtml(html) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const allowed = new Set(['P','DIV','H1','H2','H3','STRONG','B','EM','I','U','S','STRIKE','SUB','SUP','UL','OL','LI','BLOCKQUOTE','BR','SPAN','A','TABLE','THEAD','TBODY','TFOOT','TR','TD','TH','HR','IMG','INS','DEL']);
  const walk = (node) => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!allowed.has(child.tagName)) { child.replaceWith(document.createTextNode(child.textContent || '')); return; }
        if (child.tagName === 'IMG' && !(child.className === 'pages-picture' && pagesDocumentRules.isSafePictureSource(child.getAttribute('src')))) { child.remove(); return; }
        [...child.attributes].forEach(attr => {
          const isPicture = child.tagName === 'IMG' && (['class','src'].includes(attr.name) || (attr.name === 'alt' && attr.value.length <= 200) || (['width','height'].includes(attr.name) && /^[1-9]\d{0,4}$/.test(attr.value)));
          const isWebLink = child.tagName === 'A' && attr.name === 'href' && pagesDocumentRules.normalizeLinkAddress(attr.value) === attr.value;
          const isPagesParagraph = child.tagName === 'P' && attr.name === 'class' && ['pages-doc-dropcap','pages-doc-caption'].includes(attr.value);
          const isCell = child.tagName === 'TD' || child.tagName === 'TH';
          const isSpan = isCell && (attr.name === 'colspan' || attr.name === 'rowspan') && /^[1-9]\d{0,2}$/.test(attr.value) && Number(attr.value) <= 100;
          const isPageBreak = child.tagName === 'HR' && attr.name === 'data-pages-page-break' && attr.value === 'true';
          const isDocxSourceParagraph = ['P','H1','H2','H3'].includes(child.tagName) && attr.name === 'data-bd-docx-source-paragraph' && /^(0|[1-9]\d{0,5})$/.test(attr.value) && Number(attr.value) <= 100000;
          const isTitleStyle = child.tagName === 'P' && attr.name === 'class' && attr.value === 'pages-doc-title';
          const isNoSpacingStyle = child.tagName === 'P' && attr.name === 'class' && attr.value === 'pages-doc-no-spacing';
          const isSubtitleStyle = child.tagName === 'P' && attr.name === 'class' && attr.value === 'pages-doc-subtitle';
          const isHeadingId = ['H1','H2','H3'].includes(child.tagName) && attr.name === 'id' && pagesReferences.normalizeHeadingId(attr.value);
          const isTocClass = child.tagName === 'DIV' && attr.name === 'class' && attr.value === 'pages-toc';
          const isTocTitle = child.tagName === 'P' && attr.name === 'class' && attr.value === 'pages-toc-title';
          const isTocLevel = child.tagName === 'LI' && attr.name === 'class' && /^pages-toc-level-[23]$/.test(attr.value);
          const isInternalTocLink = child.tagName === 'A' && attr.name === 'href' && pagesReferences.normalizeHeadingHref(attr.value);
          const isInlineFontStyle = child.tagName === 'SPAN' && attr.name === 'style' && isSafePagesInlineStyle(attr.value);
          const isBlockStyle = ['P','DIV','H1','H2','H3','LI','BLOCKQUOTE','TD','TH'].includes(child.tagName) && attr.name === 'style' && isSafePagesBlockStyle(attr.value);
          const isReviewMark = window.BrightdeskPagesReview.isReviewAttribute(child.tagName, attr.name, attr.value)
            || pagesRunning.isNoteAttribute(child.tagName, attr.name, attr.value)
            || window.BrightdeskPagesSections.isLayoutAttribute(child.tagName, attr.name, attr.value)
            || window.BrightdeskPagesObjects.isObjectAttribute(child.tagName, attr.name, attr.value)
            || window.BrightdeskPagesExtras.isExtraAttribute(child.tagName, attr.name, attr.value)
            || window.BrightdeskPagesLabels.isLabelAttribute(child.tagName, attr.name, attr.value)
            || window.BrightdeskPagesLooks.isLookAttribute(child.tagName, attr.name, attr.value);
          if (!isReviewMark && !isPicture && !isWebLink && !isPagesParagraph && !isSpan && !isPageBreak && !isDocxSourceParagraph && !isTitleStyle && !isNoSpacingStyle && !isSubtitleStyle && !isHeadingId && !isTocClass && !isTocTitle && !isTocLevel && !isInternalTocLink && !isInlineFontStyle && !isBlockStyle) child.removeAttribute(attr.name);
        });
        walk(child);
      } else if (child.nodeType !== Node.TEXT_NODE) child.remove();
    });
  };
  walk(parsed.body); return parsed.body.innerHTML;
}
function letter(n) { let result = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result; return result; }
function cellRaw(row, col) { return String(activeDoc().cells?.[row]?.[col] ?? ''); }
function cellNumeric(row, col) { return window.BrightdeskFormula.calculateCell(activeDoc().cells || [], row, col); }
function colIndex(label) { return window.BrightdeskFormula.columnIndex(label); }
const ribbonTabs = {
  pages: ['home', 'insert', 'design', 'layout', 'references', 'review', 'view'],
  sheets: ['home', 'insert', 'formulas', 'data', 'view'],
  slides: ['home', 'insert', 'design', 'slideShow', 'view'],
  notes: ['home', 'insert', 'view']
};
if (launchAppId === 'pages') {
  ribbonTabs.pages.splice(ribbonTabs.pages.indexOf('review'), 0, 'mailings');
  ribbonTabs.pages.push('developer', 'help');
}
function ribbonGroup(toolbar, label) {
  const group = document.createElement('div'); group.className = 'ribbon-group';
  const commands = document.createElement('div'); commands.className = 'ribbon-command-row';
  const caption = document.createElement('span'); caption.className = 'ribbon-group-label'; caption.textContent = label;
  group.append(commands, caption); toolbar.append(group); return commands;
}
// The person's own ribbon: the tabs they have ticked, and tabs of their own.
const pagesOwnRibbon = launchAppId === 'pages' ? window.BrightdeskPagesOwnRibbon : null;
let pagesOwnRibbonModel = null;
function pagesRibbonModel() {
  if (!pagesOwnRibbonModel) pagesOwnRibbonModel = pagesOwnRibbon.load(localStorage, ribbonTabs.pages);
  return pagesOwnRibbonModel;
}
function shownPagesRibbonTabs() {
  if (!pagesOwnRibbon || state.app !== 'pages') return ribbonTabs[state.app] || ['home'];
  return pagesOwnRibbon.shown(pagesRibbonModel(), ribbonTabs.pages);
}
// A hidden tab can still be opened for a moment, so a shortcut or a button of your own can press its buttons.
function canOpenPagesRibbonTab(tabKey) {
  return (ribbonTabs[state.app] || ['home']).includes(tabKey) || shownPagesRibbonTabs().includes(tabKey);
}
const pagesTabName = tabKey => (tabKey === 'developer' ? 'Developer' : t(`ribbon.${tabKey}`));
function pagesRibbonCaption(tabKey) {
  return pagesOwnRibbon?.tabOf(pagesRibbonModel(), tabKey)?.name ?? pagesTabName(tabKey);
}
// Opens a tab for a moment, so that what is on it can be read.
const pagesRibbonReader = {
  currentTab: () => state.ribbonTab,
  openTab: tabKey => {
    state.ribbonTab = tabKey;
    renderToolbar();
  }
};
// The ribbon as it is now, with the tabs of your own.
const pagesShownRibbon = {
  ...pagesRibbonReader,
  id: 'pages',
  quick: '#pages-quick-access',
  tabs: () => shownPagesRibbonTabs().map(tabKey => [tabKey, pagesRibbonCaption(tabKey), Boolean(pagesOwnRibbon?.isOwnKey(tabKey))]),
  // The page of Options with the tabs of your own. Cancel there puts back what `remember` kept.
  editor: tools => pagesOwnRibbon.panel({
    ...tools,
    builtIns: ribbonTabs.pages,
    nameOf: pagesTabName,
    tabs: () => window.BrightdeskRibbonTree.read({ ...pagesRibbonReader, tabs: () => ribbonTabs.pages.map(tabKey => [tabKey, pagesTabName(tabKey)]) }),
    model: pagesRibbonModel,
    changed: keepPagesRibbon
  }),
  remember: () => {
    const was = structuredClone(pagesRibbonModel());
    return () => {
      if (JSON.stringify(was) !== JSON.stringify(pagesRibbonModel())) keepPagesRibbon(was);
    };
  },
  // Pages keeps its hidden tabs with the tabs of your own.
  rules: {
    all: () => pagesOwnRibbon.arranged(pagesRibbonModel(), ribbonTabs.pages).map(tabKey => [tabKey, pagesRibbonCaption(tabKey), pagesOwnRibbon.isOwnKey(tabKey)]),
    canHide: tabKey => tabKey !== 'home',
    isShown: tabKey => shownPagesRibbonTabs().includes(tabKey),
    setShown: (tabKey, on) => {
      pagesOwnRibbon.setShown(pagesRibbonModel(), tabKey, on);
      if (!keepPagesRibbon(pagesRibbonModel())) setStatus('The ribbon could not be saved on this computer');
    }
  }
};
function keepPagesRibbon(model) {
  pagesOwnRibbonModel = model;
  const kept = pagesOwnRibbon.save(localStorage, model);
  if (!shownPagesRibbonTabs().includes(state.ribbonTab)) state.ribbonTab = 'home';
  renderToolbar();
  return kept;
}
const isPagesDeveloperTabShown = () => shownPagesRibbonTabs().includes('developer');
function showPagesDeveloperTab(on) {
  const model = pagesRibbonModel();
  pagesOwnRibbon.setShown(model, 'developer', on);
  if (!keepPagesRibbon(model)) setStatus('The ribbon could not be saved on this computer');
}
function selectPagesRibbonTab(tabKey, focus = false) {
  if (!canOpenPagesRibbonTab(tabKey)) return;
  state.ribbonTab = tabKey;
  state.ribbonPeek = pagesRibbonControls.nextPeek(state.ribbonCollapsed, state.ribbonPeek, 'tab');
  renderToolbar();
  applyPagesRibbonCollapsed();
  if (focus) document.querySelector(`#ribbon-tabs [data-ribbon-tab="${tabKey}"]`)?.focus();
}
function applyPagesRibbonCollapsed() {
  const workspace = $('workspace');
  const toolbar = $('toolbar');
  const toggle = $('pages-ribbon-toggle');
  if (!workspace || !toolbar || !toggle) return;
  const presentation = pagesRibbonControls.getPresentationState(state.app, state.ribbonCollapsed, state.ribbonPeek);
  workspace.classList.toggle('pages-ribbon-collapsed', presentation.collapsed);
  workspace.classList.toggle('pages-ribbon-peek', presentation.peeking);
  if (state.app === 'pages') toolbar.hidden = presentation.toolbarHidden;
  // The opened ribbon floats just under the tabs, never over them.
  toolbar.style.top = presentation.peeking
    ? `${$('ribbon-tabs').getBoundingClientRect().bottom - workspace.getBoundingClientRect().top}px`
    : '';
  toggle.setAttribute('aria-expanded', String(presentation.expanded));
  toggle.textContent = presentation.expanded ? 'Collapse ribbon' : 'Expand ribbon';
  toggle.title = toggle.textContent;
  if (launchAppId === 'pages') {
    toggle.setAttribute('aria-label', toggle.title);
    toggle.replaceChildren(pagesRibbonIcons.createIcon(presentation.expanded ? 'up' : 'down', 15));
  }
}
function togglePagesRibbon() {
  state.ribbonCollapsed = !state.ribbonCollapsed;
  state.ribbonPeek = false;
  try {
    localStorage.setItem('brightdesk-pages-ribbon-collapsed', String(state.ribbonCollapsed));
  } catch (error) {
    console.warn('The ribbon display preference could not be saved.', error);
  }
  applyPagesRibbonCollapsed();
}
function renderRibbonTabs() {
  const tabs = $('ribbon-tabs'); tabs.innerHTML = '';
  const toolbar = $('toolbar');
  toolbar.setAttribute('role', 'tabpanel');
  toolbar.setAttribute('aria-label', 'Ribbon commands');
  const availableTabs = shownPagesRibbonTabs();
  if (!canOpenPagesRibbonTab(state.ribbonTab)) state.ribbonTab = availableTabs[0] || 'home';
  availableTabs.forEach(tabKey => {
    const tab = pagesRibbonCaption(tabKey);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ribbon-tab';
    button.id = `ribbon-tab-${state.app}-${tabKey}`;
    button.textContent = tab;
    button.dataset.ribbonTab = tabKey;
    // A name the person wrote is shown as they wrote it, in every language.
    if (pagesOwnRibbon?.isOwnKey(tabKey)) button.dataset.ownWords = '';
    button.tabIndex = state.ribbonTab === tabKey ? 0 : -1;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', 'toolbar');
    button.setAttribute('aria-selected', String(state.ribbonTab === tabKey));
    if (state.ribbonTab === tabKey) toolbar.setAttribute('aria-labelledby', button.id);
    button.classList.toggle('active', state.ribbonTab === tabKey);
    button.addEventListener('click', () => selectPagesRibbonTab(tabKey, true));
    button.addEventListener('dblclick', togglePagesRibbon);
    button.addEventListener('keydown', event => {
      const nextTabKey = pagesRibbonControls.getNextTabKey(availableTabs, tabKey, event.key);
      if (!nextTabKey) return;
      event.preventDefault();
      selectPagesRibbonTab(nextTabKey, true);
    });
    tabs.append(button);
  });
}
function executePagesQuickCommand(command) {
  if (launchAppId === 'pages' && (command === 'undo' || command === 'redo') && undoPagesReview(command === 'redo')) return true;
  return pagesRibbonControls.executeQuickCommand(command, {
    appId: state.app,
    getDocument: activeDoc,
    title: $('doc-title').value,
    serializeDocument: serializePagesDocument,
    persist: command === 'save' ? savePagesNow : persist,
    focusEditor: () => editor.focus(),
    execCommand: name => document.execCommand(name),
    refreshOutline: refreshPagesOutline,
    schedulePagination: schedulePagesPagination
  });
}

function refreshPagesOutline() {
  const list = $('pages-outline');
  if (!list) return;
  const query = ($('pages-outline-search')?.value || '').trim().toLocaleLowerCase();
  const headings = [...editor.querySelectorAll('h1,h2,h3')].filter(heading => heading.textContent.trim());
  const visible = headings.filter(heading => !query || heading.textContent.toLocaleLowerCase().includes(query));
  list.replaceChildren();
  if (!headings.length) {
    const empty = document.createElement('p');
    empty.className = 'pages-outline-empty';
    empty.textContent = 'Add headings to build your document outline.';
    list.append(empty);
    return;
  }
  if (!visible.length) {
    const empty = document.createElement('p');
    empty.className = 'pages-outline-empty';
    empty.textContent = 'No matching headings.';
    list.append(empty);
    return;
  }
  visible.forEach(heading => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pages-outline-item';
    button.dataset.level = heading.tagName.toLowerCase();
    button.textContent = heading.textContent.trim();
    button.title = heading.textContent.trim();
    button.addEventListener('click', () => {
      heading.scrollIntoView({ block: 'center', behavior: 'auto' });
      editor.focus();
    });
    list.append(button);
  });
}

let pagesFindMatchIndex = -1;

function getPagesSearchSegments() {
  const blockTags = new Set(['ADDRESS','ARTICLE','BLOCKQUOTE','DIV','H1','H2','H3','LI','P','PRE','SECTION','TD','TH']);
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const segments = [];
  let node;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !node.nodeValue.length) continue;
    let block = node.parentElement;
    while (block && block !== editor && !blockTags.has(block.tagName)) block = block.parentElement;
    segments.push({ text: node.nodeValue, blockId: block || editor, node });
  }
  return segments;
}

function findPagesMatches() {
  const query = $('pages-find-query').value;
  return window.BrightdeskTextSearch.findTextMatches(getPagesSearchSegments(), query, {
    caseSensitive: $('pages-find-case').checked,
    wholeWord: $('pages-find-whole-word').checked
  }).filter(match => !match.parts.some(part => part.node.parentElement?.closest('del')));
}

function updatePagesFindStatus(matches, selectedIndex = -1) {
  const status = $('pages-find-status');
  if (!status) return;
  const query = $('pages-find-query').value;
  if (!query) {
    status.textContent = 'Enter text to find.';
    return;
  }
  if (!matches.length) {
    status.textContent = 'No matches found.';
    return;
  }
  const countText = matches.length === 1 ? '1 match' : `${matches.length} matches`;
  status.textContent = selectedIndex >= 0
    ? `${countText} · Match ${selectedIndex + 1} of ${matches.length}`
    : countText;
}

function selectPagesSearchMatch(match) {
  if (!match?.parts?.length) return false;
  const first = match.parts[0];
  const last = match.parts[match.parts.length - 1];
  if (!first.node?.isConnected || !last.node?.isConnected) return false;
  const range = document.createRange();
  range.setStart(first.node, first.start);
  range.setEnd(last.node, last.end);
  editor.focus();
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  first.node.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  return true;
}

function refreshPagesFindStatus() {
  pagesFindMatchIndex = -1;
  const matches = findPagesMatches();
  updatePagesFindStatus(matches);
}

function findNextPagesMatch() {
  const matches = findPagesMatches();
  if (!matches.length) {
    pagesFindMatchIndex = -1;
    updatePagesFindStatus(matches);
    return;
  }
  pagesFindMatchIndex = (pagesFindMatchIndex + 1) % matches.length;
  if (!selectPagesSearchMatch(matches[pagesFindMatchIndex])) {
    pagesFindMatchIndex = -1;
    updatePagesFindStatus([]);
    return;
  }
  updatePagesFindStatus(matches, pagesFindMatchIndex);
}

function replacePagesMatch(match, replacement) {
  if (!match?.parts?.length) return false;
  const first = match.parts[0];
  const last = match.parts[match.parts.length - 1];
  if (!first.node?.isConnected || !last.node?.isConnected) return false;
  const range = document.createRange();
  range.setStart(first.node, first.start);
  range.setEnd(last.node, last.end);
  if (launchAppId === 'pages' && pagesIsTracking()) {
    replacePagesTracked(range, replacement);
    return true;
  }
  range.deleteContents();
  const inserted = document.createTextNode(replacement);
  range.insertNode(inserted);
  const caret = document.createRange();
  caret.setStartAfter(inserted);
  caret.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(caret);
  return true;
}

function commitPagesSearchReplacement() {
  state.docs.pages.html = serializePagesDocument();
  persist();
  schedulePagesPagination();
  refreshPagesOutline();
  pagesFindMatchIndex = -1;
  refreshPagesFindStatus();
}

function replaceCurrentPagesMatch() {
  const matches = findPagesMatches();
  if (!matches.length) {
    pagesFindMatchIndex = -1;
    updatePagesFindStatus(matches);
    return;
  }
  const index = pagesFindMatchIndex >= 0 && pagesFindMatchIndex < matches.length ? pagesFindMatchIndex : 0;
  const replacement = $('pages-replace-query').value;
  if (!replacePagesMatch(matches[index], replacement)) {
    refreshPagesFindStatus();
    return;
  }
  commitPagesSearchReplacement();
}

function replaceAllPagesMatches() {
  const matches = findPagesMatches();
  if (!matches.length) {
    pagesFindMatchIndex = -1;
    updatePagesFindStatus(matches);
    return;
  }
  const replacement = $('pages-replace-query').value;
  let replaced = 0;
  for (const match of [...matches].reverse()) {
    if (replacePagesMatch(match, replacement)) replaced++;
  }
  commitPagesSearchReplacement();
  $('pages-find-status').textContent = replaced === 1
    ? 'Replaced 1 occurrence.'
    : `Replaced ${replaced} occurrences.`;
}

function openPagesFindPanel(focusReplace = false) {
  const panel = $('pages-find-panel');
  if (launchAppId === 'pages') {
    setPagesNavigationOpen(true);
    showPagesNavigationTab('results');
  }
  panel.hidden = false;
  $('pages-find-toggle').setAttribute('aria-expanded', 'true');
  (focusReplace ? $('pages-replace-query') : $('pages-find-query')).focus();
}

function applyPagesParagraphStyle(styleKey) {
  const styles = {
    normal: { tag: 'P' },
    noSpacing: { tag: 'P', className: 'pages-doc-no-spacing' },
    title: { tag: 'P', className: 'pages-doc-title' },
    subtitle: { tag: 'P', className: 'pages-doc-subtitle' },
    heading1: { tag: 'H1' },
    heading2: { tag: 'H2' },
    heading3: { tag: 'H3' }
  };
  const style = styles[styleKey];
  if (!style) return;
  editor.focus();
  document.execCommand('formatBlock', false, style.tag);
  const selection = window.getSelection();
  let block = selection?.anchorNode;
  if (block?.nodeType === Node.TEXT_NODE) block = block.parentElement;
  while (block && block !== editor && !['P','H1','H2','H3','DIV'].includes(block.tagName)) block = block.parentElement;
  if (block && block !== editor) {
    block.classList.remove('pages-doc-title', 'pages-doc-no-spacing', 'pages-doc-subtitle');
    if (launchAppId === 'pages' && pagesOwnStyleId(block)) block.removeAttribute('class');
    if (style.className) block.classList.add(style.className);
  }
  persist();
  refreshPagesOutline();
  schedulePagesPagination();
}

function addPagesStylesGallery(toolbar) {
  const group = document.createElement('div');
  group.className = 'ribbon-group pages-style-gallery';
  const choices = [
    { label: 'Normal', styleKey: 'normal', style: 'normal', sample: 'AaBbCcDd' },
    { label: 'No Spacing', styleKey: 'noSpacing', style: 'no-spacing', sample: 'AaBbCcDd' },
    { label: 'Heading 1', styleKey: 'heading1', style: 'heading-one', sample: 'AaBbCc' },
    { label: 'Title', styleKey: 'title', style: 'title', sample: 'AaBbCc' },
    { label: 'Heading 2', styleKey: 'heading2', style: 'heading-two', sample: 'AaBbCc' },
    { label: 'Subtitle', styleKey: 'subtitle', style: 'subtitle', sample: 'AaBbCc' }
  ];
  const commands = document.createElement('div');
  commands.className = 'ribbon-command-row pages-style-options';
  choices.forEach(choice => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pages-style-preview';
    button.dataset.style = choice.style;
    button.setAttribute('aria-label', `Apply ${choice.label} paragraph style`);
    button.title = `Apply ${choice.label} paragraph style`;
    const sample = document.createElement('span');
    sample.className = `pages-style-sample ${choice.style}`;
    sample.textContent = choice.sample;
    const label = document.createElement('span');
    label.className = 'pages-style-label';
    label.textContent = choice.label;
    button.append(sample, label);
    button.addEventListener('click', () => applyPagesParagraphStyle(choice.styleKey));
    commands.append(button);
  });
  const caption = document.createElement('span');
  caption.className = 'ribbon-group-label';
  caption.textContent = 'Styles';
  group.append(commands, caption);
  toolbar.append(group);
}

function applyPagesDocumentDesign() {
  if (state.app !== 'pages' || !pagesStyleSets) return;
  editor.dataset.styleSet = pagesStyleSets.normalizeStyleSet(activeDoc().styleSet);
  editor.dataset.watermark = pagesStyleSets.normalizeWatermark(activeDoc().watermark);
  editor.dataset.pageColor = pagesStyleSets.normalizePageColor(activeDoc().pageColor);
  editor.dataset.pageBorder = pagesStyleSets.normalizePageBorder(activeDoc().pageBorder);
}

function setPagesStyleSet(styleSetId) {
  if (state.app !== 'pages') return;
  activeDoc().styleSet = pagesStyleSets.normalizeStyleSet(styleSetId);
  applyPagesDocumentDesign();
  paginatePagesDocument();
  activeDoc().html = serializePagesDocument();
  persist();
  renderToolbar();
}

function setPagesWatermark(watermark) {
  if (state.app !== 'pages') return;
  activeDoc().watermark = pagesStyleSets.normalizeWatermark(watermark);
  applyPagesDocumentDesign();
  paginatePagesDocument();
  activeDoc().html = serializePagesDocument();
  persist();
  renderToolbar();
}

function stopPagesReadAloud(updateStatus = true) {
  pagesReadAloudRunId++;
  window.speechSynthesis?.cancel();
  pagesReadAloudQueue = [];
  pagesReadAloudIndex = 0;
  pagesReadAloudVoice = null;
  if (updateStatus) setStatus('Read Aloud stopped.');
}

function speakNextPagesReadAloud(runId) {
  if (runId !== pagesReadAloudRunId || state.app !== 'pages') return;
  if (pagesReadAloudIndex >= pagesReadAloudQueue.length) {
    pagesReadAloudQueue = [];
    pagesReadAloudVoice = null;
    setStatus('Finished reading the document.');
    return;
  }

  const utterance = new window.SpeechSynthesisUtterance(pagesReadAloudQueue[pagesReadAloudIndex]);
  utterance.voice = pagesReadAloudVoice;
  utterance.lang = pagesReadAloudVoice.lang || state.proofingLanguage || 'en-AU';
  utterance.onend = () => {
    if (runId !== pagesReadAloudRunId) return;
    pagesReadAloudIndex++;
    speakNextPagesReadAloud(runId);
  };
  utterance.onerror = () => {
    if (runId !== pagesReadAloudRunId) return;
    stopPagesReadAloud(false);
    setStatus('Read Aloud stopped because the local voice could not continue.');
  };
  window.speechSynthesis.speak(utterance);
}

function startPagesReadAloud() {
  if (state.app !== 'pages') return;
  const speech = window.speechSynthesis;
  if (!speech || typeof window.SpeechSynthesisUtterance !== 'function') {
    setStatus('Read Aloud is not available on this computer.');
    return;
  }

  const voice = pagesReadAloud.selectLocalVoice(speech.getVoices(), state.proofingLanguage);
  if (!voice) {
    setStatus('No local speech voice is available. Add a voice in your system settings and try again.');
    return;
  }

  const chunks = pagesReadAloud.splitTextIntoChunks(editor.innerText || '');
  if (!chunks.length) {
    setStatus('There is no document text to read yet.');
    return;
  }

  stopPagesReadAloud(false);
  pagesReadAloudQueue = chunks;
  pagesReadAloudIndex = 0;
  pagesReadAloudVoice = voice;
  const runId = ++pagesReadAloudRunId;
  setStatus(`Reading aloud with ${voice.name} (local voice).`);
  speakNextPagesReadAloud(runId);
}

function togglePagesReadAloud() {
  const speech = window.speechSynthesis;
  if (!speech) {
    startPagesReadAloud();
    return;
  }
  if (speech.speaking && !speech.paused) {
    speech.pause();
    setStatus('Read Aloud paused.');
  } else if (speech.paused) {
    speech.resume();
    setStatus('Read Aloud resumed.');
  } else {
    startPagesReadAloud();
  }
}

function createPagesHeadingId() {
  const bytes = new Uint8Array(12);
  window.crypto.getRandomValues(bytes);
  return `pages-heading-${[...bytes].map(value => value.toString(16).padStart(2, '0')).join('')}`;
}

function collectPagesTocEntries() {
  const headings = [...editor.querySelectorAll('h1,h2,h3')]
    .filter(heading => !heading.closest('.pages-toc'));
  const usedIds = new Set();

  const rows = headings.map(heading => {
    let id = pagesReferences.normalizeHeadingId(heading.id);
    if (!id || usedIds.has(id)) {
      do { id = createPagesHeadingId(); } while (usedIds.has(id));
      heading.id = id;
    }
    usedIds.add(id);
    return { id, level: Number(heading.tagName.slice(1)), text: heading.textContent };
  });

  return pagesReferences.buildTocEntries(rows);
}

function insertOrUpdatePagesTableOfContents() {
  const entries = collectPagesTocEntries();
  if (!entries.length) {
    setStatus('Add a Heading 1, Heading 2 or Heading 3 before inserting a table of contents.');
    return;
  }

  const toc = document.createElement('div');
  toc.className = 'pages-toc';
  const title = document.createElement('p');
  title.className = 'pages-toc-title';
  title.textContent = 'Contents';
  const list = document.createElement('ol');

  entries.forEach(entry => {
    const item = document.createElement('li');
    if (entry.level > 1) item.className = `pages-toc-level-${entry.level}`;
    const link = document.createElement('a');
    link.href = `#${entry.id}`;
    link.textContent = entry.text;
    item.append(link);
    list.append(item);
  });

  toc.append(title, list);
  const existing = editor.querySelector('.pages-toc');
  if (existing) existing.replaceWith(toc);
  else editor.insertBefore(toc, editor.firstChild);

  activeDoc().html = serializePagesDocument();
  persist();
  schedulePagesPagination();
  setStatus(`Table of contents updated with ${entries.length} heading(s).`);
}

function setPagesPageColor(pageColor) {
  if (state.app !== 'pages') return;
  activeDoc().pageColor = pagesStyleSets.normalizePageColor(pageColor);
  applyPagesDocumentDesign();
  persist();
}

function setPagesPageBorder(pageBorder) {
  if (state.app !== 'pages') return;
  activeDoc().pageBorder = pagesStyleSets.normalizePageBorder(pageBorder);
  applyPagesDocumentDesign();
  persist();
}

function addPagesDesignGallery(toolbar) {
  const group = document.createElement('div');
  group.className = 'ribbon-group pages-design-gallery';
  const commands = document.createElement('div');
  commands.className = 'ribbon-command-row pages-design-options';
  const selected = pagesStyleSets.normalizeStyleSet(activeDoc().styleSet);

  Object.values(pagesStyleSets.STYLE_SETS).forEach(styleSet => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pages-design-card';
    button.dataset.styleSet = styleSet.id;
    button.setAttribute('aria-pressed', String(selected === styleSet.id));
    button.setAttribute('aria-label', `Apply ${styleSet.name} document style`);
    button.title = styleSet.description;

    const preview = document.createElement('span');
    preview.className = 'pages-design-swatch';
    const heading = document.createElement('span');
    heading.className = 'pages-design-swatch-title';
    heading.textContent = 'Aa';
    const body = document.createElement('span');
    body.className = 'pages-design-swatch-lines';
    body.textContent = 'Document heading';
    preview.append(heading, body);

    const label = document.createElement('span');
    label.className = 'pages-design-card-label';
    label.textContent = styleSet.name;
    button.append(preview, label);
    button.addEventListener('click', () => setPagesStyleSet(styleSet.id));
    commands.append(button);
  });

  const caption = document.createElement('span');
  caption.className = 'ribbon-group-label';
  caption.textContent = 'Style set';
  group.append(commands, caption);
  toolbar.append(group);
}

function addPagesWatermarkControl(toolbar) {
  const commands = ribbonGroup(toolbar, 'Page background');
  const settings = document.createElement('div');
  settings.className = 'pages-design-settings';
  const addSelect = (labelText, ariaLabel, options, currentValue, onChange) => {
    const label = document.createElement('label');
    label.className = 'pages-watermark-setting';
    label.textContent = labelText;
    const select = document.createElement('select');
    select.className = 'pages-watermark-select';
    select.setAttribute('aria-label', ariaLabel);
    options.forEach(([value, text]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      select.append(option);
    });
    select.value = currentValue;
    select.addEventListener('change', () => onChange(select.value));
    label.append(select);
    settings.append(label);
  };
  addSelect('Watermark', 'Document watermark', [
    ['none', 'None'], ['draft', 'Draft'], ['confidential', 'Confidential']
  ], pagesStyleSets.normalizeWatermark(activeDoc().watermark), setPagesWatermark);
  addSelect('Page colour', 'Page colour', [
    ['white', 'White'], ['warm', 'Warm'], ['mist', 'Mist']
  ], pagesStyleSets.normalizePageColor(activeDoc().pageColor), setPagesPageColor);
  addSelect('Page border', 'Page border', [
    ['subtle', 'Fine line'], ['none', 'None'], ['double', 'Double line']
  ], pagesStyleSets.normalizePageBorder(activeDoc().pageBorder), setPagesPageBorder);
  commands.append(settings);
}

let pagesSavedEditorRange = null;

// The small formatting bar over text selected with the mouse, in the Pages window only.
let pagesMiniToolbar = null;
function startPagesMiniToolbar() {
  if (launchAppId !== 'pages' || !window.BrightdeskPagesMiniToolbar) return;
  pagesMiniToolbar = window.BrightdeskPagesMiniToolbar.start({
    editor,
    word: key => t(`common.${key}`),
    say: text => window.BrightdeskWindowWords?.say(text) ?? text,
    // The bar never covers the ribbon: it goes below the selection when there is no room above.
    ceiling: () => Math.max(0, ...['ribbon-tabs', 'toolbar'].map(id => {
      const box = $(id)?.getBoundingClientRect();
      return box && box.height ? box.bottom : 0;
    }))
  });
}
function rememberPagesEditorSelection(clearIfInvalid = false) {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.anchorNode || !selection.focusNode) {
    if (clearIfInvalid) pagesSavedEditorRange = null;
    return false;
  }
  if (!editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) {
    if (clearIfInvalid) pagesSavedEditorRange = null;
    return false;
  }
  pagesSavedEditorRange = selection.getRangeAt(0).cloneRange();
  return true;
}

function restorePagesEditorSelection() {
  const range = pagesSavedEditorRange;
  if (!range || !range.startContainer?.isConnected || !range.endContainer?.isConnected
    || !editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return false;
  const selection = window.getSelection();
  if (!selection) return false;
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

function finishPagesFormattingChange() {
  activeDoc().html = serializePagesDocument();
  persist();
  refreshPagesOutline();
  schedulePagesPagination();
}

// Like Word: formatting chosen with nothing selected is used for the next text typed at the cursor.
let pagesFormatAtCursor = null;

/** One spot can be named two ways, such as after a word or at the end of it; use the text's own name for it. */
function pagesCursorSpot(node, offset) {
  if (node.nodeType === Node.ELEMENT_NODE) {
    // Look inside spans, bold and other inline pieces for the text right beside the cursor.
    const inline = item => item?.nodeType === Node.ELEMENT_NODE && item.matches('span, b, strong, i, em, u, s, a, sub, sup');
    let before = node.childNodes[offset - 1];
    while (inline(before)) before = before.lastChild;
    if (before?.nodeType === Node.TEXT_NODE) return [before, before.length];
    let after = node.childNodes[offset];
    while (inline(after)) after = after.firstChild;
    if (after?.nodeType === Node.TEXT_NODE) return [after, 0];
  }
  return [node, offset];
}

/** The formatting waiting at the cursor, while the cursor has not moved away from where it was chosen. */
function pagesFormatAtCursorHere() {
  const waiting = pagesFormatAtCursor;
  const selection = window.getSelection();
  if (!waiting || !selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!range.collapsed || !waiting.node.isConnected) return null;
  const [node, offset] = pagesCursorSpot(range.startContainer, range.startOffset);
  return node === waiting.node && offset === waiting.offset ? waiting : null;
}

// Moving the cursor anywhere else in the document, even back again, leaves nothing waiting, as in Word.
document.addEventListener('selectionchange', () => {
  if (!pagesFormatAtCursor) return;
  const anchor = window.getSelection()?.anchorNode;
  if (anchor && editor.contains(anchor) && !pagesFormatAtCursorHere()) pagesFormatAtCursor = null;
});

const PAGES_CURSOR_STYLES = ['font-family', 'font-size', 'color', 'background-color', 'letter-spacing'];

/** The text styles the cursor already sits in, nearest first, so typed text keeps them. */
function pagesFormattingAround(node) {
  const styles = {};
  for (let at = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node; at && at !== editor; at = at.parentElement) {
    if (at.matches('p, h1, h2, h3, h4, h5, h6, li, td, th, blockquote, .pages-document-page')) break;
    if (at.tagName !== 'SPAN') continue;
    for (const name of PAGES_CURSOR_STYLES) {
      const value = at.style.getPropertyValue(name);
      if (value && !(name in styles)) styles[name] = value;
    }
  }
  return styles;
}

function keepPagesFormatAtCursor(range, property, styleValue) {
  const [node, offset] = pagesCursorSpot(range.startContainer, range.startOffset);
  const waiting = pagesFormatAtCursorHere() || { styles: pagesFormattingAround(node), node, offset };
  pagesFormatAtCursor = { ...waiting, styles: { ...waiting.styles, [property]: styleValue } };
}

/** Typed text at a cursor with waiting formatting goes in already formatted. */
const pagesTrackingChanges = () => typeof pagesIsTracking === 'function' && pagesIsTracking();

function typePagesTextWithFormat(event) {
  // With Track Changes on, typing is left to it so every word is marked.
  if (event.inputType !== 'insertText' || !event.data || event.isComposing || pagesTrackingChanges()) return;
  const waiting = pagesFormatAtCursorHere();
  if (!waiting || event.getTargetRanges().some(range => !range.collapsed)) return;
  pagesFormatAtCursor = null;
  event.preventDefault();
  document.execCommand('insertHTML', false, pagesFormattedHtml(waiting, event.data));
}

/** The text wrapped in the waiting formatting, plus bold, italic and underline where they are on. */
function pagesFormattedHtml(waiting, typed) {
  const tags = ['bold', 'italic', 'underline'].filter(name => document.queryCommandState(name)).map(name => name[0]);
  // One style per span, as the document keeps them; the browser's own insert keeps it on the Undo list.
  const styled = Object.entries(waiting.styles).reduce(
    (inner, [property, value]) => `<span style="${escapeHtml(`${property}: ${value}`)}">${inner}</span>`,
    // A space at either end would be dropped by the insert, so it goes in as the browser types one at a line end.
    escapeHtml(typed.replace(/^ | $/g, '\u00a0'))
  );
  return tags.reduce((inner, tag) => `<${tag}>${inner}</${tag}>`, styled);
}

// Words from an input method (as used for Chinese, Japanese and Korean) arrive as one composition.
// Once it is committed, the composed words take the waiting formatting too.
let pagesImeFormat = null;

function startPagesComposition() {
  pagesImeFormat = pagesTrackingChanges() ? null : pagesFormatAtCursorHere();
}

function finishPagesComposition(event) {
  const waiting = pagesImeFormat;
  pagesImeFormat = null;
  if (!waiting || !event.data || pagesTrackingChanges()) return;
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.getRangeAt(0).collapsed) return;
  const { startContainer: words, startOffset: end } = selection.getRangeAt(0);
  const start = end - event.data.length;
  // Only the composed words, found right before the cursor; anything else is left as it is.
  if (words.nodeType !== Node.TEXT_NODE || start < 0 || words.data.slice(start, end) !== event.data) return;
  const range = document.createRange();
  range.setStart(words, start);
  range.setEnd(words, end);
  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand('insertHTML', false, pagesFormattedHtml(waiting, event.data));
}

function applyPagesInlineFormat(property, value) {
  if (property === 'font-family' && !pagesFontStyle(value)) return false;
  if (property === 'font-size' && !SAFE_PAGES_FONT_SIZES.has(value)) return false;
  if (property === 'color' && !PAGES_TEXT_COLOURS.some(([, colour]) => colour === value)) return false;
  if (property === 'background-color' && !PAGES_HIGHLIGHTS.some(([, colour]) => colour === value)) return false;
  if (property === 'letter-spacing' && !/^-?\d{1,2}(?:\.\d)?pt$/.test(value)) return false;
  if (!['font-family', 'font-size', 'color', 'background-color', 'letter-spacing'].includes(property)) return false;
  const styleValue = property === 'font-family' ? pagesFontStyle(value) : value;

  editor.focus();
  if (!restorePagesEditorSelection()) {
    setStatus('Select some document text first, then choose the formatting.');
    return false;
  }

  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (range?.collapsed && editor.contains(range.startContainer) && !pagesTrackingChanges()) {
    keepPagesFormatAtCursor(range, property, styleValue);
    pagesSavedEditorRange = range.cloneRange();
    if (typeof updatePagesFontReadout === 'function') updatePagesFontReadout();
    setStatus({ 'font-family': 'The font', 'font-size': 'The font size', color: 'The text colour', 'background-color': 'The highlight', 'letter-spacing': 'The space between letters' }[property]
      + ' will be used for what you type next.');
    return 'waiting';
  }
  if (!range || range.collapsed || !editor.contains(range.commonAncestorContainer)) {
    setStatus('Select some document text first, then choose the formatting.');
    return false;
  }

  const textNodes = [];
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeValue && range.intersectsNode(node)) textNodes.push(node);
  }
  if (!textNodes.length) return false;

  const wrappers = [];
  for (const textNode of textNodes.reverse()) {
    const start = range.startContainer === textNode ? range.startOffset : 0;
    const end = range.endContainer === textNode ? range.endOffset : textNode.length;
    if (end <= start) continue;
    const segment = document.createRange();
    segment.setStart(textNode, start);
    segment.setEnd(textNode, end);
    const span = document.createElement('span');
    span.style.setProperty(property, styleValue);
    segment.surroundContents(span);
    wrappers.push(span);
  }

  if (!wrappers.length) return false;
  wrappers.reverse();
  const formattedRange = document.createRange();
  // Inside the first and last piece, so the Font and size boxes read the text that was just changed.
  formattedRange.setStart(wrappers[0], 0);
  formattedRange.setEnd(wrappers[wrappers.length - 1], wrappers[wrappers.length - 1].childNodes.length);
  selection.removeAllRanges();
  selection.addRange(formattedRange);
  pagesSavedEditorRange = formattedRange.cloneRange();
  finishPagesFormattingChange();
  setStatus({ 'font-family': 'Font family applied.', 'font-size': 'Font size applied.', color: 'Text colour applied.', 'background-color': 'Highlight applied.', 'letter-spacing': 'Space between letters changed.' }[property]);
  return true;
}

function addPagesFontControls(container) {
  const group = document.createElement('div');
  group.className = 'pages-font-controls ribbon-group';
  const controls = document.createElement('div');
  controls.className = 'pages-font-control-row';

  const addChoice = (id, label, choices, property, className) => {
    const select = document.createElement('select');
    select.id = id;
    select.className = 'pages-format-select ' + className;
    select.setAttribute('aria-label', label);
    select.title = label;
    select.dataset.fontReadout = 'true';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = label;
    select.append(placeholder);
    choices.forEach(([value, caption]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = caption;
      select.append(option);
    });
    select.addEventListener('pointerdown', () => rememberPagesEditorSelection(true));
    select.addEventListener('focus', () => rememberPagesEditorSelection());
    select.addEventListener('change', () => {
      const value = select.value;
      if (value) applyPagesInlineFormat(property, value);
      select.value = '';
    });
    controls.append(select);
  };

  addChoice('pages-font-family', 'Font family', Object.entries(SAFE_PAGES_FONT_FAMILIES), 'font-family', 'pages-font-family-select');
  addChoice('pages-font-size', 'Font size', [...SAFE_PAGES_FONT_SIZES].map(size => [size, size.replace('pt', '')]), 'font-size', 'pages-font-size-select');

  const caption = document.createElement('span');
  caption.className = 'ribbon-group-label';
  caption.textContent = 'Font';
  group.append(controls, caption);
  container.append(group);
}

let pagesNativePreviewInProgress = false;

async function openPagesNativeEnginePreview(sourceKind = 'html') {
  if (state.app !== 'pages' || state.documentEngineCapabilities?.enabled !== true || !pagesDocumentEngineClient) {
    setStatus('The optional native document engine is not enabled.');
    return;
  }
  if (pagesNativePreviewInProgress) return;
  pagesNativePreviewInProgress = true;
  let hasTemporaryDocument = false;
  let dialog = null;
  try {
    const currentDocument = activeDoc();
    const title = String(currentDocument.title || 'Untitled document').slice(0, 256);
    const retainedDocxSourceId = typeof currentDocument.docxSourceId === 'string'
      && /^[a-f0-9]{64}$/.test(currentDocument.docxSourceId)
      ? currentDocument.docxSourceId
      : null;
    let created;
    let sourceHtmlAtOpen = null;
    let wordcraftDocumentId = null;
    let cachePageSettings = null;
    const previewMode = sourceKind === 'docx' ? 'docx' : 'html';

    if (previewMode === 'docx') {
      if (!retainedDocxSourceId) {
        pagesNativePreviewInProgress = false;
        setStatus('The original Word package is not available for this document.');
        return;
      }
      created = await pagesDocumentEngineClient.importDocxSource({
        sourceId: retainedDocxSourceId,
        title
      });
    } else {
      sourceHtmlAtOpen = serializePagesDocument();
      wordcraftDocumentId = ensurePagesWordCraftDocumentId(currentDocument);
      const cacheSourceHtml = sourceHtmlAtOpen || '<p></p>';
      cachePageSettings = pageLayout.normalizePageLayout(currentDocument.pageSettings || {});
      let cachedModel = null;
      try {
        cachedModel = await pagesDocumentEngineClient.readStoredModel({
          documentId: wordcraftDocumentId,
          sourceHtml: cacheSourceHtml,
          pageSettings: cachePageSettings
        });
      } catch (error) {
        console.warn('The local WordCraft model cache could not be read; Pages HTML will be imported instead.', error);
      }
      if (cachedModel?.model) {
        try {
          created = await pagesDocumentEngineClient.openDocument({ title, model: cachedModel.model });
        } catch (error) {
          console.warn('The cached WordCraft model could not be opened; Pages HTML will be imported instead.', error);
        }
      }
      if (!created) {
        created = await pagesDocumentEngineClient.importHtmlDocument({
          title,
          html: cacheSourceHtml,
          pageSettings: cachePageSettings
        });
      }
    }
    hasTemporaryDocument = true;

    let startingSnapshot = null;
    try {
      startingSnapshot = await pagesDocumentEngineClient.snapshotDocument();
      if (previewMode === 'html' && startingSnapshot?.model && wordcraftDocumentId) {
        const cacheSourceHtml = sourceHtmlAtOpen || '<p></p>';
        await pagesDocumentEngineClient.writeStoredModel({
          documentId: wordcraftDocumentId,
          sourceHtml: cacheSourceHtml,
          pageSettings: cachePageSettings,
          engineDocumentId: pagesDocumentEngineClient.getActiveDocumentId(),
          model: startingSnapshot.model
        }).catch(error => {
          console.warn('The WordCraft model could not be retained locally; the Pages document remains saved.', error);
        });
      }
    } catch (error) {
      console.warn('The native document snapshot is unavailable; opening the read-only preview.', error);
    }
    const layout = await pagesDocumentEngineClient.layout();
    let pageCount = Number.isSafeInteger(layout.pageCount) && layout.pageCount > 0 ? layout.pageCount : 1;
    const preview = await pagesDocumentEngineClient.renderPage(0, 0.5);
    if (!preview || preview.mediaType !== 'image/png'
        || typeof preview.dataBase64 !== 'string'
        || preview.dataBase64.length > 940000
        || !/^[A-Za-z0-9+/]+={0,2}$/.test(preview.dataBase64)) {
      throw new Error('The native engine returned an invalid page preview.');
    }

    dialog = document.createElement('dialog');
    dialog.className = 'pages-native-preview-dialog';
    dialog.setAttribute('aria-labelledby', 'pages-native-preview-title');
    dialog.setAttribute('aria-describedby', 'pages-native-preview-description');
    const heading = document.createElement('h2');
    heading.id = 'pages-native-preview-title';
    heading.textContent = previewMode === 'docx'
      ? 'Brightdesk Pages — Original Word package preview'
      : 'Brightdesk Pages — WordCraft Pages preview';
    const description = document.createElement('p');
    description.id = 'pages-native-preview-description';
    description.textContent = previewMode === 'docx'
      ? 'WordCraft opened the retained original Word package for ' + created.title + ' and laid out '
        + layout.pageCount + ' page(s). Supported text can be edited in the temporary WordCraft session and exported as a separate DOCX copy.'
      : 'WordCraft converted the current Pages editor content for ' + created.title + ' and laid out '
        + layout.pageCount + ' page(s), including supported formatting and tables. Your current editor content has not been changed or saved by this preview.';
    const note = document.createElement('p');
    note.className = 'pages-native-preview-note';
    note.textContent = previewMode === 'docx'
      ? 'This temporary WordCraft session starts from the retained DOCX source. Supported paragraph and table-cell text can be edited while preserving the selected run formatting, then exported to a separate DOCX file. The retained original package and saved Pages content are not changed. Advanced objects remain read-only; this is not yet full Word layout or feature fidelity.'
      : 'The WordCraft HTML importer converts supported headings, paragraphs, character formatting, lists and tables into its native document model. Embedded images, advanced page objects and some Word-specific features still require dedicated bridges; this is not yet full Word parity.';
    const image = document.createElement('img');
    image.className = 'pages-native-preview-image';
    image.alt = 'Page 1 rendered by the optional local document engine';
    image.src = 'data:image/png;base64,' + preview.dataBase64;

    let currentPageIndex = 0;
    let pageRenderInProgress = false;
    let previewDialogClosed = false;
    const pageControls = document.createElement('div');
    pageControls.className = 'pages-native-preview-controls';
    const previousPage = document.createElement('button');
    previousPage.type = 'button';
    previousPage.className = 'tool pages-native-preview-previous';
    previousPage.textContent = 'Previous page';
    previousPage.disabled = true;
    const pageNumber = document.createElement('p');
    pageNumber.className = 'pages-native-preview-page-number';
    pageNumber.setAttribute('aria-live', 'polite');
    pageNumber.textContent = 'Page 1 of ' + pageCount;
    const nextPage = document.createElement('button');
    nextPage.type = 'button';
    nextPage.className = 'tool pages-native-preview-next';
    nextPage.textContent = 'Next page';
    nextPage.disabled = pageCount <= 1;

    async function renderPreviewPage(pageIndex) {
      if (previewDialogClosed || pageRenderInProgress || !Number.isSafeInteger(pageIndex)
          || pageIndex < 0 || pageIndex >= pageCount) return;
      pageRenderInProgress = true;
      updateNativeHistoryControls();
      previousPage.disabled = true;
      nextPage.disabled = true;
      try {
        const pagePreview = await pagesDocumentEngineClient.renderPage(pageIndex, 0.5);
        if (previewDialogClosed) return;
        if (!pagePreview || pagePreview.mediaType !== 'image/png'
            || typeof pagePreview.dataBase64 !== 'string'
            || pagePreview.dataBase64.length > 940000
            || !/^[A-Za-z0-9+/]+={0,2}$/.test(pagePreview.dataBase64)) {
          throw new Error('The native engine returned an invalid page preview.');
        }
        image.src = 'data:image/png;base64,' + pagePreview.dataBase64;
        image.alt = 'Page ' + (pageIndex + 1) + ' rendered by the optional local document engine';
        currentPageIndex = pageIndex;
        pageNumber.textContent = 'Page ' + (currentPageIndex + 1) + ' of ' + pageCount;
        setStatus((previewMode === 'docx' ? 'Original Word preview page ' : 'WordCraft Pages preview page ')
          + (currentPageIndex + 1) + ' of ' + pageCount);
      } catch (error) {
        if (!previewDialogClosed) {
          console.warn('The requested native preview page could not be rendered.', error);
          setStatus('Could not render that preview page. Your document remains unchanged.');
        }
      } finally {
        pageRenderInProgress = false;
        if (!previewDialogClosed) {
          previousPage.disabled = currentPageIndex <= 0;
          nextPage.disabled = currentPageIndex >= pageCount - 1;
        }
        updateNativeHistoryControls();
      }
    }
    previousPage.addEventListener('click', () => { void renderPreviewPage(currentPageIndex - 1); });
    nextPage.addEventListener('click', () => { void renderPreviewPage(currentPageIndex + 1); });
    pageControls.append(previousPage, pageNumber, nextPage);

    const nativeEditorPanel = document.createElement('section');
    nativeEditorPanel.className = 'pages-native-editor-panel';
    nativeEditorPanel.hidden = false;
    const nativeEditorHeading = document.createElement('h3');
    nativeEditorHeading.textContent = 'Edit text in WordCraft';
    const nativeEditorHelp = document.createElement('p');
    nativeEditorHelp.textContent = 'Edit one existing paragraph or table-cell text run at a time. Text keeps that run’s formatting. The editor shows at most 200 runs per preview; advanced objects remain read-only.';
    const nativeEditorStatus = document.createElement('p');
    nativeEditorStatus.className = 'pages-native-editor-status';
    nativeEditorStatus.setAttribute('aria-live', 'polite');
    const nativeHistoryControls = document.createElement('div');
    nativeHistoryControls.className = 'pages-native-editor-history';
    const undoNativeEdit = document.createElement('button');
    undoNativeEdit.type = 'button';
    undoNativeEdit.className = 'tool';
    undoNativeEdit.textContent = 'Undo WordCraft edit';
    undoNativeEdit.disabled = true;
    const redoNativeEdit = document.createElement('button');
    redoNativeEdit.type = 'button';
    redoNativeEdit.className = 'tool';
    redoNativeEdit.textContent = 'Redo WordCraft edit';
    redoNativeEdit.disabled = true;
    nativeHistoryControls.append(undoNativeEdit, redoNativeEdit);
    const nativeEditorRuns = document.createElement('div');
    nativeEditorRuns.className = 'pages-native-editor-runs';
    nativeEditorPanel.append(nativeEditorHeading, nativeEditorHelp, nativeEditorStatus, nativeHistoryControls, nativeEditorRuns);

    let hasNativeChanges = false;
    let nativeEditBusy = false;
    let nativeCanUndo = false;
    let nativeCanRedo = false;
    const MAX_EDITABLE_NATIVE_RUNS = 200;
    let appliedNativeChangesToPages = false;
    const applyChanges = document.createElement('button');
    applyChanges.type = 'button';
    applyChanges.className = 'tool pages-native-preview-apply';
    applyChanges.textContent = 'Apply changes to Pages';
    applyChanges.disabled = true;
    applyChanges.hidden = previewMode !== 'html';
    const exportWordDocx = document.createElement('button');
    exportWordDocx.type = 'button';
    exportWordDocx.className = 'tool pages-native-preview-export';
    exportWordDocx.textContent = 'Export DOCX for Microsoft Word';
    exportWordDocx.hidden = false;

    function updateNativeHistoryControls() {
      const unavailable = previewDialogClosed || nativeEditBusy || pageRenderInProgress;
      undoNativeEdit.disabled = unavailable || !nativeCanUndo;
      redoNativeEdit.disabled = unavailable || !nativeCanRedo;
    }

    function setNativeHistoryState(history) {
      if (typeof history?.canUndo === 'boolean') nativeCanUndo = history.canUndo;
      if (typeof history?.canRedo === 'boolean') nativeCanRedo = history.canRedo;
      updateNativeHistoryControls();
    }

    async function refreshNativeTextControls(model = null) {
      nativeEditorRuns.replaceChildren();
      const documentModel = model || (await pagesDocumentEngineClient.snapshotDocument()).model;
      const body = Array.isArray(documentModel?.body) ? documentModel.body : [];
      const encoder = new TextEncoder();
      const decoder = new TextDecoder();
      let editableRuns = 0;
      let skippedRuns = 0;
      let reachedRunLimit = false;
      let reachedScanLimit = false;
      let scannedBlocks = 0;
      let paragraphNumber = 0;
      let tableNumber = 0;
      const MAX_NATIVE_TABLE_DEPTH = 18;
      const MAX_NATIVE_BLOCKS_TO_SCAN = 5000;

      function visitBlocks(blocks, pathPrefix = [], contextParts = [], tableDepth = 0) {
        if (!Array.isArray(blocks)) return;
        for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
          if (reachedRunLimit || reachedScanLimit) return;
          scannedBlocks++;
          if (scannedBlocks > MAX_NATIVE_BLOCKS_TO_SCAN) {
            reachedScanLimit = true;
            return;
          }
          const block = blocks[blockIndex];
          const blockPath = [...pathPrefix, blockIndex];
          if (block?.kind === 'table' && Array.isArray(block.rows)) {
            if (tableDepth >= MAX_NATIVE_TABLE_DEPTH) {
              skippedRuns++;
              continue;
            }
            const currentTableNumber = ++tableNumber;
            for (let rowIndex = 0; rowIndex < block.rows.length; rowIndex++) {
              const row = block.rows[rowIndex];
              if (!Array.isArray(row?.cells)) continue;
              for (let cellIndex = 0; cellIndex < row.cells.length; cellIndex++) {
                scannedBlocks++;
                if (scannedBlocks > MAX_NATIVE_BLOCKS_TO_SCAN) {
                  reachedScanLimit = true;
                  return;
                }
                const cell = row.cells[cellIndex];
                visitBlocks(
                  cell?.blocks,
                  [...blockPath, rowIndex, cellIndex],
                  contextParts.concat([
                    'Table ' + currentTableNumber,
                    'Row ' + (rowIndex + 1),
                    'Cell ' + (cellIndex + 1)
                  ]),
                  tableDepth + 1
                );
                if (reachedRunLimit || reachedScanLimit) return;
              }
            }
            continue;
          }
          if (block?.kind !== 'para' || typeof block.text !== 'string' || !Array.isArray(block.runs)) continue;
          paragraphNumber++;
          const bytes = encoder.encode(block.text);
          const runByteLength = block.runs.reduce((sum, run) =>
            Number.isSafeInteger(run?.len) && run.len >= 0 ? sum + run.len : Number.NaN, 0);
          if (runByteLength !== bytes.length) {
            skippedRuns += block.runs.length;
            continue;
          }
          let byteOffset = 0;
          for (let runIndex = 0; runIndex < block.runs.length; runIndex++) {
            if (reachedRunLimit) break;
            const run = block.runs[runIndex];
            const byteLength = Number.isSafeInteger(run?.len) && run.len >= 0 ? run.len : -1;
            if (byteLength < 0 || byteOffset + byteLength > bytes.length) {
              skippedRuns++;
              continue;
            }
            const expectedText = decoder.decode(bytes.slice(byteOffset, byteOffset + byteLength));
            const startOffset = byteOffset;
            byteOffset += byteLength;
            if (!expectedText) continue;
            if (expectedText.includes('\uFFFC')
                || [...expectedText].some(character => character.charCodeAt(0) < 32 && !['\n','\r','\t'].includes(character))) {
              skippedRuns++;
              continue;
            }

            if (editableRuns >= MAX_EDITABLE_NATIVE_RUNS) {
              reachedRunLimit = true;
              skippedRuns++;
              break;
            }
            editableRuns++;
            const fieldLabel = document.createElement('label');
            fieldLabel.className = 'pages-native-editor-run';
            const caption = document.createElement('span');
            caption.textContent = contextParts.concat([
              'Paragraph ' + paragraphNumber,
              'Text run ' + (runIndex + 1)
            ]).join(' · ');
            const field = document.createElement('textarea');
            field.rows = 2;
            field.maxLength = 200000;
            field.value = expectedText;
            field.setAttribute('aria-label', caption.textContent);
            const saveRun = document.createElement('button');
            saveRun.type = 'button';
            saveRun.className = 'tool';
            saveRun.textContent = 'Save text change';
            saveRun.disabled = true;
            field.addEventListener('input', () => {
              saveRun.disabled = nativeEditBusy || field.value === expectedText;
            });
            saveRun.addEventListener('click', async () => {
              const replacementText = field.value;
              if (nativeEditBusy || replacementText === expectedText) return;
              if (replacementText.includes('\uFFFC')
                  || [...replacementText].some(character => character.charCodeAt(0) < 32 && !['\n','\r','\t'].includes(character))) {
                nativeEditorStatus.textContent = 'Remove unsupported control characters before applying this text change.';
                return;
              }
              nativeEditBusy = true;
              applyChanges.disabled = true;
              updateNativeHistoryControls();
              saveRun.disabled = true;
              nativeEditorStatus.textContent = 'Applying text change in the local WordCraft session…';
              try {
                const history = await pagesDocumentEngineClient.replaceText({
                  paragraphPath: blockPath,
                  startOffset,
                  expectedText,
                  replacementText
                });
                if (history?.changed !== true) throw new Error('WordCraft did not change the selected text.');
                hasNativeChanges = true;
                await refreshNativeEditorAfterHistory(history);
                nativeEditorStatus.textContent = previewMode === 'docx'
                  ? 'Text changed in the temporary WordCraft document. Export an edited DOCX copy to open the changes in Microsoft Word; the retained original remains unchanged.'
                  : 'Text changed in the temporary WordCraft document. Undo or redo here, then apply supported changes to Pages.';
              } catch (error) {
                nativeEditorStatus.textContent = error?.message || 'The text change could not be applied.';
                saveRun.disabled = false;
              } finally {
                nativeEditBusy = false;
                applyChanges.disabled = !hasNativeChanges;
                updateNativeHistoryControls();
              }
            });
            fieldLabel.append(caption, field);
            nativeEditorRuns.append(fieldLabel, saveRun);
          }
        }
      }

      visitBlocks(body);

      if (!editableRuns) {
        nativeEditorStatus.textContent = 'No editable paragraph or table-cell text runs were found. Empty paragraphs and advanced inline objects remain read-only.';
      } else {
        nativeEditorStatus.textContent = editableRuns + ' paragraph or table-cell text run(s) can be edited individually.'
          + (skippedRuns ? ' ' + skippedRuns + ' run(s) were left read-only because they contain unsupported objects, characters or nesting.' : '')
          + (reachedRunLimit ? ' The preview is capped at 200 editable runs; remaining runs stay read-only.' : '')
          + (reachedScanLimit ? ' The preview scan stopped at 5,000 blocks; remaining content stays read-only.' : '');
      }
    }

    async function refreshNativeEditorAfterHistory(history) {
      setNativeHistoryState(history);
      const latestSnapshot = await pagesDocumentEngineClient.snapshotDocument();
      hasNativeChanges = JSON.stringify(latestSnapshot.model) !== JSON.stringify(startingSnapshot.model);
      applyChanges.disabled = !hasNativeChanges || nativeEditBusy;
      const updatedLayout = await pagesDocumentEngineClient.layout();
      pageCount = Number.isSafeInteger(updatedLayout.pageCount) && updatedLayout.pageCount > 0
        ? updatedLayout.pageCount : 1;
      currentPageIndex = Math.min(currentPageIndex, pageCount - 1);
      pageNumber.textContent = 'Page ' + (currentPageIndex + 1) + ' of ' + pageCount;
      previousPage.disabled = currentPageIndex <= 0;
      nextPage.disabled = currentPageIndex >= pageCount - 1;
      await renderPreviewPage(currentPageIndex);
      await refreshNativeTextControls(latestSnapshot.model);
      setNativeHistoryState(history);
    }

    async function runNativeHistoryAction(direction) {
      if (nativeEditBusy || pageRenderInProgress || previewDialogClosed) return;
      if (direction === 'undo' ? !nativeCanUndo : !nativeCanRedo) return;
      nativeEditBusy = true;
      applyChanges.disabled = true;
      updateNativeHistoryControls();
      nativeEditorStatus.textContent = direction === 'undo'
        ? 'Undoing the last WordCraft edit…'
        : 'Redoing the last WordCraft edit…';
      try {
        const history = direction === 'undo'
          ? await pagesDocumentEngineClient.undo()
          : await pagesDocumentEngineClient.redo();
        if (history?.changed !== true) {
          setNativeHistoryState(history);
          nativeEditorStatus.textContent = direction === 'undo'
            ? 'There is no WordCraft edit to undo.'
            : 'There is no WordCraft edit to redo.';
          return;
        }
        await refreshNativeEditorAfterHistory(history);
        nativeEditorStatus.textContent = previewMode === 'docx'
          ? (direction === 'undo'
            ? 'The last WordCraft edit was undone. Export an edited DOCX copy to continue in Microsoft Word.'
            : 'The WordCraft edit was redone. Export an edited DOCX copy to continue in Microsoft Word.')
          : (direction === 'undo'
            ? 'The last WordCraft edit was undone. Apply changes to copy the current result into Pages.'
            : 'The WordCraft edit was redone. Apply changes to copy the current result into Pages.');
      } catch (error) {
        nativeEditorStatus.textContent = error?.message || 'The WordCraft history action could not be completed.';
      } finally {
        nativeEditBusy = false;
        applyChanges.disabled = !hasNativeChanges;
        updateNativeHistoryControls();
      }
    }

    undoNativeEdit.addEventListener('click', () => { void runNativeHistoryAction('undo'); });
    redoNativeEdit.addEventListener('click', () => { void runNativeHistoryAction('redo'); });

    exportWordDocx.addEventListener('click', async () => {
      if (nativeEditBusy || previewDialogClosed || exportWordDocx.disabled) return;
      if (state.app !== 'pages' || activeDoc() !== currentDocument) {
        nativeEditorStatus.textContent = 'This Pages document is no longer active. Reopen the preview before exporting.';
        return;
      }
      nativeEditBusy = true;
      exportWordDocx.disabled = true;
      nativeEditorStatus.textContent = 'Preparing a Word-compatible DOCX from the current WordCraft document…';
      try {
        const saved = await pagesDocumentEngineClient.exportDocxDocument({ title: created.title });
        nativeEditorStatus.textContent = saved?.canceled
          ? 'DOCX export cancelled. Your Pages and WordCraft documents are unchanged.'
          : previewMode === 'docx'
            ? 'Edited Word DOCX exported (' + saved.bytes.toLocaleString() + ' bytes). The retained original Word package and Pages document remain unchanged. Open the exported copy in Microsoft Word to continue editing.'
            : 'Word-compatible DOCX exported (' + saved.bytes.toLocaleString() + ' bytes). Open that file in Microsoft Word to continue editing.';
      } catch (error) {
        nativeEditorStatus.textContent = error?.message || 'The Word DOCX export could not be completed.';
      } finally {
        nativeEditBusy = false;
        exportWordDocx.disabled = false;
        updateNativeHistoryControls();
      }
    });

    applyChanges.addEventListener('click', async () => {
      if (previewMode !== 'html' || nativeEditBusy || !hasNativeChanges || applyChanges.disabled) return;
      if (state.app !== 'pages' || activeDoc() !== currentDocument
          || serializePagesDocument() !== sourceHtmlAtOpen) {
        nativeEditorStatus.textContent = 'The Pages document changed while this preview was open. Close the preview and reopen it before applying.';
        return;
      }
      nativeEditBusy = true;
      updateNativeHistoryControls();
      applyChanges.disabled = true;
      nativeEditorStatus.textContent = 'Checking the exported document for content Pages can preserve…';
      try {
        const exported = await pagesDocumentEngineClient.exportHtmlDocument();
        const sanitizedHtml = safeHtml(exported.html);
        const originalSanitized = safeHtml(sourceHtmlAtOpen || '<p></p>');
        const parsed = new DOMParser().parseFromString(exported.html, 'text/html');
        const originalParsed = new DOMParser().parseFromString(originalSanitized, 'text/html');
        const normalizedSanitized = new DOMParser().parseFromString(sanitizedHtml, 'text/html').body.innerHTML;
        if (parsed.body.innerHTML !== normalizedSanitized) {
          nativeEditorStatus.textContent = 'Pages cannot safely preserve all of this WordCraft HTML yet. Nothing was copied into your document.';
          applyChanges.disabled = false;
          return;
        }
        if (!window.BrightdeskPagesHtmlPreservation?.haveSameStructure?.(originalParsed.body, parsed.body)) {
          nativeEditorStatus.textContent = 'The WordCraft export changed element structure, formatting, links, images or document attributes. Nothing was copied into Pages.';
          applyChanges.disabled = false;
          return;
        }
        const countFeatures = root => ({
          paragraphs: root.querySelectorAll('p').length,
          headings: root.querySelectorAll('h1,h2,h3').length,
          listStructure: root.querySelectorAll('ul,ol,li').length,
          tables: root.querySelectorAll('table,tr,td,th').length,
          inlineFormatting: root.querySelectorAll('strong,b,em,i,u').length,
          pageBreaks: root.querySelectorAll('hr[data-pages-page-break="true"]').length,
          tableOfContents: root.querySelectorAll('.pages-toc').length,
          links: root.querySelectorAll('a[href]').length,
          inlineStyles: root.querySelectorAll('span[style]').length,
          docxSourceMarkers: root.querySelectorAll('[data-bd-docx-source-paragraph]').length,
          images: root.querySelectorAll('img').length
        });
        if (JSON.stringify(countFeatures(originalParsed.body)) !== JSON.stringify(countFeatures(parsed.body))) {
          nativeEditorStatus.textContent = 'The WordCraft conversion changed a Pages structure that this apply step cannot yet verify. Nothing was copied into your document.';
          applyChanges.disabled = false;
          return;
        }
        if (!window.confirm('Apply these WordCraft text changes to the current Brightdesk Pages document? Pages will keep its existing local save and recovery process.')) {
          applyChanges.disabled = false;
          nativeEditorStatus.textContent = 'No changes were copied into Pages.';
          return;
        }

        const previousDocument = clone(currentDocument);
        try {
          currentDocument.html = sanitizedHtml || '<p></p>';
          editor.innerHTML = currentDocument.html;
          paginatePagesDocument();
          currentDocument.html = serializePagesDocument();
          // Keep the retained-source fingerprints as the immutable baseline; the changed HTML hash will no longer match.
          if (!persist()) throw new Error('Pages could not save the applied document locally.');
          if (wordcraftDocumentId) {
            try {
              const appliedSnapshot = await pagesDocumentEngineClient.snapshotDocument();
              await pagesDocumentEngineClient.writeStoredModel({
                documentId: wordcraftDocumentId,
                sourceHtml: currentDocument.html || '<p></p>',
                pageSettings: pageLayout.normalizePageLayout(currentDocument.pageSettings || {}),
                engineDocumentId: pagesDocumentEngineClient.getActiveDocumentId(),
                model: appliedSnapshot.model
              });
            } catch (error) {
              console.warn('The WordCraft model cache could not be updated after applying the Pages document.', error);
            }
          }
          refreshPagesOutline();
          if (!$('pages-find-panel').hidden) refreshPagesFindStatus();
          applyChanges.disabled = true;
          nativeEditorStatus.textContent = 'WordCraft changes were copied into Pages and saved on this device.';
          appliedNativeChangesToPages = true;
          dialog.close();
          setStatus('WordCraft changes applied and saved locally. The retained original Word package is unchanged.');
        } catch (error) {
          Object.assign(currentDocument, previousDocument);
          editor.innerHTML = sourceHtmlAtOpen || '<p></p>';
          paginatePagesDocument();
          currentDocument.html = serializePagesDocument();
          persist();
          throw error;
        }
      } catch (error) {
        console.warn('WordCraft changes could not be applied to Pages.', error);
        nativeEditorStatus.textContent = error?.message || 'The WordCraft changes could not be applied. Your Pages document remains unchanged.';
        applyChanges.disabled = false;
      } finally {
        nativeEditBusy = false;
        updateNativeHistoryControls();
        applyChanges.disabled = !hasNativeChanges;
      }
    });

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'tool';
    close.textContent = 'Close preview';
    close.addEventListener('click', () => dialog.close());
    const cacheClearControls = [];
    if (previewMode === 'html' && wordcraftDocumentId) {
      const clearCachedModel = document.createElement('button');
      clearCachedModel.type = 'button';
      clearCachedModel.className = 'tool pages-wordcraft-cache-remove';
      clearCachedModel.textContent = 'Forget saved WordCraft model';
      clearCachedModel.addEventListener('click', async () => {
        const confirmed = typeof window.confirm === 'function' && window.confirm(
          'Remove the saved WordCraft model for this Pages document? This only deletes the local WordCraft cache. The Pages document and retained original Word package are unchanged.'
        );
        if (!confirmed) return;
        clearCachedModel.disabled = true;
        try {
          const removed = await pagesDocumentEngineClient.removeStoredModel({ documentId: wordcraftDocumentId });
          const message = removed
            ? 'Saved WordCraft model removed. The Pages document and retained original Word package are unchanged.'
            : 'No saved WordCraft model was present. The Pages document and retained original Word package are unchanged.';
          nativeEditorStatus.textContent = message;
          setStatus(removed ? 'Local WordCraft model removed.' : 'No local WordCraft model to remove.');
        } catch (error) {
          nativeEditorStatus.textContent = error?.message || 'The saved WordCraft model could not be removed.';
          setStatus('The local WordCraft model could not be removed. Your Pages document remains unchanged.');
        } finally {
          clearCachedModel.disabled = false;
        }
      });
      cacheClearControls.push(clearCachedModel);
    }
    if (startingSnapshot?.model) {
      await refreshNativeTextControls(startingSnapshot.model);
    } else {
      nativeEditorStatus.textContent = 'Text editing is unavailable for this document snapshot. The read-only WordCraft page preview is still available.';
      nativeEditorPanel.hidden = true;
      exportWordDocx.hidden = true;
    }
    dialog.append(heading, description, note, nativeEditorPanel, pageControls, image, exportWordDocx, applyChanges, ...cacheClearControls, close);
    dialog.addEventListener('close', async () => {
      previewDialogClosed = true;
      dialog?.remove();
      dialog = null;
      if (hasTemporaryDocument) {
        hasTemporaryDocument = false;
        await pagesDocumentEngineClient.closeDocument().catch(error => {
          console.warn('The temporary native preview document could not be closed.', error);
        });
      }
      pagesNativePreviewInProgress = false;
      setStatus(appliedNativeChangesToPages
        ? 'WordCraft changes applied and saved locally. The retained original Word package is unchanged.'
        : 'WordCraft preview closed. Your document remains unchanged.');
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    close.focus();
    setStatus((previewMode === 'docx' ? 'Original Word package preview ready · ' : 'WordCraft Pages preview ready · ')
      + layout.pageCount + ' page(s)');
  } catch (error) {
    console.warn('The optional native Pages preview could not be created.', error);
    if (hasTemporaryDocument) {
      await pagesDocumentEngineClient.closeDocument().catch(() => {});
      hasTemporaryDocument = false;
    }
    dialog?.remove();
    pagesNativePreviewInProgress = false;
    setStatus('WordCraft preview unavailable. Your document remains unchanged.');
  }
}

function renderToolbar() {
  const toolbar = $('toolbar'); toolbar.innerHTML = ''; renderRibbonTabs();
  const label = (key) => t(`common.${key}`);
  const group = (key) => ribbonGroup(toolbar, pagesRibbonIcons.captionFor(key, label));
  const findToolIcon = launchAppId === 'pages' ? pagesRibbonIcons.createLookup(label) : () => null;
  const addButton = (container, label, action, title = label) => {
    const button = document.createElement('button'); button.className = 'tool'; button.textContent = label; button.title = title;
    pagesRibbonIcons.decorateTool(button, label, findToolIcon(label));
    button.addEventListener('pointerdown', () => rememberPagesEditorSelection(true));
    button.addEventListener('click', action); container.append(button); return button;
  };
  const app = state.app, tab = state.ribbonTab;
  if (app === 'pages') {
    if (pagesOwnRibbon?.isOwnKey(tab)) {
      pagesOwnRibbon.draw(pagesRibbonModel(), tab, {
        group: name => {
          const commands = ribbonGroup(toolbar, name);
          commands.parentElement.querySelector('.ribbon-group-label').dataset.ownWords = '';
          return commands;
        },
        button: (place, caption) => {
          const button = addButton(place, caption, () => window.BrightdeskShortcuts.pressButton(caption));
          button.classList.add('bd-own-command');
          // Every command on your own tab shows its picture and its name, so the tab reads the same all the way along.
          const entry = findToolIcon(caption);
          if (entry && entry.layout !== 'large') {
            button.classList.remove(`tool-${entry.layout}`);
            button.removeAttribute('aria-label');
            pagesRibbonIcons.decorateTool(button, caption, { ...entry, layout: 'large' });
          }
        },
        note: words => {
          const note = document.createElement('p');
          note.className = 'pages-own-ribbon-note';
          note.textContent = words;
          ribbonGroup(toolbar, '').append(note);
        }
      });
    } else if (tab === 'home' && launchAppId === 'pages') addPagesHomeRibbon(toolbar);
    else if (tab === 'developer') {
      addPagesMacroTools(toolbar);
      addPagesFormTools(toolbar);
    }
    else if (tab === 'help') addPagesHelpRibbon(toolbar);
    else if (tab === 'mailings') addPagesMailingsRibbon(toolbar);
    else if (launchAppId === 'pages' && tab === 'insert') addPagesInsertRibbon(toolbar);
    else if (launchAppId === 'pages' && tab === 'layout') addPagesLayoutRibbon(toolbar);
    else if (launchAppId === 'pages' && tab === 'references') addPagesReferencesRibbon(toolbar);
    else if (launchAppId === 'pages' && tab === 'review') addPagesReviewRibbon(toolbar);
    else if (launchAppId === 'pages' && tab === 'table') addPagesTableRibbon(toolbar);
    else if (tab === 'home') {
      addPagesFontControls(toolbar);
      const font = group('text');
      [[label('bold'),'bold'],[label('italic'),'italic'],[label('underline'),'underline'],[label('heading1'),'heading'],[label('heading2'),'subheading']].forEach(([label, cmd]) => addButton(font, label, () => {
        editor.focus(); if (cmd === 'heading') document.execCommand('formatBlock', false, 'H1'); else if (cmd === 'subheading') document.execCommand('formatBlock', false, 'H2'); else document.execCommand(cmd); persist(); refreshPagesOutline();
      }, label));
      addPagesStylesGallery(toolbar);
      const para = group('paragraph');
      addButton(para, label('bullets'), () => { editor.focus(); document.execCommand('insertUnorderedList'); persist(); });
      addButton(para, label('numbering'), () => { editor.focus(); document.execCommand('insertOrderedList'); persist(); });
      addButton(para, label('quote'), () => { editor.focus(); document.execCommand('formatBlock', false, 'BLOCKQUOTE'); persist(); });
      [[label('alignLeft'),'justifyLeft'],[label('centre'),'justifyCenter'],[label('alignRight'),'justifyRight']].forEach(([label, command]) => addButton(para, label, () => { editor.focus(); document.execCommand(command); persist(); }));
      const edit = group('editing');
      addButton(edit, 'Find & Replace', openPagesFindPanel, 'Find and replace text in this document');
      addButton(edit, label('undo'), () => { editor.focus(); document.execCommand('undo'); persist(); });
      addButton(edit, label('redo'), () => { editor.focus(); document.execCommand('redo'); persist(); });
      addButton(group('export'), label('pdf'), exportPdf, 'Export as PDF');
    } else if (tab === 'insert') {
      const insert = group('tools');
      addButton(insert, label('table'), () => { editor.focus(); document.execCommand('insertHTML', false, '<table><tbody><tr><td> </td><td> </td></tr><tr><td> </td><td> </td></tr></tbody></table><p></p>'); persist(); });
      addButton(insert, label('horizontalLine'), () => { editor.focus(); document.execCommand('insertHorizontalRule'); persist(); });
      addButton(insert, label('date'), () => { editor.focus(); document.execCommand('insertText', false, new Date().toLocaleDateString()); persist(); });
      addButton(insert, 'Page break', insertPagesPageBreak, 'Start a new page at this point');
    } else if (tab === 'design') {
      addPagesDesignGallery(toolbar);
      addPagesWatermarkControl(toolbar);
    } else if (tab === 'layout') {
      const layout = group('paragraph');
      [[label('alignLeft'),'justifyLeft'],[label('centre'),'justifyCenter'],[label('alignRight'),'justifyRight'],[label('justify'),'justifyFull']].forEach(([label, command]) => addButton(layout, label, () => { editor.focus(); document.execCommand(command); persist(); }));
      const page = group('Page setup');
      const addPageSelect = (caption, key, options) => {
        const wrap = document.createElement('label'); wrap.className = 'page-setting'; wrap.textContent = caption;
        const select = document.createElement('select'); select.className = 'page-setting-select'; select.setAttribute('aria-label', caption);
        options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.append(option); });
        const current = pageLayout.normalizePageLayout(activeDoc().pageSettings || {}); select.value = current[key];
        select.addEventListener('change', () => { const next = pageLayout.normalizePageLayout({ ...activeDoc().pageSettings, [key]: select.value }); activeDoc().pageSettings = next; applyPageLayout(); activeDoc().html = serializePagesDocument(); persist(); });
        wrap.append(select); page.append(wrap);
      };
      addPageSelect('Paper', 'size', Object.entries(pageLayout.PAGE_SIZES).map(([id, size]) => [id, size.label]));
      addPageSelect('Orientation', 'orientation', [['portrait','Portrait'],['landscape','Landscape']]);
      addPageSelect('Margins', 'margin', [['normal','Normal'],['narrow','Narrow'],['moderate','Moderate'],['wide','Wide'],['none','No margins']]);
    } else if (tab === 'references') {
      const references = group('Document references');
      addButton(references, 'Table of contents', insertOrUpdatePagesTableOfContents, 'Insert or update a linked table of contents from document headings');
    } else if (tab === 'review') {
      const review = group('proofing');
      addButton(review, label('wordCount'), () => { const count = (editor.innerText.trim().match(/\S+/g) || []).length; setStatus(`${count} ${t('common.words')}`); });
      addButton(review, label('spellCheck'), () => { editor.spellcheck = !editor.spellcheck; setStatus(`Spell check ${editor.spellcheck ? 'on' : 'off'}`); });
      const aloud = group('Read Aloud');
      addButton(aloud, 'Read aloud / Pause', togglePagesReadAloud, 'Start, pause or resume using a local system voice only');
      addButton(aloud, 'Stop', () => stopPagesReadAloud(), 'Stop reading the document');
    } else {
      if (launchAppId === 'pages') addPagesViewsGroup(toolbar);
      const view = group('zoom');
      if (state.documentEngineCapabilities?.enabled === true) {
        const retainedDocx = typeof activeDoc().docxSourceId === 'string' && /^[a-f0-9]{64}$/.test(activeDoc().docxSourceId);
        addButton(view, 'WordCraft Pages preview', () => openPagesNativeEnginePreview('html'),
          'Render the current Pages editor content as a structured WordCraft document, including supported formatting and tables.');
        if (retainedDocx) {
          addButton(view, 'Original Word package preview', () => openPagesNativeEnginePreview('docx'),
            'Compare the retained original DOCX package separately from your current Pages edits.');
        }
      }
      const appearance = group('Appearance');
      [['Light', 'light', 'Use light windows'], ['Dark', 'dark', 'Use dark windows. Document pages stay light'],
        ['Match my computer', 'system', 'Follow the light or dark setting on this computer']].forEach(([caption, choice, hint]) => {
        const themeButton = addButton(appearance, caption, () => setPagesTheme(choice), hint);
        themeButton.setAttribute('aria-pressed', String(state.theme === choice));
      });
      addButton(view, label('zoomOut'), () => changeEditorZoom(-10)); addButton(view, '100%', () => { state.editorZoom = 100; applyEditorZoom(); }); addButton(view, label('zoomIn'), () => changeEditorZoom(10));
      const rulerButton = addButton(view, 'Show ruler', () => {
        state.showRuler = !state.showRuler;
        updatePagesRuler();
        renderToolbar();
      }, 'Show or hide the document ruler');
      rulerButton.setAttribute('aria-pressed', String(state.showRuler));
      rulerButton.classList.toggle('is-selected', state.showRuler);
      if (launchAppId === 'pages') {
        const paneButton = addButton(view, 'Navigation pane', () => setPagesNavigationOpen(!pagesNavigationIsOpen()), 'Show or hide headings, pages and search results');
        paneButton.setAttribute('aria-pressed', String(pagesNavigationIsOpen()));
        const splitButton = addButton(view, 'Split', togglePagesSplit, 'See two places of this document at the same time');
        splitButton.setAttribute('aria-pressed', String(pagesIsSplit()));
      }
      if (launchAppId === 'pages') addButton(view, label('focusMode'), togglePagesFocusMode);
      else addButton(view, label('focusMode'), () => { state.focusMode = !state.focusMode; $('workspace').classList.toggle('focus-mode', state.focusMode);
    $('workspace').classList.toggle('todo-mode', state.app === 'todo'); });
    }
  } else if (app === 'sheets') {
    if (tab === 'home') {
      const cell = group('cell');
      const ref = document.createElement('span'); ref.className = 'cell-ref'; ref.textContent = `${letter(state.selectedCell.col)}${state.selectedCell.row + 1}`; cell.append(ref);
      const formula = document.createElement('input'); formula.id = 'formula-input'; formula.className = 'formula-input'; formula.placeholder = label('enterValue'); formula.value = cellRaw(state.selectedCell.row, state.selectedCell.col);
      formula.addEventListener('change', () => { setCell(state.selectedCell.row, state.selectedCell.col, formula.value); refreshSheetValues(); }); cell.append(formula);
      const grid = group('cells'); addButton(grid, `+ ${label('row')}`, () => addSheetRow()); addButton(grid, `+ ${label('column')}`, () => addSheetColumn());
    } else if (tab === 'insert') {
      const insert = group('tools'); addButton(insert, label('newRow'), addSheetRow); addButton(insert, label('newColumn'), addSheetColumn);
    } else if (tab === 'formulas') {
      const fn = group('functions');
      ['SUM','AVERAGE','MIN','MAX','COUNT'].forEach(name => addButton(fn, name, () => insertColumnFormula(name), `Insert ${name} formula for the selected column`));
    } else if (tab === 'data') {
      const data = group('sort');
      addButton(data, label('sortAZ'), () => sortSheetColumn(false)); addButton(data, label('sortZA'), () => sortSheetColumn(true));
    } else {
      const view = group('zoom');
      addButton(view, label('zoomOut'), () => changeSheetZoom(-10)); addButton(view, `${state.sheetZoom}%`, () => { state.sheetZoom = 100; applySheetZoom(); }); addButton(view, label('zoomIn'), () => changeSheetZoom(10));
    }
  } else if (app === 'slides') {
    if (tab === 'home') {
      const slides = group('slides'); addButton(slides, label('newSlide'), addSlide); addButton(slides, label('duplicate'), duplicateSlide); addButton(slides, label('delete'), deleteSlide);
    } else if (tab === 'insert') {
      const insert = group('slideContent'); addButton(insert, label('titleSlide'), () => addSlideWithContent('Title', 'Add a subtitle')); addButton(insert, label('textSlide'), () => addSlideWithContent('New section', 'Add your points here'));
    } else if (tab === 'design') {
      const design = group('themes');
      [['Lavender','lavender'],['Midnight','midnight'],['Paper','paper']].forEach(([label, theme]) => addButton(design, label, () => setSlideTheme(theme)));
    } else if (tab === 'slideShow') {
      const show = group('startPresentation'); addButton(show, label('fromCurrentSlide'), presentSlides);
    } else {
      const view = group('zoom'); addButton(view, label('fitSlide'), () => { slideWrap.scrollTop = 0; setStatus('Slide fitted to workspace'); });
      addButton(view, label('slideCount'), () => setStatus(`${activeDoc().slides.length} slides`));
    }
  } else if (app === 'notes') {
    if (tab === 'home') {
      const note = group('note'); addButton(note, label('exportNote'), exportCurrent);
      addButton(note, label('clearNote'), () => { if (confirm('Clear this note?')) { $('notes-editor').value = ''; activeDoc().text = ''; persist(); } });
    } else if (tab === 'insert') {
      const insert = group('tools');
      addButton(insert, label('date'), () => insertNoteText(new Date().toLocaleDateString()));
      addButton(insert, label('divider'), () => insertNoteText('\n\n---\n\n'));
      addButton(insert, label('checklistItem'), () => insertNoteText('\n☐ '));
    } else {
      const view = group('zoom'); addButton(view, label('focusMode'), () => { state.focusMode = !state.focusMode; $('workspace').classList.toggle('focus-mode', state.focusMode); });
    }
  } else if (genericConfigs[app]) {
    const tools = group('tools');
    addButton(tools, 'New section', () => { editor.focus(); document.execCommand('insertHTML', false, '<h2>New section</h2><p>Start writing here.</p>'); persist(); });
    addButton(tools, 'Checklist', () => { editor.focus(); document.execCommand('insertHTML', false, '<p>☐ Task</p>'); persist(); });
    addButton(tools, 'Date', () => { editor.focus(); document.execCommand('insertText', false, new Date().toLocaleDateString()); persist(); });
    addButton(tools, 'Export PDF', exportPdf, 'Export the current Brightdesk module document as PDF');
  }
  if (state.installedDictionaries.length) {
    const dictionaryTools = ribbonGroup(toolbar, 'Dictionary');
    addButton(dictionaryTools, 'Check spelling', checkCurrentDocumentSpelling, 'Check this document with the selected open-source dictionary');
  }
  // The ribbon gets smaller instead of scrolling when the window is narrow.
  const ribbonFit = window.BrightdeskPagesRibbonFit;
  if (launchAppId === 'pages' && ribbonFit) {
    ribbonFit.watch(toolbar);
    ribbonFit.fitToWidth(toolbar);
  }
}
function addSheetRow() { const cells = activeDoc().cells; cells.push(Array(cells[0]?.length || 12).fill('')); renderSheet(); persist(); }
function addSheetColumn() { activeDoc().cells.forEach(row => row.push('')); renderSheet(); persist(); }
function insertColumnFormula(name) {
  const { row, col } = state.selectedCell; const column = letter(col);
  const start = row > 0 ? 1 : 2; const end = row > 0 ? row : Math.max(6, row + 6);
  const value = `=${name}(${column}${start}:${column}${end})`; setCell(row, col, value); renderSheet();
}
function sortSheetColumn(descending) {
  const col = state.selectedCell.col;
  activeDoc().cells.sort((a, b) => {
    const av = String(a[col] ?? '').toLocaleLowerCase(), bv = String(b[col] ?? '').toLocaleLowerCase();
    const an = Number(av), bn = Number(bv);
    const result = av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn) ? an - bn : av.localeCompare(bv);
    return descending ? -result : result;
  }); renderSheet(); persist();
}
function updatePagesRuler() {
  const wrap = $('pages-ruler-wrap');
  if (!wrap || !pageLayout) return;
  const visible = state.app === 'pages' && state.showRuler;
  wrap.hidden = !visible;
  if (!visible) return;

  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  const dimensions = pageLayout.getPageDimensions(settings);
  const margin = pageLayout.PAGE_MARGINS[settings.margin];
  const ruler = $('pages-ruler');
  ruler.style.width = `${dimensions.width}px`;
  ruler.style.maxWidth = 'calc(100% - 40px)';
  $('pages-ruler-left-margin').style.width = `${margin / dimensions.width * 100}%`;
  $('pages-ruler-right-margin').style.width = `${margin / dimensions.width * 100}%`;

  const ticks = $('pages-ruler-ticks');
  ticks.replaceChildren();
  const inInches = pagesAdvancedOptions?.is('units') === 'in';
  for (const mark of pageLayout.getRulerMarks(settings, inInches ? 'in' : 'cm')) {
    const tick = document.createElement('span');
    tick.className = mark.major ? 'pages-ruler-tick is-major' : 'pages-ruler-tick';
    tick.style.left = `${mark.position / dimensions.width * 100}%`;
    tick.setAttribute('aria-label', `${mark.value} ${inInches ? 'inches' : 'centimetres'}`);
    if (mark.label) {
      const label = document.createElement('span');
      label.className = 'pages-ruler-label';
      label.textContent = mark.label;
      tick.append(label);
    }
    ticks.append(tick);
  }
  ruler.setAttribute('aria-label', inInches ? 'Document ruler' : `Horizontal ruler in centimetres for ${settings.size} ${settings.orientation === 'landscape' ? 'Landscape' : 'Portrait'}`);
}

let pagesPaginationTimer = null;
let pagesStatusFrame = null;

// The real document while Mailings shows its letters in the window to print them. Saving must never read the letters.
let pagesHeldHtml = null;

function serializePagesDocument() {
  if (pagesHeldHtml !== null) return pagesHeldHtml;
  const output = document.createElement('div');
  for (const node of [...editor.childNodes]) {
    if (node.nodeType === Node.ELEMENT_NODE && node.classList.contains('pages-document-page')) {
      for (const child of [...node.childNodes]) output.append(child.cloneNode(true));
    } else {
      output.append(node.cloneNode(true));
    }
  }
  if (typeof joinPagesTables === 'function') joinPagesTables(output);
  if (typeof cleanPagesFields === 'function') cleanPagesFields(output);
  // This mark only tells the screen which lines run across the columns.
  return output.innerHTML.replaceAll(' data-pages-across=""', '');
}

function getPagesSourceNodes() {
  const source = [];
  for (const child of [...editor.childNodes]) {
    if (child.nodeType === Node.ELEMENT_NODE && child.classList.contains('pages-document-page')) {
      source.push(...child.childNodes);
    } else {
      source.push(child);
    }
  }

  const nodes = [];
  for (const node of source) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.nodeValue.trim()) continue;
      const paragraph = document.createElement('p');
      paragraph.textContent = node.nodeValue;
      node.parentNode?.replaceChild(paragraph, node);
      nodes.push(paragraph);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      nodes.push(node);
    }
  }

  // Keep explicit breaks between top-level blocks, not inside editable paragraphs.
  for (let index = 0; index < nodes.length; index++) {
    const block = nodes[index];
    if (block.tagName === 'HR' || typeof block.querySelectorAll !== 'function') continue;
    const nestedBreaks = [...block.querySelectorAll('hr[data-pages-page-break="true"]')];
    for (const marker of nestedBreaks) {
      marker.remove();
      nodes.splice(index + 1, 0, marker);
      index++;
    }
  }
  return nodes;
}

function makePagesMeasurer(contentWidth) {
  const measurer = document.createElement('div');
  measurer.className = 'editor pages-page-measurer';
  // The same style set as the pages, so headings and spacing have their real size.
  const editorStyle = getComputedStyle(editor.querySelector('.pages-document-page') || editor);
  Object.assign(measurer.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    width: `${contentWidth}px`,
    minWidth: `${contentWidth}px`,
    maxWidth: `${contentWidth}px`,
    minHeight: '0',
    height: 'auto',
    padding: '0',
    margin: '0',
    overflow: 'visible',
    display: 'block',
    flex: 'none',
    visibility: 'hidden',
    pointerEvents: 'none',
    fontFamily: editorStyle.fontFamily,
    fontSize: editorStyle.fontSize,
    lineHeight: editorStyle.lineHeight
  });
  document.body.append(measurer);
  return measurer;
}

function measurePagesFlowNotes(node, settings) {
  const measurer = makePagesMeasurer(Math.max(80, pageLayout.getPageDimensions(settings).width - pageLayout.PAGE_MARGINS[settings.margin] * 2));
  try { return measurePagesNotes(node, measurer); } finally { measurer.remove(); }
}

function measurePagesDocumentBlocks(items, settings) {
  const dimensions = pageLayout.getPageDimensions(settings);
  const margin = pageLayout.PAGE_MARGINS[settings.margin];
  const contentWidth = Math.max(80, dimensions.width - margin * 2);
  const measurer = makePagesMeasurer(contentWidth);
  try {
    return items.map(item => {
      measurer.replaceChildren(item.node.cloneNode(true));
      const measured = measurer.firstElementChild;
      if (!measured) return { ...item, height: 0 };
      const notesHeight = item.node.querySelector?.('.pages-footnote') ? measurePagesNotes(item.node, measurer) : 0;
      if (notesHeight) measurer.replaceChildren(measured);
      const rect = measured.getBoundingClientRect();
      const style = getComputedStyle(measured);
      return { ...item, notesHeight, height: rect.height, gapBefore: Number.parseFloat(style.marginTop) || 0, gapAfter: Number.parseFloat(style.marginBottom) || 0 };
    }).flatMap(item => launchAppId === 'pages' ? cutPagesTables([item], measurer) : [item]);
  } finally {
    measurer.remove();
  }
}

// "Start typing here…" belongs to a document with nothing in it, and goes away with the first letter.
function showPagesHint() {
  const pages = editor.querySelectorAll('.pages-document-page');
  const line = pages.length === 1 && pages[0].childNodes.length === 1 ? pages[0].firstChild : null;
  const blank = line?.nodeName === 'P' && line.childNodes.length === 1 && line.firstChild.nodeName === 'BR';
  pages.forEach(page => page.classList.toggle('is-blank', blank));
}

// A heading is not left alone at the bottom of a page. An empty one is only a line.
function isPagesHeading(node) {
  return /^H[1-6]$/.test(node.nodeName) && node.textContent.trim() !== '';
}

function paginatePagesDocument() {
  if (state.app !== 'pages' || !pageLayout || !pagePagination) return 0;
  const selection = window.getSelection();
  // Plain places, not a Range: a Range lets go of its place when the words it is in are moved.
  const held = selection?.rangeCount && editor.contains(selection.anchorNode)
    ? [selection.anchorNode, selection.anchorOffset, selection.focusNode, selection.focusOffset]
    : null;
  const existingPages = [...editor.children].filter(node => node.classList.contains('pages-document-page'));
  numberPagesNotes();
  if (launchAppId === 'pages') { refreshPagesLooks(); refreshPagesExtras(); refreshPagesParts(); refreshPagesSums(); dressPagesTables(); hyphenatePages(); layoutPagesTabs(); }
  const allNodes = getPagesSourceNodes();
  if (!allNodes.length) {
    // The caret needs a line to stand in. Without one nothing can be typed in a new document.
    const line = document.createElement('p');
    line.append(document.createElement('br'));
    (existingPages[0] || editor).append(line);
    allNodes.push(line);
  }
  // The rest of a table on a later page belongs to the table where it starts.
  const sourceNodes = launchAppId === 'pages' ? firstPagesTables(allNodes, pagesNeedFlow()) : allNodes;
  const flowItems = [];
  let pendingBreaks = [];
  let orphanBreaks = [];

  for (const node of sourceNodes) {
    if (node.nodeType === Node.ELEMENT_NODE && node.matches('hr[data-pages-page-break="true"]')) {
      pendingBreaks.push(node);
      continue;
    }
    flowItems.push({
      node,
      height: 0,
      keepWithNext: isPagesHeading(node),
      pageBreakBefore: pendingBreaks.length > 0,
      leadingBreaks: pendingBreaks,
      trailingBreaks: []
    });
    pendingBreaks = [];
  }
  if (pendingBreaks.length) {
    if (flowItems.length) flowItems[flowItems.length - 1].trailingBreaks.push(...pendingBreaks);
    else orphanBreaks = pendingBreaks;
  }

  const documentSettings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  const availableHeight = Math.max(80, pageLayout.getPageDimensions(documentSettings).height - pageLayout.PAGE_MARGINS[documentSettings.margin] * 2);
  // Columns, sections and pictures with text beside them need the real layout. Other documents take the quick way.
  const flowing = launchAppId === 'pages' && pagesNeedFlow() ? pagesFlowItems(sourceNodes) : null;
  const measured = flowing ? flowing.items : measurePagesDocumentBlocks(flowItems, documentSettings);
  if (flowing) orphanBreaks = flowing.orphans;
  const flowPages = flowing ? fillPagesFlow(measured, () => makePagesMeasurer(80), node => measurePagesFlowNotes(node, documentSettings)) : null;
  const groups = flowPages ? flowPages.map(page => page.items) : pagePagination.paginateBlocks(measured, availableHeight);
  const pageGroups = groups.length ? groups : [[]];
  const tableParts = sharePagesTables(pageGroups, measured);
  // When every line stays on its page nothing is moved, so the caret, the selection and Undo are left alone.
  const contentsOf = (indices, pageIndex) => [
    ...indices.flatMap((index, at) => {
      const block = measured[index];
      if (!block) return [];
      // All rows of a table on one page are one table.
      const isSame = at > 0 && block.table && measured[indices[at - 1]]?.table === block.table;
      return [...block.leadingBreaks, ...(isSame ? [] : [tableParts.get(block.table)?.get(pageIndex) || block.node]), ...block.trailingBreaks];
    }),
    ...(pageIndex === 0 ? orphanBreaks : [])
  ];
  const settled = editor.childNodes.length === existingPages.length && existingPages.length === pageGroups.length &&
    pageGroups.every((indices, pageIndex) => {
      const wanted = contentsOf(indices, pageIndex);
      const there = [...existingPages[pageIndex].childNodes].filter(node => node.nodeType !== Node.TEXT_NODE || node.nodeValue.trim());
      return wanted.length === there.length && wanted.every((node, at) => node === there[at]);
    });

  editor.style.width = '100%';
  editor.style.maxWidth = 'none';
  editor.style.minHeight = '0';
  editor.style.height = 'auto';
  editor.style.padding = '0';
  editor.style.margin = '0';
  editor.style.background = 'transparent';
  editor.style.border = '0';
  editor.style.boxShadow = 'none';
  editor.style.display = 'flex';
  editor.style.flexDirection = 'column';
  editor.style.alignItems = 'center';
  editor.style.gap = '24px';
  editor.style.overflow = 'visible';

  pageGroups.forEach((indices, pageIndex) => {
    const page = settled ? existingPages[pageIndex] : document.createElement('div');
    const turn = flowPages?.[pageIndex]?.turn;
    const settings = turn ? { ...documentSettings, orientation: turn } : documentSettings;
    const dimensions = pageLayout.getPageDimensions(settings);
    page.className = 'pages-document-page';
    page.setAttribute('role', 'group');
    page.setAttribute('aria-label', `Page ${pageIndex + 1}`);
    page.dataset.pageNumber = String(pageIndex + 1);
    // Lets dark mode show a matching dark page (pages-look.css). Not part of the document.
    page.dataset.pageColor = pagesStyleSets.normalizePageColor(activeDoc().pageColor);
    page.dataset.pageBorder = pagesStyleSets.normalizePageBorder(activeDoc().pageBorder);
    const watermark = pagesStyleSets.normalizeWatermark(activeDoc().watermark);
    if (watermark !== 'none') page.dataset.watermark = watermark;
    else delete page.dataset.watermark;
    
    page.setAttribute('data-placeholder', editor.getAttribute('data-placeholder') || 'Start writing…');
    page.style.setProperty('--pages-hint', JSON.stringify(page.getAttribute('data-placeholder')));
    const pageStyle = pageLayout.getPageStyle(settings);
    Object.assign(page.style, pageStyle, {
      background: pagesStyleSets.getPageColor(activeDoc().pageColor),
      border: pagesStyleSets.getPageBorder(activeDoc().pageBorder),
      height: `${dimensions.height}px`,
      minHeight: `${dimensions.height}px`,
      margin: '0 auto',
      flex: '0 0 auto',
      overflow: 'visible',
      position: 'relative'
    });
    if (launchAppId === 'pages') dressPagesPage(page, flowPages?.[pageIndex], indices.map(index => measured[index]));
    if (!settled) {
      editor.append(page);
      page.append(...contentsOf(indices, pageIndex));
    }
    showPagesRunning(page, pageIndex + 1, pageGroups.length);
    page.classList.remove('is-overflowing');
    // One long paragraph in columns: the page grows until the last column is inside it.
    for (let more = 1; more < 40 && page.scrollWidth > page.clientWidth + 1 && flowPages?.[pageIndex]?.columns > 1; more++) page.style.height = `${dimensions.height + more * 100}px`;
    if (page.scrollHeight > page.clientHeight + 1) {
      page.classList.add('is-overflowing');
      page.style.height = `${page.scrollHeight}px`;
      page.style.minHeight = `${page.scrollHeight}px`;
    }
  });

  if (launchAppId === 'pages') { dressPagesTables(); if (settled) placePagesLineNumbers(); }
  showPagesHint();
  if (settled) return pageGroups.length;
  existingPages.forEach(page => page.remove());
  showPagesHint();
  if (launchAppId === 'pages') placePagesLineNumbers();
  if (held && editor.contains(held[0]) && editor.contains(held[2])) selection.setBaseAndExtent(...held);
  return pageGroups.length;
}

function schedulePagesPagination() {
  if (state.app !== 'pages') return;
  if (pagesPaginationTimer) clearTimeout(pagesPaginationTimer);
  pagesPaginationTimer = setTimeout(() => {
    pagesPaginationTimer = null;
    if (state.app !== 'pages') return;
    paginatePagesDocument();
    activeDoc().html = serializePagesDocument();
    persist();
    refreshPagesOutline();
    updatePagesStatusBar();
    if (!$('pages-find-panel').hidden) refreshPagesFindStatus();
  }, 180);
}

function insertPagesPageBreak() {
  editor.focus();
  let selection = window.getSelection();
  let range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!range || !editor.contains(range.commonAncestorContainer)) {
    range = document.createRange();
    const lastPage = editor.querySelector('.pages-document-page:last-child');
    if (lastPage?.lastChild) range.selectNodeContents(lastPage.lastChild);
    else range.selectNodeContents(editor);
    range.collapse(false);
    selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  range.deleteContents();
  const marker = document.createElement('hr');
  marker.setAttribute('data-pages-page-break', 'true');
  range.insertNode(marker);
  const page = marker.closest('.pages-document-page');
  let topBlock = marker;
  while (topBlock.parentElement && topBlock.parentElement !== page) topBlock = topBlock.parentElement;
  if (page && topBlock !== marker && topBlock.parentElement === page) topBlock.after(marker);
  const caret = document.createRange();
  caret.setStartAfter(marker);
  caret.collapse(true);
  selection.removeAllRanges();
  selection.addRange(caret);
  activeDoc().html = serializePagesDocument();
  persist();
  schedulePagesPagination();
}

function applyPageLayout() {
  if (!pageLayout || state.app !== 'pages') return;
  applyPagesExtras();
  applyPagesDocumentDesign();
  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  activeDoc().pageSettings = settings;
  paginatePagesDocument();
  updatePagesRuler();
  updatePagesStatusBar();
}
function changeEditorZoom(delta) { state.editorZoom = pagesAccessibility.clampZoom(state.editorZoom + delta); applyEditorZoom(); }
// Zoom enlarges the whole page on screen. Text sizes, page breaks and print-outs stay the same.
function applyEditorZoom() { editor.style.zoom = String(state.editorZoom / 100); $('pages-ruler').style.zoom = String(state.editorZoom / 100); setStatus(`Document zoom ${state.editorZoom}%`); updatePagesStatusBar(); }
function changeSheetZoom(delta) { state.sheetZoom = Math.max(70, Math.min(160, state.sheetZoom + delta)); applySheetZoom(); }
function applySheetZoom() { sheetWrap.style.zoom = `${state.sheetZoom}%`; setStatus(`Sheet zoom ${state.sheetZoom}%`); }
function insertNoteText(value) { const input = $('notes-editor'); const start = input.selectionStart, end = input.selectionEnd; input.setRangeText(value, start, end, 'end'); activeDoc().text = input.value; persist(); input.focus(); }
function addSlideWithContent(title, body) { activeDoc().slides.push({ title, body }); activeDoc().current = activeDoc().slides.length - 1; renderSlides(); renderToolbar(); persist(); }
function setSlideTheme(theme) { state.slideTheme = theme; renderSlides(); setStatus(`${theme[0].toUpperCase()}${theme.slice(1)} theme selected`); }
function setCell(row,col,value) { while (activeDoc().cells.length <= row) activeDoc().cells.push([]); while (activeDoc().cells[row].length <= col) activeDoc().cells[row].push(''); activeDoc().cells[row][col]=value; persist(); }
function refreshSheetValues() {
  sheetWrap.querySelectorAll('input.grid-cell').forEach(input => {
    if (document.activeElement === input) return;
    const row = Number(input.dataset.row), col = Number(input.dataset.col);
    input.value = String(cellNumeric(row, col));
  });
  const formula = $('formula-input');
  if (formula && document.activeElement !== formula) formula.value = cellRaw(state.selectedCell.row, state.selectedCell.col);
}
function renderSheet() {
  const rows = activeDoc().cells || (activeDoc().cells = clone(defaults.sheets.cells));
  const maxCols = Math.max(12, ...rows.map(r=>r.length));
  const table = document.createElement('table'); table.className='sheet';
  const thead = document.createElement('thead'), head = document.createElement('tr'); const corner=document.createElement('th'); corner.textContent=''; head.append(corner);
  for(let c=0;c<maxCols;c++){const th=document.createElement('th');th.textContent=letter(c);head.append(th);} thead.append(head); table.append(thead);
  const tbody=document.createElement('tbody');
  rows.forEach((row,r)=>{const tr=document.createElement('tr'),th=document.createElement('th');th.textContent=String(r+1);tr.append(th);
    for(let c=0;c<maxCols;c++){const td=document.createElement('td'),input=document.createElement('input');input.className='grid-cell';input.value=String(cellNumeric(r,c));input.dataset.row=r;input.dataset.col=c;input.setAttribute('aria-label',`${letter(c)}${r+1}`);input.lang=state.proofingLanguage;
      input.addEventListener('focus',()=>{state.selectedCell={row:r,col:c};renderToolbar();});
      input.addEventListener('change',()=>{setCell(r,c,input.value);refreshSheetValues();});
      input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();setCell(r,c,input.value);const next=sheetWrap.querySelector(`input[data-row="${r+1}"][data-col="${c}"]`);next?.focus();refreshSheetValues();}});td.append(input);tr.append(td);}
    tbody.append(tr);
  }); table.append(tbody); sheetWrap.innerHTML=''; sheetWrap.append(table);
}
function renderSlides() {
  const doc=activeDoc(); if(!Array.isArray(doc.slides)||!doc.slides.length)doc.slides=[{title:t('common.newSlide'),body:''}];
  doc.current=Math.min(Math.max(0,doc.current||0),doc.slides.length-1); const slide=doc.slides[doc.current];
  slideWrap.innerHTML='';
  const stage=document.createElement('div');stage.className=`slide-stage theme-${state.slideTheme}`;
  const title=document.createElement('textarea');title.className='slide-title';title.value=slide.title||'';title.setAttribute('aria-label','Slide title');title.lang=state.proofingLanguage;
  const body=document.createElement('textarea');body.className='slide-body';body.value=slide.body||'';body.setAttribute('aria-label','Slide text');body.lang=state.proofingLanguage;
  title.addEventListener('input',()=>{slide.title=title.value;persist();});body.addEventListener('input',()=>{slide.body=body.value;persist();});
  stage.append(title,body);
  const controls=document.createElement('div');controls.className='slide-controls';
  const prev=document.createElement('button');prev.textContent='← Previous';prev.disabled=doc.current===0;prev.onclick=()=>{doc.current--;renderSlides();renderToolbar();};
  const count=document.createElement('span');count.textContent=`Slide ${doc.current+1} of ${doc.slides.length}`;
  const next=document.createElement('button');next.textContent='Next →';next.disabled=doc.current===doc.slides.length-1;next.onclick=()=>{doc.current++;renderSlides();renderToolbar();};
  controls.append(prev,count,next);slideWrap.append(stage,controls);
}
function addSlide(){activeDoc().slides.push({title:`Slide ${activeDoc().slides.length+1}`,body:''});activeDoc().current=activeDoc().slides.length-1;renderSlides();renderToolbar();persist();}
function duplicateSlide(){const d=activeDoc(),copy=clone(d.slides[d.current]);d.slides.splice(d.current+1,0,copy);d.current++;renderSlides();renderToolbar();persist();}
function deleteSlide(){const d=activeDoc();if(d.slides.length===1){alert('A presentation needs at least one slide.');return;}d.slides.splice(d.current,1);d.current=Math.max(0,d.current-1);renderSlides();renderToolbar();persist();}
function presentSlides() {
  const d = activeDoc();
  let i = d.current;
  const overlay = document.createElement('div');
  overlay.className = 'presentation-overlay bd-motion-overlay';
  overlay.dataset.state = 'closed';

  const slide = document.createElement('div');
  slide.className = 'presentation-slide';
  const title = document.createElement('h1');
  const body = document.createElement('p');
  const footer = document.createElement('div');
  footer.className = 'presentation-footer';
  footer.textContent = 'Click or press an arrow key to move · Esc to exit';
  slide.append(title, body, footer);
  overlay.append(slide);
  document.body.append(overlay);

  const draw = () => {
    title.textContent = d.slides[i].title;
    body.textContent = d.slides[i].body;
  };

  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    overlay.dataset.state = 'closed';
    document.removeEventListener('keydown', key);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      overlay.remove();
      return;
    }

    const finish = event => {
      if (event.target !== overlay || event.propertyName !== 'opacity') return;
      overlay.removeEventListener('transitionend', finish);
      overlay.remove();
    };
    overlay.addEventListener('transitionend', finish);
    window.setTimeout(() => {
      overlay.removeEventListener('transitionend', finish);
      overlay.remove();
    }, 240);
  };

  const key = event => {
    if (event.key === 'Escape') {
      close();
    } else if (event.key === 'ArrowRight') {
      i = Math.min(d.slides.length - 1, i + 1);
      draw();
    } else if (event.key === 'ArrowLeft') {
      i = Math.max(0, i - 1);
      draw();
    }
  };

  requestAnimationFrame(() => {
    if (!closing && overlay.isConnected) overlay.dataset.state = 'open';
  });
  overlay.addEventListener('click', () => {
    if (closing || overlay.dataset.state !== 'open') return;
    i = Math.min(d.slides.length - 1, i + 1);
    draw();
  });
  document.addEventListener('keydown', key);
  draw();
}
function todoTasks() { return Array.isArray(activeDoc().tasks) ? activeDoc().tasks : (activeDoc().tasks = []); }
function saveTodoTasks() { persist(); $('todo-status').textContent = 'Saved on this device'; }
function replaceTodoTask(id, patch) {
  const tasks = todoTasks();
  const index = tasks.findIndex(task => task.id === id);
  if (index < 0) return;
  tasks[index] = window.BrightdeskTodoService.updateTask(tasks[index], patch);
  saveTodoTasks(); renderTodoWorkspace();
}
function renderTodoWorkspace() {
  const view = state.todoView || 'my-day';
  const titles = { 'my-day': 'My Day', important: 'Important', planned: 'Planned', tasks: 'Tasks', completed: 'Completed' };
  const descriptions = { 'my-day': 'Focus on what you want to get done today.', important: 'Keep your most important tasks close.', planned: 'See tasks that have a due date.', tasks: 'Everything you still need to do.', completed: 'Look back at what you have finished.' };
  $('todo-view-title').textContent = titles[view] || 'Tasks';
  $('todo-view-description').textContent = descriptions[view] || descriptions.tasks;
  $('todo-search').value = state.todoQuery || '';
  document.querySelectorAll('[data-todo-view]').forEach(button => button.classList.toggle('active', button.dataset.todoView === view));
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const tasks = window.BrightdeskTodoService.filterTasks(todoTasks(), { view, query: state.todoQuery, today });
  $('todo-task-count').textContent = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`;
  const list = $('todo-task-list'); list.innerHTML = '';
  if (!tasks.length) {
    const empty = document.createElement('div'); empty.className = 'todo-empty';
    const heading = document.createElement('b'); heading.textContent = state.todoQuery ? 'No matching tasks' : (view === 'completed' ? 'Nothing completed yet' : 'All clear for now');
    const message = document.createElement('p'); message.textContent = state.todoQuery ? 'Try another search.' : (view === 'my-day' ? 'Add a task above to start your day.' : 'Tasks that match this view will appear here.');
    empty.append(heading, message); list.append(empty); return;
  }
  tasks.forEach(task => {
    const card = document.createElement('article'); card.className = 'todo-task-card'; card.setAttribute('role','listitem');
    const main = document.createElement('div'); main.className = 'todo-task-main';
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = task.completed; check.className = 'todo-complete'; check.setAttribute('aria-label', task.completed ? `Restore ${task.title}` : `Complete ${task.title}`);
    check.addEventListener('change', () => { const tasksNow = todoTasks(); const i = tasksNow.findIndex(item => item.id === task.id); if (i >= 0) { tasksNow[i] = window.BrightdeskTodoService.setCompleted(tasksNow[i], check.checked); saveTodoTasks(); renderTodoWorkspace(); } });
    const textWrap = document.createElement('div'); textWrap.className = 'todo-task-text';
    const title = document.createElement('b'); title.className = task.completed ? 'completed' : ''; title.textContent = task.title;
    textWrap.append(title);
    if (task.notes) { const notes = document.createElement('p'); notes.textContent = task.notes; textWrap.append(notes); }
    const meta = document.createElement('div'); meta.className = 'todo-task-meta';
    if (task.dueDate) { const due = document.createElement('span'); due.textContent = `Due ${new Date(`${task.dueDate}T12:00:00`).toLocaleDateString()}`; if (!task.completed && task.dueDate < today) due.classList.add('overdue'); meta.append(due); }
    if (task.priority !== 'normal') { const priority = document.createElement('span'); priority.className = `todo-priority ${task.priority}`; priority.textContent = `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`; meta.append(priority); }
    if (task.myDay) { const day = document.createElement('span'); day.textContent = 'My Day'; meta.append(day); }
    if (meta.childNodes.length) textWrap.append(meta);
    main.append(check, textWrap); card.append(main);
    const actions = document.createElement('div'); actions.className = 'todo-task-actions';
    const important = document.createElement('button'); important.type = 'button'; important.className = task.important ? 'todo-icon-button selected' : 'todo-icon-button'; important.textContent = task.important ? '★' : '☆'; important.title = task.important ? 'Remove from Important' : 'Mark as Important'; important.setAttribute('aria-label', important.title); important.addEventListener('click', () => replaceTodoTask(task.id, { important: !task.important })); actions.append(important);
    const myDay = document.createElement('button'); myDay.type = 'button'; myDay.className = 'todo-icon-button'; myDay.textContent = task.myDay ? '−' : '+'; myDay.title = task.myDay ? 'Remove from My Day' : 'Add to My Day'; myDay.setAttribute('aria-label', myDay.title); myDay.addEventListener('click', () => replaceTodoTask(task.id, { myDay: !task.myDay })); actions.append(myDay);
    const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'todo-text-button'; edit.textContent = 'Edit'; edit.addEventListener('click', () => { const form = card.querySelector('.todo-edit-form'); if (form) { form.hidden = !form.hidden; return; } const editForm = document.createElement('form'); editForm.className = 'todo-edit-form';
      const titleInput = document.createElement('input'); titleInput.type = 'text'; titleInput.maxLength = 240; titleInput.required = true; titleInput.value = task.title; titleInput.setAttribute('aria-label','Task title');
      const notesInput = document.createElement('textarea'); notesInput.value = task.notes || ''; notesInput.placeholder = 'Add notes'; notesInput.setAttribute('aria-label','Task notes');
      const dueInput = document.createElement('input'); dueInput.type = 'date'; dueInput.value = task.dueDate || ''; dueInput.setAttribute('aria-label','Due date');
      const priorityInput = document.createElement('select'); priorityInput.setAttribute('aria-label','Priority'); [['low','Low'],['normal','Normal'],['high','High']].forEach(([value,label]) => { const option = document.createElement('option'); option.value=value; option.textContent=label; priorityInput.append(option); }); priorityInput.value=task.priority;
      const save = document.createElement('button'); save.type='submit'; save.className='primary small-action'; save.textContent='Save'; const cancel = document.createElement('button'); cancel.type='button'; cancel.className='secondary small-action'; cancel.textContent='Cancel'; cancel.addEventListener('click',()=>editForm.remove());
      editForm.append(titleInput,notesInput,dueInput,priorityInput,save,cancel); editForm.addEventListener('submit',event=>{event.preventDefault();try{replaceTodoTask(task.id,{title:titleInput.value,notes:notesInput.value,dueDate:dueInput.value,priority:priorityInput.value});}catch(error){$('todo-status').textContent=error.message;}}); card.append(editForm); titleInput.focus(); }); actions.append(edit);
    const remove = document.createElement('button'); remove.type='button'; remove.className='todo-text-button danger'; remove.textContent='Delete'; remove.addEventListener('click',()=>{if(!window.confirm(`Delete “${task.title}”?`))return; activeDoc().tasks=window.BrightdeskTodoService.deleteTask(todoTasks(),task.id); saveTodoTasks(); renderTodoWorkspace();}); actions.append(remove);
    card.append(actions); list.append(card);
  });
}
function createTodoTask(event) {
  event.preventDefault();
  try {
    const input = $('todo-new-title');
    const task = window.BrightdeskTodoService.createTask({ title: input.value, myDay: state.todoView === 'my-day' });
    todoTasks().push(task); saveTodoTasks(); input.value = ''; renderTodoWorkspace(); input.focus();
  } catch (error) { $('todo-status').textContent = error.message; }
}

let selectedListId = null;
let listQuery = '';
let listStatusFilter = '';
function allLists() { const doc = activeDoc(); if (!Array.isArray(doc.lists)) doc.lists = []; return doc.lists; }
function currentList() { return allLists().find(list => list.id === selectedListId) || null; }
function saveLists() { persist(); const status = $('lists-status'); if (status) status.textContent = 'Saved on this device'; }
function renderListsWorkspace() {
  const lists = allLists();
  if (!selectedListId || !lists.some(list => list.id === selectedListId)) selectedListId = lists[0]?.id || null;
  const sidebar = $('lists-sidebar-items'); sidebar.innerHTML = '';
  lists.forEach(list => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'lists-side-item' + (list.id === selectedListId ? ' active' : '');
    button.textContent = list.title; button.addEventListener('click', () => { selectedListId = list.id; renderListsWorkspace(); }); sidebar.append(button);
  });
  const list = currentList();
  $('lists-empty').hidden = Boolean(list);
  $('lists-detail').hidden = !list;
  if (!list) { $('lists-title').textContent = 'Your lists'; $('lists-record-count').textContent = '0 records'; return; }
  $('lists-title').textContent = list.title;
  $('lists-description').textContent = list.description || 'Keep your records organised in one place.';
  const filtered = window.BrightdeskListsService.filterItems(list, { query: listQuery, status: listStatusFilter });
  $('lists-record-count').textContent = `${filtered.length} of ${list.items.length} records`;
  const table = $('lists-table'); table.innerHTML = '';
  const head = document.createElement('thead'), headRow = document.createElement('tr');
  list.columns.forEach(column => { const th = document.createElement('th'); th.textContent = column.name; headRow.append(th); });
  const actionsHead = document.createElement('th'); actionsHead.textContent = 'Actions'; headRow.append(actionsHead); head.append(headRow); table.append(head);
  const body = document.createElement('tbody');
  filtered.forEach(item => {
    const tr = document.createElement('tr');
    list.columns.forEach(column => { const td = document.createElement('td'); td.textContent = item.values[column.id] || '—'; tr.append(td); });
    const actions = document.createElement('td');
    const edit = document.createElement('button'); edit.type='button'; edit.className='lists-row-action'; edit.textContent='Edit'; edit.addEventListener('click',()=>openListRecordForm(item)); actions.append(edit);
    const remove = document.createElement('button'); remove.type='button'; remove.className='lists-row-action danger'; remove.textContent='Delete'; remove.addEventListener('click',()=>{if(!confirm('Delete this record?'))return;const next=window.BrightdeskListsService.deleteItem(list,item.id);replaceCurrentList(next);}); actions.append(remove);
    tr.append(actions); body.append(tr);
  });
  if (!filtered.length) { const tr=document.createElement('tr'),td=document.createElement('td'); td.colSpan=list.columns.length+1; td.className='lists-no-records'; td.textContent=listQuery||listStatusFilter?'No records match these filters.':'No records yet. Add your first record above.'; tr.append(td); body.append(tr); }
  table.append(body);
  const columnSelect=$('lists-sort-column'); columnSelect.innerHTML='';
  list.columns.forEach(column=>{const option=document.createElement('option');option.value=column.id;option.textContent=column.name;columnSelect.append(option);});
}
function replaceCurrentList(next) { const lists=allLists(),i=lists.findIndex(item=>item.id===next.id); if(i>=0)lists[i]=next; saveLists(); renderListsWorkspace(); }
function createBrightdeskList(event) {
  event.preventDefault();
  try { const title=$('lists-new-name').value; const description=$('lists-new-description').value; const list=window.BrightdeskListsService.createList({title,description}); allLists().push(list); selectedListId=list.id; $('lists-new-list-form').reset(); saveLists(); renderListsWorkspace(); }
  catch(error) { $('lists-status').textContent=error.message; }
}
function openListRecordForm(item=null) {
  const list=currentList(); if(!list)return;
  const form=$('lists-record-form'); form.innerHTML='';
  list.columns.forEach(column=>{
    const label=document.createElement('label'); label.className='lists-field'; label.textContent=column.name;
    let input;
    if(column.type==='choice'){input=document.createElement('select');(column.options||[]).forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=value;input.append(option);});}
    else {input=document.createElement('input');input.type=column.type==='date'?'date':'text';}
    input.name=column.id; input.value=item?.values?.[column.id]||''; if(column.required)input.required=true; label.append(input); form.append(label);
  });
  const save=document.createElement('button');save.type='submit';save.className='primary';save.textContent=item?'Save changes':'Add record';form.append(save);
  const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='Cancel';cancel.addEventListener('click',()=>{form.hidden=true;});form.append(cancel);
  form.dataset.itemId=item?.id||'';form.hidden=false;
}
function saveListRecord(event) {
  event.preventDefault();const list=currentList();if(!list)return;
  try { const values={};list.columns.forEach(column=>{values[column.id]=$('lists-record-form').elements.namedItem(column.id)?.value||'';});
    const itemId=$('lists-record-form').dataset.itemId;
    const next=itemId?window.BrightdeskListsService.updateItem(list,itemId,{values}):window.BrightdeskListsService.addItem(list,{values});
    $('lists-record-form').hidden=true;replaceCurrentList(next);
  } catch(error) {$('lists-status').textContent=error.message;}
}
function addBrightdeskListColumn(event) {
  event.preventDefault();const list=currentList();if(!list)return;
  try { const name=$('lists-column-name').value;const type=$('lists-column-type').value;const options=$('lists-column-options').value.split(',').map(v=>v.trim()).filter(Boolean);
    const next=window.BrightdeskListsService.addColumn(list,{name,type,options});$('lists-column-form').reset();replaceCurrentList(next);
  } catch(error) {$('lists-status').textContent=error.message;}
}
function renameCurrentList() { const list=currentList();if(!list)return;const title=prompt('List name',list.title);if(title===null)return;try{replaceCurrentList(window.BrightdeskListsService.renameList(list,title));}catch(error){$('lists-status').textContent=error.message;} }
function deleteCurrentList() { const list=currentList();if(!list||!confirm(`Delete the list “${list.title}” and all its records?`))return;const lists=allLists();activeDoc().lists=lists.filter(item=>item.id!==list.id);selectedListId=null;saveLists();renderListsWorkspace(); }

function renderGenericWorkspace() {
  const doc = activeDoc();
  editor.hidden = false; sheetWrap.hidden = true; slideWrap.hidden = true; notesWrap.hidden = true;
  editor.contentEditable = 'true';
  editor.innerHTML = safeHtml(doc.html || `<h2>${escapeHtml(genericConfigs[state.app]?.heading || state.app)}</h2><p>${escapeHtml(genericConfigs[state.app]?.desc || 'Work locally in Brightdesk.')}</p><p></p>`);
  editor.oninput = () => { doc.html = editor.innerHTML; persist(); };
}

function renderAppManager() {
  const grid = $('app-manager-grid'); grid.innerHTML = '';
  $('manager-title').textContent = state.setupComplete ? t('manager.manageTitle') : t('manager.chooseTitle');
  $('manager-description').textContent = state.setupComplete
    ? t('manager.manageDesc')
    : t('manager.chooseDesc');
  $('manager-note').textContent = t('manager.note');
  $('finish-app-setup').textContent = state.setupComplete ? t('manager.done') : t('manager.installSelected');
  catalog.forEach(item => {
    const canInstall = item.availability === 'available';
    const selected = state.firstRunSelection.has(item.id);
    const isInstalled = installedApp(item.id);
    const card = document.createElement('article'); card.className = 'app-card';
    const preview = document.createElement('img'); preview.className = 'app-preview'; preview.src = `assets/apps/${item.id}.svg`; preview.alt = `${item.name} example screen`;
    preview.addEventListener('error', () => {
      const fallback = window.BrightdeskPlaceholder && window.BrightdeskPlaceholder.createPlaceholder({
        kind: 'image', size: 'compact', decorative: true, className: 'app-preview'
      });
      if (fallback) preview.replaceWith(fallback);
    }, { once: true });
    const header = document.createElement('div'); header.className = 'app-card-header';
    let icon;
    if (item.id === 'pages') {
      icon = document.createElement('img');
      icon.className = 'app-icon-image app-card-app-icon';
      icon.src = 'assets/icons/pages.svg';
      icon.alt = `${item.name} icon`;
      icon.width = 48; icon.height = 48;
    } else {
      icon = document.createElement('span');
      icon.className = `app-icon ${item.className}`;
      icon.textContent = item.icon;
    }
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = item.subtitle;
    heading.append(name, subtitle); header.append(icon, heading);
    const description = document.createElement('p'); description.textContent = item.description;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const version = document.createElement('span'); version.className = 'module-version'; version.textContent = `Module ${item.moduleVersion}`;
    footer.append(version);
    if (!canInstall) {
      const comingSoon = document.createElement('span'); comingSoon.className = 'app-state'; comingSoon.textContent = 'In development'; footer.append(comingSoon);
    } else if (!state.setupComplete) {
      const label = document.createElement('label'); label.className = 'app-select-label';
      const check = document.createElement('input'); check.type = 'checkbox'; check.checked = selected; check.addEventListener('change', () => {
        if (check.checked) state.firstRunSelection.add(item.id); else state.firstRunSelection.delete(item.id);
        renderAppManager();
      });
      label.append(check, document.createTextNode(` ${t('manager.includeApp')}`)); footer.append(label);
    } else {
      const action = document.createElement('button'); action.className = isInstalled ? 'secondary small-action' : 'primary small-action';
      action.textContent = isInstalled ? t('manager.remove') : t('manager.install');
      action.addEventListener('click', () => toggleAppInstall(item.id)); footer.append(action);
      const stateTag = document.createElement('span'); stateTag.className = isInstalled ? 'app-state installed' : 'app-state'; stateTag.textContent = isInstalled ? t('manager.inWorkspace') : t('manager.notInstalled');
      footer.append(stateTag);
    }

    card.append(preview, header, description, footer); grid.append(card);
  });
}
function toggleAppInstall(id) {
  if (!installableCatalog.some(item => item.id === id) || launchAppId) return;
  if (installedApp(id)) {
    if (state.installedApps.length === 1) { alert('Keep at least one Brightdesk product available in your workspace.'); return; }
    state.installedApps = state.installedApps.filter(appId => appId !== id);
    if (state.app === id) { state.app = state.installedApps[0]; state.ribbonTab = 'home'; }
  } else { state.installedApps.push(id); }
  saveAppSetup(); render();
}
function completeAppSetup() {
  const selected = [...state.firstRunSelection].filter(id => installableCatalog.some(item => item.id === id));
  if (!selected.length) { alert('Choose at least one Brightdesk product.'); return; }
  state.installedApps = selected; state.setupComplete = true; state.app = selected[0]; state.view = 'workspace';
  saveAppSetup(); render();
}

function installedPack(code) { return state.installedLanguagePacks.find(pack => pack.code === code) || null; }
function proofingPack() { return installedPack(state.proofingLanguage) || installedPack(state.displayLanguage) || installedPack('en-AU'); }
function updateDocumentLanguage() {
  const lang = state.proofingLanguage || state.displayLanguage || 'en-AU';
  editor.lang = lang; $('notes-editor').lang = lang;
  sheetWrap.querySelectorAll('input').forEach(input => { input.lang = lang; });
  slideWrap.querySelectorAll('textarea').forEach(input => { input.lang = lang; });
}
function syncAppNavigation() {
  const host = $('dynamic-app-nav'); if (!host) return;
  host.innerHTML = '';
  catalog.filter(item => !['pages','sheets','slides','notes'].includes(item.id) && installedApp(item.id)).forEach(item => {
    const button=document.createElement('button'); button.className='nav'; button.dataset.app=item.id;
    const icon=document.createElement('span'); icon.className=`app-icon ${item.className}`; icon.textContent=item.icon;
    const label=document.createElement('span'); const name=document.createElement('b'); name.textContent=item.name; const sub=document.createElement('small'); sub.textContent=item.subtitle;
    label.append(name,sub); button.append(icon,label);
    button.addEventListener('click',()=>setApp(item.id)); host.append(button);
  });
}

function showDisplayLanguage() {
  window.BrightdeskI18n.setPacks(state.installedLanguagePacks, state.displayLanguage);
  const pack = installedPack(state.displayLanguage);
  const english = installedPack('en-AU')?.translations || {};
  // Labels such as Bold come from the language pack itself, so their English names are read from there.
  const names = Object.entries(pack?.translations || {}).filter(([key]) => /^(?:common|ribbon)\./.test(key) && english[key]);
  window.BrightdeskWindowWords.setWords(pack?.windowWords, Object.fromEntries(names.map(([key, shown]) => [shown, english[key]])));
}
// The language of this computer sets the menus, spelling, dictation and typing font the first time
// Pages opens. Only this computer's own settings are read, and nothing is sent anywhere. A setting the
// person changes themselves is remembered and never changed by this again.
const DICTATION_LANGUAGE_KEY = 'brightdesk-dictation-language';
const TYPING_FONT_KEY = 'brightdesk-typing-font';
const languageDetection = () => window.BrightdeskLanguageDetection;
function dictationLanguageCodes() {
  // The list of dictation languages is there only in a copy whose Dictate offers more than English.
  const listed = window['BrightdeskDictationLanguages']?.LANGUAGES;
  return Array.isArray(listed) && listed.length ? listed.map(language => language.code) : ['en'];
}
function spellingLanguageCodes() {
  // macOS checks spelling itself in the language of the text. Elsewhere only the dictionaries on this computer count.
  if (state.usesNativeMacSpellChecker) return state.languageCatalog.map(pack => pack.code);
  return state.installedDictionaries.map(item => item.locale);
}
async function readFontFamilies() {
  if (!window.brightdeskFonts) return [];
  try {
    // The font list on this computer. Reading it never uses the network.
    const { value } = await window.brightdeskFonts.call('getLibrary', {});
    return Array.isArray(value?.families) ? value.families : [];
  } catch { return []; }
}
function languageName(tag) {
  if (!tag) return '';
  // The language and its way of writing, without the place: "Welsh", not "Welsh (United Kingdom)".
  try { const locale = new Intl.Locale(tag); tag = locale.script ? `${locale.language}-${locale.script}` : locale.language; } catch { /* Keep the tag as it is. */ }
  try { return new Intl.DisplayNames([state.displayLanguage, 'en'], { type: 'language' }).of(tag) || tag; }
  catch { return state.languageCatalogue?.find(item => item.tag === tag)?.name || tag; }
}
function applyTypingFont() {
  document.getElementById('bd-typing-font-style')?.remove();
  document.body.classList.remove('bd-typing-font');
  // Only a font that is already on this computer. A font that needs a download is never loaded by this.
  if (!state.typingFont || !state.fontFamilies.some(item => item.family === state.typingFont && item.status === 'ready')) return;
  const usual = getComputedStyle(document.body).fontFamily;
  const style = document.createElement('style'); style.id = 'bd-typing-font-style';
  // Text the person types. Text that already has its own font keeps it.
  style.textContent = `.bd-typing-font :is([contenteditable="true"], textarea, input[type="text"], input:not([type])) { font-family: "${state.typingFont.replace(/["\\<>{};]/g, '')}", ${usual}; }`;
  document.head.append(style);
  document.body.classList.add('bd-typing-font');
}
function changeTypingFont(family, byPerson = true) {
  const ready = !family || state.fontFamilies.some(item => item.family === family && item.status === 'ready');
  if (!ready) return;
  state.typingFont = family || '';
  if (state.typingFont) localStorage.setItem(TYPING_FONT_KEY, state.typingFont); else localStorage.removeItem(TYPING_FONT_KEY);
  if (byPerson) languageDetection().markChosen(localStorage, 'font');
  applyTypingFont();
  renderLanguageManager();
}
async function useSpellingLanguage(code) {
  const pack = languageDetection().matchTag([code], state.languageCatalog.map(item => item.code));
  if (pack) {
    if (!installedPack(pack)) await window.brightdesk.installLanguagePack(pack);
    await refreshLanguageData();
    await changeProofingLanguage(pack, false);
  }
  // The exact dictionary, such as British rather than American English, when it is on this computer.
  if (state.installedDictionaries.some(item => item.locale === code)) {
    state.selectedDictionary = code;
    localStorage.setItem('brightdesk-selected-dictionary', code);
  }
}
async function followComputerLanguage({ again = false, fonts = true } = {}) {
  if (launchAppId !== 'pages') return;
  const detection = languageDetection();
  if (again) { detection.followComputerAgain(localStorage); localStorage.removeItem(DICTATION_LANGUAGE_KEY); localStorage.removeItem(TYPING_FONT_KEY); state.typingFont = ''; }
  if (!detection.needsDetection(localStorage)) return;
  // Somebody who used Pages before this change already has the languages they want. Keep them.
  if (!firstLanguageChoice && !again) {
    for (const setting of detection.SETTINGS) detection.markChosen(localStorage, setting);
  }
  const chosen = detection.readChosen(localStorage);
  if (localStorage.getItem(DICTATION_LANGUAGE_KEY)) chosen.dictation = true;
  const computer = state.computerLanguages || { languages: [...(navigator.languages || [navigator.language])], region: '' };
  const result = detection.detectLanguageChoices({
    systemLanguages: computer.languages, region: computer.region, catalogue: state.languageCatalogue,
    menuLanguages: state.languageCatalog.map(pack => pack.code), spellingLanguages: spellingLanguageCodes(),
    dictationLanguages: dictationLanguageCodes(), fontFamilies: state.fontFamilies
  });
  state.computerLanguage = result;
  const changes = detection.applyDetected(result, chosen);
  if (changes.menu && changes.menu !== state.displayLanguage) await changeDisplayLanguage(changes.menu, false);
  // Without a dictionary here, the text is still marked as written in the computer's language, as before.
  const textLanguage = changes.spelling || (!chosen.spelling && !result.menu.fallback ? result.menu.code : null);
  if (textLanguage) await useSpellingLanguage(textLanguage);
  if (changes.dictation) localStorage.setItem(DICTATION_LANGUAGE_KEY, changes.dictation);
  // Before the fonts are listed there is no font to choose yet. The next call finishes the job.
  if (!fonts) return;
  if (changes.font) changeTypingFont(changes.font, false);
  detection.markDetected(localStorage, result);
}
function renderComputerLanguageStatus() {
  const result = state.computerLanguage;
  const notes = [];
  if (result) {
    const name = languageName(result.language || result.detected);
    if (result.menu.fallback) notes.push(t('language.menuFallback').replace('{name}', name));
    if (!result.dictation.available) notes.push(t('language.dictationUnavailable').replace('{name}', name));
  }
  $('computer-language-status').textContent = notes.join(' ');
}
function renderTypingFontSetting() {
  const select = $('typing-font'); if (!select) return;
  select.innerHTML = '';
  select.append(new Option(t('language.typingFontUsual'), ''));
  const language = languageDetection().matchTag([state.proofingLanguage, state.displayLanguage], (state.languageCatalogue || []).map(item => item.tag));
  const writingSystems = state.languageCatalogue?.find(item => item.tag === language)?.writingSystems || ['Latin'];
  const suits = family => family.status === 'ready' && Array.isArray(family.scripts) && writingSystems.every(system => family.scripts.includes(system));
  const families = state.fontFamilies.filter(family => suits(family) || family.family === state.typingFont);
  for (const family of families) select.append(new Option(family.family, family.family));
  select.value = state.typingFont || '';
  const { suggestion } = languageDetection().fontFor(writingSystems, state.fontFamilies, language);
  $('typing-font-status').textContent = suggestion ? t('language.fontSuggestion').replace('{name}', languageName(language)).replace('{name2}', suggestion) : '';
}
async function refreshLanguageData() {
  const data = await window.brightdesk.listLanguagePacks();
  state.languageCatalog = data.available || [];
  state.installedLanguagePacks = data.installed || [];
  state.spellCheckerLanguages = data.spellCheckerLanguages || [];
  state.usesNativeMacSpellChecker = data.usesNativeMacSpellChecker === true;
  state.languageCatalogue = Array.isArray(data.catalogue) ? data.catalogue : [];
  if (data.computer) state.computerLanguages = data.computer;
  if (!installedPack(state.displayLanguage)) state.displayLanguage = 'en-AU';
  if (!installedPack(state.proofingLanguage)) state.proofingLanguage = state.displayLanguage;
  showDisplayLanguage();
  updateDocumentLanguage();
  try { setPagesSpellingLanguage((await window.brightdesk.setProofingLanguage(state.proofingLanguage))?.spelling); } catch (error) { console.warn('Could not configure the proofing dictionary.', error); }
  localStorage.setItem('brightdesk-display-language', state.displayLanguage);
  localStorage.setItem('brightdesk-proofing-language', state.proofingLanguage);
}
function languageCard(pack, installed) {
  const card = document.createElement('article'); card.className = 'app-card language-card';
  const header = document.createElement('div'); header.className = 'app-card-header';
  const icon = document.createElement('span'); icon.className = 'language-code-mark'; icon.textContent = pack.code.split('-')[0].toUpperCase();
  const heading = document.createElement('div'); heading.className = 'app-card-heading';
  const name = document.createElement('b'); name.textContent = pack.name;
  const subtitle = document.createElement('small'); subtitle.textContent = `${pack.nativeName} · ${pack.code}`;
  heading.append(name, subtitle); header.append(icon, heading);
  const description = document.createElement('p'); description.textContent = installed ? t('language.installed') : t('language.install');
  const footer = document.createElement('div'); footer.className = 'app-card-footer';
  const stateLabel = document.createElement('span'); stateLabel.className = installed ? 'app-state installed' : 'app-state';
  stateLabel.textContent = pack.code === 'en-AU' ? 'Default · protected' : (installed ? 'Installed · protected' : ''); footer.append(stateLabel);
  if (installed) {
    // Installed language resources are bundled catalogue data and remain read-only.
  } else {
    const install = document.createElement('button'); install.className = 'primary small-action'; install.textContent = t('language.install');
    install.addEventListener('click', () => installLanguagePack(pack.code)); footer.append(install);
  }
  card.append(header, description, footer); return card;
}
function renderLanguageManager() {
  const installedGrid = $('installed-language-grid'), availableGrid = $('available-language-grid');
  installedGrid.innerHTML = ''; availableGrid.innerHTML = '';
  const display = $('display-language'), proofing = $('proofing-language');
  display.innerHTML = ''; proofing.innerHTML = '';
  const displayPlaceholder = document.createElement('option'); displayPlaceholder.value = ''; displayPlaceholder.textContent = t('language.selectDisplay'); display.append(displayPlaceholder);
  const proofingPlaceholder = document.createElement('option'); proofingPlaceholder.value = ''; proofingPlaceholder.textContent = t('language.selectProofing'); proofing.append(proofingPlaceholder);
  // All languages are in the list. Choosing one that is not installed yet installs it.
  for (const pack of [...state.languageCatalog].sort((left, right) => left.nativeName.localeCompare(right.nativeName))) {
    const displayOption = document.createElement('option'); displayOption.value = pack.code; displayOption.textContent = pack.nativeName; displayOption.lang = pack.code; display.append(displayOption);
  }
  for (const pack of state.installedLanguagePacks) {
    const proofingOption = document.createElement('option'); proofingOption.value = pack.code; proofingOption.textContent = `${pack.nativeName} (${pack.code})`; proofing.append(proofingOption);
    installedGrid.append(languageCard(pack, true));
  }
  display.value = state.displayLanguage; proofing.value = state.proofingLanguage;
  const installedCodes = new Set(state.installedLanguagePacks.map(pack => pack.code));
  state.languageCatalog.filter(pack => !installedCodes.has(pack.code)).forEach(pack => availableGrid.append(languageCard(pack, false)));
  if (!availableGrid.children.length) {
    const empty = document.createElement('p'); empty.className = 'language-empty'; empty.textContent = t('language.allInstalled'); availableGrid.append(empty);
  }
  $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (state.spellCheckerLanguages.includes(proofingPack()?.proofingCode || state.proofingLanguage) ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  renderTypingFontSetting();
  renderComputerLanguageStatus();
  window.BrightdeskI18n.localizeStaticElements($('language-manager'));
  renderDictionaryManager();
}
async function refreshDictionaries() {
  const [installed, catalogue] = await Promise.all([
    window.brightdesk.listDictionaries(),
    window.brightdesk.listDictionaryCatalogue()
  ]);
  state.installedDictionaries = installed;
  state.dictionaryCatalogue = catalogue;
  if (!state.installedDictionaries.some(item => item.locale === state.selectedDictionary)) {
    const matching = state.installedDictionaries.find(item => item.locale.toLowerCase() === state.proofingLanguage.toLowerCase());
    state.selectedDictionary = matching?.locale || state.installedDictionaries[0]?.locale || '';
  }
  localStorage.setItem('brightdesk-selected-dictionary', state.selectedDictionary);
}
function renderDictionaryManager() {
  const grid = $('installed-dictionary-grid');
  const select = $('proofing-dictionary');
  if (!grid || !select) return;
  grid.innerHTML = ''; select.innerHTML = '';
  const placeholder = document.createElement('option'); placeholder.value = '';
  placeholder.textContent = state.installedDictionaries.length ? 'Choose a spelling dictionary' : 'No dictionaries installed';
  select.append(placeholder);
  for (const item of state.installedDictionaries) {
    const option = document.createElement('option'); option.value = item.locale;
    option.textContent = `${item.nativeName} (${item.locale})`; select.append(option);
    const card = document.createElement('article'); card.className = 'app-card language-card';
    const header = document.createElement('div'); header.className = 'app-card-header';
    const mark = document.createElement('span'); mark.className = 'language-code-mark'; mark.textContent = item.locale.split('-')[0].toUpperCase();
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = `${item.nativeName} · ${item.locale}`;
    heading.append(name, subtitle); header.append(mark, heading);
    const description = document.createElement('p'); description.textContent = `Licence: ${item.license} · Engine: ${item.engine}`;
    const source = document.createElement('small'); source.className = 'dictionary-source'; source.textContent = `Source: ${item.sourceUrl}`;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const status = document.createElement('span'); status.className = 'app-state installed'; status.textContent = 'Installed · protected'; footer.append(status);
    card.append(header, description, source, footer); grid.append(card);
  }
  select.value = state.selectedDictionary;
  $('dictionary-status').textContent = state.installedDictionaries.length
    ? `${state.installedDictionaries.length} spelling dictionary/dictionaries installed and available offline. The built-in OS spell checker remains available too.`
    : 'No additional dictionaries are installed. The built-in OS spell checker remains available; additional dictionary files are supplied only through official Brightdesk updates.';
  renderAvailableDictionaryCatalogue();
  renderToolbar();
}

function renderAvailableDictionaryCatalogue() {
  const grid = $('available-dictionary-grid');
  const search = $('dictionary-search');
  const count = $('dictionary-catalogue-count');
  if (!grid || !search || !count) return;
  const query = search.value.trim().toLocaleLowerCase();
  const matching = state.dictionaryCatalogue.filter(item =>
    `${item.name} ${item.nativeName} ${item.locale} ${item.license}`.toLocaleLowerCase().includes(query)
  );
  const visible = query ? matching.slice(0, 30) : matching.slice(0, 18);
  grid.innerHTML = '';
  count.textContent = query
    ? `${matching.length} matching catalogue entries${matching.length > visible.length ? ` · showing first ${visible.length}` : ''}`
    : `Showing ${visible.length} of ${matching.length} catalogue entries. Search to find more.`;

  for (const item of visible) {
    const card = document.createElement('article'); card.className = 'app-card language-card';
    const header = document.createElement('div'); header.className = 'app-card-header';
    const mark = document.createElement('span'); mark.className = 'language-code-mark'; mark.textContent = item.locale.split('-')[0].toUpperCase();
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = `${item.nativeName} · ${item.locale}`;
    heading.append(name, subtitle); header.append(mark, heading);
    const description = document.createElement('p'); description.textContent = `Licence: ${item.license} · Compatibility: Hunspell subset; advanced rules may need review`;
    const source = document.createElement('small'); source.className = 'dictionary-source'; source.textContent = `Source: ${item.upstream} · revision ${item.upstreamRevision.slice(0, 8)}`;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const status = document.createElement('span'); status.className = item.installed ? 'app-state installed' : 'app-state';
    status.textContent = item.installed ? 'Installed' : 'Not included in this build'; footer.append(status);
    card.append(header, description, source, footer); grid.append(card);
  }
  if (!visible.length) {
    const empty = document.createElement('p'); empty.className = 'language-empty'; empty.textContent = 'No dictionaries match that search.'; grid.append(empty);
  }
}

function currentDocumentText() {
  if (state.app === 'pages') return editor.innerText || '';
  if (state.app === 'notes') return $('notes-editor').value || '';
  if (state.app === 'slides') return (activeDoc().slides || []).map(slide => `${slide.title || ''}\n${slide.body || ''}`).join('\n');
  if (state.app === 'sheets') return (activeDoc().cells || []).flat().filter(value => !String(value ?? '').startsWith('=')).map(value => String(value ?? '')).join('\n');
  return '';
}
async function checkCurrentDocumentSpelling() {
  const locale = state.selectedDictionary;
  if (!locale) { $('dictionary-status').textContent = 'Choose or install a spelling dictionary first.'; return; }
  try {
    const result = await window.brightdesk.checkSpelling({ locale, text: currentDocumentText() });
    const issues = result.misspellings || [];
    $('dictionary-status').textContent = issues.length
      ? `${issues.length} possible misspelling(s) found using ${locale}.`
      : `No possible misspellings found using ${locale}.`;
    if (!issues.length) { alert(`Spelling check complete. No possible misspellings were found using ${locale}.`); return; }
    const lines = issues.slice(0, 40).map(item => `${item.word} (${item.occurrences})${item.suggestions.length ? ` — Suggestions: ${item.suggestions.join(', ')}` : ''}`);
    const extra = issues.length > 40 ? `\n…and ${issues.length - 40} more.` : '';
    const capped = result.truncated ? '\nOnly the first 200 unique words are shown.' : '';
    alert(`Possible spelling issues (${locale}):\n\n${lines.join('\n')}${extra}${capped}\n\nThis check reports suggestions only; it does not change your document.`);
  } catch (error) { $('dictionary-status').textContent = `Spell check failed: ${error.message}`; }
}
async function openLanguageManager() {
  state.view = 'languages';
  try { await refreshLanguageData(); await refreshDictionaries(); } catch (error) { console.error(error); $('language-status').textContent = error.message; }
  render();
}
async function installLanguagePack(code) {
  try {
    await window.brightdesk.installLanguagePack(code);
    await refreshLanguageData(); render(); $('language-status').textContent = t('language.packInstalled');
  } catch (error) { $('language-status').textContent = error.message; }
}
async function changeDisplayLanguage(code, byPerson = true) {
  if (!state.languageCatalog.some(pack => pack.code === code)) return;
  if (byPerson) window.BrightdeskLanguageDetection.markChosen(localStorage, 'menu');
  if (!installedPack(code)) {
    try { await window.brightdesk.installLanguagePack(code); }
    catch (error) { renderLanguageManager(); $('language-status').textContent = error.message; return; }
  }
  state.displayLanguage = code; localStorage.setItem('brightdesk-display-language', code);
  await refreshLanguageData();
  // On a first start-up this follows the computer's language, possibly while a person is already typing.
  drawKeepingTypingPlace(render);
}
async function changeProofingLanguage(code, byPerson = true) {
  if (!installedPack(code)) return;
  if (byPerson) window.BrightdeskLanguageDetection.markChosen(localStorage, 'spelling');
  state.proofingLanguage = code; localStorage.setItem('brightdesk-proofing-language', code); updateDocumentLanguage();
  const languageBase = code.split('-')[0].toLowerCase();
  const matchingDictionary = state.installedDictionaries.find(item => item.locale.toLowerCase() === code.toLowerCase()) ||
    state.installedDictionaries.find(item => item.locale.split('-')[0].toLowerCase() === languageBase);
  state.selectedDictionary = matchingDictionary ? matchingDictionary.locale : '';
  localStorage.setItem('brightdesk-selected-dictionary', state.selectedDictionary);
  const dictionarySelect = $('proofing-dictionary');
  if (dictionarySelect) dictionarySelect.value = state.selectedDictionary;
  try {
    const result = await window.brightdesk.setProofingLanguage(code);
    setPagesSpellingLanguage(result?.spelling);
    $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (result?.supported ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  } catch (error) { $('proofing-status').textContent = error.message; }
}

// Draws the window again without moving the cursor, for a person who is already typing while Pages is still starting.
function drawKeepingTypingPlace(draw) {
  const selection = window.getSelection();
  if (document.activeElement !== editor || !editor.contains(selection.focusNode)) return draw();
  const place = [selection.focusOffset];
  for (let node = selection.focusNode; node !== editor; node = node.parentNode) place.unshift([...node.parentNode.childNodes].indexOf(node));
  draw();
  const offset = place.pop();
  let node = editor;
  for (const at of place) node = node.childNodes[Math.min(at, node.childNodes.length - 1)] || node;
  editor.focus();
  selection.collapse(node, Math.min(offset, node.nodeType === Node.TEXT_NODE ? node.length : node.childNodes.length));
}
function render() {
  applyPagesTheme();
  window.BrightdeskI18n.localizeStaticElements();
  document.querySelectorAll('.nav[data-app]').forEach(btn => {
    const appId = btn.dataset.app;
    const name = btn.querySelector('b'); if (name) name.textContent = t(`apps.${appId}`);
  });
  const manager = state.view === 'manager';
  const languages = state.view === 'languages';
  document.documentElement.classList.toggle('pages-window-editing', state.view === 'workspace');
  $('app-manager').hidden = !manager; $('language-manager').hidden = !languages;
  $('workspace').hidden = manager || languages; $('welcome').hidden = manager || languages || Boolean(launchAppId) || ['todo','lists','forms','planner','database','loop'].includes(state.app);
  $('app-title').textContent = manager ? t('sidebar.getApps') : (languages ? t('language.title') : (catalog.find(item => item.id === state.app)?.name || state.app));

  if (launchAppId) {
    const eyebrow = document.querySelector('.topbar .eyebrow');
    if (eyebrow) eyebrow.textContent = 'PRODUCT WORKSPACE';
    const title = $('app-title');
    if (title && !title.querySelector('.product-title-icon')) {
      const icon = document.createElement('img');
      icon.className = 'product-title-icon';
      icon.src = 'assets/icons/pages.svg';
      icon.alt = '';
      icon.setAttribute('aria-hidden', 'true');
      title.prepend(icon);
    }
  }
  $('top-actions').hidden = manager || languages;
  if (manager) {
    $('save-status').textContent = t('manager.manageTitle'); renderAppManager();
  } else if (languages) {
    $('save-status').textContent = t('language.title'); renderLanguageManager();
  } else {
    const configKey = state.app;
    const coreWelcome = ['pages','sheets','slides','notes'].includes(configKey); $('welcome-title').textContent = coreWelcome ? t(`welcome.${configKey}Heading`) : (genericConfigs[configKey]?.heading || configKey); $('welcome-desc').textContent = coreWelcome ? t(`welcome.${configKey}Desc`) : (genericConfigs[configKey]?.desc || '');
    editor.setAttribute('data-placeholder', t('common.startTyping'));
    const doc = activeDoc();
    $('doc-title').value = shownPagesTitle(doc.title || defaults[state.app].title);
    const isTodo = state.app === 'todo';
    const isLists = state.app === 'lists';
    const isForms = state.app === 'forms';
    const isPlanner = state.app === 'planner';
    const isDatabase = state.app === 'database';
    const isWorkspace = state.app === 'loop';
    $('todo-wrap').hidden = !isTodo; $('lists-wrap').hidden = !isLists; $('forms-wrap').hidden = !isForms; $('planner-wrap').hidden = !isPlanner; $('database-wrap').hidden = !isDatabase; $('workspace-app-wrap').hidden = !isWorkspace;
    $('open-button').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('save-project').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('export-button').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace;
    $('pages-ribbon-utility-bar').hidden = state.app !== 'pages';
    $('pages-file-backstage').hidden = state.app !== 'pages' || !state.fileBackstageOpen;
    $('workspace').classList.toggle('pages-file-open', state.app === 'pages' && state.fileBackstageOpen);
    document.querySelector('.document-bar').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('ribbon-tabs').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('toolbar').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace;
    $('pages-editor-layout').hidden = state.app !== 'pages';
    editor.hidden = !['pages'].includes(state.app); sheetWrap.hidden = state.app !== 'sheets'; slideWrap.hidden = state.app !== 'slides'; notesWrap.hidden = !['notes'].includes(state.app);
    editor.innerHTML = state.app === 'pages' ? safeHtml(doc.html) : '';
    if (state.app === 'pages') applyPageLayout(); else editor.removeAttribute('style');
    refreshPagesOutline();
    // A search typed before the document finished loading must count the document now shown.
    if (state.app === 'pages' && $('pages-find-query').value) refreshPagesFindStatus();
    $('notes-editor').value = state.app === 'notes' ? (doc.text || '') : '';
    updateDocumentLanguage();
    if (state.app === 'sheets') renderSheet(); if (state.app === 'slides') renderSlides();
    if (isTodo) renderTodoWorkspace();
    else if (isLists) renderListsWorkspace();
    else if (isForms) window.BrightdeskFormsUI.render();
    else if (isPlanner) window.BrightdeskPlannerUI.render();
    else if (isDatabase) window.BrightdeskDatabaseUI.render();
    else if (isWorkspace) window.BrightdeskWorkspaceUI.render();
    else if (!['pages','sheets','slides','notes'].includes(state.app)) renderGenericWorkspace();
    renderToolbar();
    applyPagesRibbonCollapsed();
    $('workspace').classList.toggle('focus-mode', state.focusMode);
  }
  renderRecoveryBanner();
  syncAppNavigation();
  document.querySelectorAll('.nav[data-app]').forEach(btn => {
    const visible = launchAppId ? btn.dataset.app === launchAppId : installedApp(btn.dataset.app); btn.hidden = !visible; btn.classList.toggle('active', !manager && !languages && btn.dataset.app === state.app);
  });
  $('manage-apps').hidden = Boolean(launchAppId);
  $('manage-apps').classList.toggle('active', manager);
  $('manage-languages').classList.toggle('active', languages);
}
function projectDocxSourceNodes(nodes) {
  return nodes.map(node => {
    const tagName = node.nodeType === Node.ELEMENT_NODE ? node.tagName.toLowerCase() : '';
    const rawIndex = node.nodeType === Node.ELEMENT_NODE ? node.getAttribute('data-bd-docx-source-paragraph') : null;
    const hasValidIndex = rawIndex !== null && /^(0|[1-9]\d{0,5})$/.test(rawIndex) && Number(rawIndex) <= 100000;
    const allowedAttributes = node.nodeType === Node.ELEMENT_NODE && [...node.attributes].every(attribute =>
      attribute.name === 'data-bd-docx-source-paragraph' && (rawIndex === null || hasValidIndex));
    // A paragraph from a Word file holds its words in one span with the file's font.
    const only = node.childNodes.length === 1 ? node.firstChild : null;
    const fontSpan = only?.nodeName === 'SPAN' && [...only.attributes].every(attribute => attribute.name === 'style') ? only : null;
    const plainChildren = node.nodeType === Node.ELEMENT_NODE && [...(fontSpan || node).childNodes].every(child => child.nodeType === Node.TEXT_NODE);
    const simpleText = ['p', 'h1', 'h2', 'h3'].includes(tagName) && allowedAttributes && plainChildren;
    return { tagName, text: node.textContent || '', simpleText, ...(fontSpan?.getAttribute('style') ? { fontStyle: fontSpan.getAttribute('style') } : {}), ...(hasValidIndex ? { sourceParagraphIndex: Number(rawIndex) } : {}) };
  });
}
function collectDocxSourceProjection() {
  return projectDocxSourceNodes(getPagesSourceNodes());
}
// The document in the window, as one text, to see whether anything was changed since it was read.
function readPagesDocxInput(doc) {
  return JSON.stringify(pagesDocxFingerprintInput({ ...doc, html: serializePagesDocument() }));
}
async function bindPagesDocxSourceParagraphs(doc, opened) {
  const layoutFingerprint = await fingerprintPagesDocxLayoutState(doc);
  if (!layoutFingerprint || !window.brightdesk.bindDocxSourceParagraphs) return false;
  const nodes = getPagesSourceNodes();
  const projection = projectDocxSourceNodes(nodes);
  const result = await window.brightdesk.bindDocxSourceParagraphs(doc.docxSourceId, projection);
  if (!result?.supported || !Array.isArray(result.bindings) || result.bindings.length !== nodes.length) {
    return false;
  }
  const bindingsAreValid = result.bindings.every((binding, index) =>
    binding?.sourceParagraphIndex === index && binding?.sourceRunIndex === 0 &&
    ['p', 'h1', 'h2', 'h3'].includes(binding.tagName));
  if (!bindingsAreValid) {
    return false;
  }
  // Someone may have started typing while the file was being looked at.
  if (state.docs.pages !== doc || readPagesDocxInput(doc) !== opened) return false;
  nodes.forEach((node, index) => node.setAttribute('data-bd-docx-source-paragraph', String(index)));
  const boundHtml = serializePagesDocument();
  if (new TextEncoder().encode(boundHtml).byteLength > 10 * 1024 * 1024) {
    nodes.forEach(node => node.removeAttribute?.('data-bd-docx-source-paragraph'));
    return false;
  }
  doc.docxSourceLayoutFingerprint = layoutFingerprint;
  doc.html = boundHtml;
  return true;
}
function collectDocxBlocks() {
  const blocks=[];
  const walk=(el,type='paragraph')=>{
    if(el.nodeType===Node.TEXT_NODE){if(el.textContent.trim())blocks.push({type,text:el.textContent.trim()});return;}
    if(el.nodeType!==Node.ELEMENT_NODE)return;
    if (el.classList?.contains('pages-document-page')) { el.childNodes.forEach(n=>walk(n,type)); return; }
    const tag=el.tagName.toLowerCase();const blockType=tag==='h1'?'h1':tag==='h2'?'h2':tag === 'h3' ? 'h3' : tag==='li'?'li':type;
    if(['p','div','h1','h2','h3','li','blockquote'].includes(tag)){
      const richRuns=window.BrightdeskPagesReview.readRuns(el);
      const runs=[];const run=(node,style={})=>{if(node.nodeType===Node.TEXT_NODE){if(node.textContent)runs.push({text:node.textContent,...style});}else if(node.nodeType===Node.ELEMENT_NODE){const next={...style,bold:style.bold||['b','strong'].includes(node.tagName.toLowerCase()),italic:style.italic||['i','em'].includes(node.tagName.toLowerCase()),underline:style.underline||node.tagName.toLowerCase()==='u'};node.childNodes.forEach(n=>run(n,next));}};
      el.childNodes.forEach(n=>run(n));const text=runs.map(r=>r.text).join('').trim();if(text)blocks.push({type:blockType,text,bold:runs.length>0&&runs.every(r=>r.bold),italic:runs.length>0&&runs.every(r=>r.italic),underline:runs.length>0&&runs.every(r=>r.underline),runs:richRuns});
    } else el.childNodes.forEach(n=>walk(n,type));
  };
  editor.childNodes.forEach(n=>walk(n));return blocks;
}
// The text-only Word path has no place for comments, tracked changes, sections or boxes, so it must not be used for them.
function pagesHasMoreThanDocxWords() {
  return Boolean(editor.querySelector('ins, del, [data-pages-comment], .pages-footnote, hr[data-pages-section], hr[data-pages-column-break], [data-pages-wrap], [class^="pages-own-"], .pages-index-mark, .pages-bookmark, .pages-field, .pages-tab, [data-pages-levels], .pages-ref'));
}
// Word files with tables, lists or mixed looks. With the changed words put back, the document must be exactly
// the one that was opened. Then only words were changed, and they can be written into the original file.
async function collectChangedDocxWords(doc, html) {
  if (pagesHasMoreThanDocxWords()) return null;
  const words = window.BrightdeskPagesDocxText.pieces(html);
  const before = await window.brightdesk.originalDocxWords(doc.docxSourceId, words);
  const opened = before && window.BrightdeskPagesDocxText.withPieces(html, before);
  if (!opened) return null;
  return await fingerprintPagesDocxState({ ...doc, html: opened }) === doc.docxSourceFingerprint ? words : null;
}
async function exportPayload(){
  const doc=activeDoc(),title=$('doc-title').value||'Brightdesk file';doc.title=storedPagesTitle(title);
  if(state.app==='pages'){
    const sourceProjection = doc.docxSourceId && doc.docxSourceLayoutFingerprint ? collectDocxSourceProjection() : undefined;
    const html=serializePagesDocument();
    let docxSourceUnchanged=false;
    let docxSourceLayoutUnchanged=false;
    let docxProjection;
    let docxWords;
    if(doc.docxSourceId && doc.docxSourceFingerprint){
      try { docxSourceUnchanged=await fingerprintPagesDocxState({ ...doc, html })===doc.docxSourceFingerprint; }
      catch { docxSourceUnchanged=false; }
    }
    if(doc.docxSourceId && doc.docxSourceLayoutFingerprint){
      try {
        docxSourceLayoutUnchanged=await fingerprintPagesDocxLayoutState(doc)===doc.docxSourceLayoutFingerprint;
        if(pagesHasMoreThanDocxWords()) docxSourceLayoutUnchanged=docxSourceUnchanged;
        if(docxSourceLayoutUnchanged && !docxSourceUnchanged) docxProjection=sourceProjection;
      } catch { docxSourceLayoutUnchanged=false; }
    }
    if(doc.docxSourceId && doc.docxSourceFingerprint && !docxSourceUnchanged && !docxProjection){
      try { docxWords=await collectChangedDocxWords(doc, html); }
      catch { docxWords=null; }
      if(docxWords) docxSourceLayoutUnchanged=true;
    }
    return {
      kind:'pages',title,html,blocks:collectDocxBlocks(),
      rich:window.BrightdeskPagesRichText.read(editor, { withReview:true }),
      page:pageLayout.normalizePageLayout(doc.pageSettings || {}),
      running:pagesRunning.runningOf(doc) || undefined,
      extras:pagesExtrasOf(doc) || undefined,
      importWarnings:normalisePagesImportWarnings(doc.importWarnings),
      ...(doc.docxSourceId ? { docxSourceId:doc.docxSourceId, docxSourceUnchanged, docxSourceLayoutUnchanged, ...(docxProjection ? { docxProjection } : {}), ...(docxWords ? { docxWords } : {}) } : {})
    };
  }
  if(state.app==='sheets')return {kind:'sheets',title,rows:doc.cells||[]};
  if(state.app==='slides')return {kind:'slides',title,slides:doc.slides||[]};
  return {kind:'notes',title,text:$('notes-editor').value||''};
}
async function exportCurrent(){try{const payload=await exportPayload();const result=await window.brightdesk.exportFile(payload);if(result?.canceled)return false;if(state.app==='pages')await clearPageRecoverySnapshot();setStatus(result?.preservedSourcePackage?'Original Word document preserved':result?.appliedDocxTextTransaction?'Word text edits saved; other Word content preserved':'Exported successfully');return true;}catch(error){alert(window.BrightdeskFileProblems.saving('Export failed', error));return false;}}
async function exportPdf(){try{const settings=pageLayout.normalizePageLayout(activeDoc().pageSettings||{});const result=await window.brightdesk.exportPdf({title:$('doc-title').value,pageSize:settings.size,landscape:settings.orientation==='landscape',mixedPages:launchAppId==='pages'&&pagesPagesAreMixed()});if(result?.canceled)return false;if(state.app==='pages')await clearPageRecoverySnapshot();setStatus('PDF exported');return true;}catch(error){alert(window.BrightdeskFileProblems.saving('PDF export failed', error));return false;}}
function importProject(data){
  if (launchAppId && data?.kind && data.kind !== launchAppId) throw new Error(`This Brightdesk ${appLabel(launchAppId)} installation opens ${appLabel(launchAppId)} files only.`);
  if(data?.docs && typeof data.docs === 'object'){
    state.docs={...clone(defaults),...data.docs};
    for (const id of Object.keys(configs)) if (!state.docs[id] || typeof state.docs[id] !== 'object') state.docs[id] = clone(defaults[id]);
    // A project import is a new local document identity; do not attach another document's cache.
    delete state.docs.pages.wordcraftDocumentId;
    ensurePagesWordCraftDocumentId(state.docs.pages);
    state.docs.pages.importWarnings = normalisePagesImportWarnings(state.docs.pages.importWarnings);
    const preferred = configs[state.app] ? state.app : 'pages';
    const target = state.setupComplete && installedApp(preferred) ? preferred : 'pages';
    if (!state.setupComplete || !installedApp(target)) { state.installedApps = [target]; state.setupComplete = true; }
    state.app = target; state.view = 'workspace'; state.ribbonTab = 'home'; state.focusMode = false;
    saveAppSetup(); return;
  }
  const kind=data?.kind;if(!configs[kind])throw new Error('This file could not be imported.');
  if (!installedApp(kind)) { state.installedApps.push(kind); state.setupComplete = true; saveAppSetup(); }
  if(kind==='pages')state.docs.pages={
    title:data.title||'Imported document',
    html:data.html?safeHtml(data.html):`<p>${escapeHtml(data.text||'')}</p>`,
    importWarnings:normalisePagesImportWarnings(data.importWarnings),
    ...(pagesRunning.normalizeRunning(data.running) ? { running:pagesRunning.normalizeRunning(data.running) } : {}),
    ...(pagesExtrasOf(data) ? { extras:pagesExtrasOf(data) } : {}),
    ...(typeof data.docxSourceId==='string' && /^[a-f0-9]{64}$/.test(data.docxSourceId) ? { docxSourceId:data.docxSourceId } : {})
  };
  if(kind==='pages') ensurePagesWordCraftDocumentId(state.docs.pages);
  if(kind==='sheets')state.docs.sheets={title:data.title||'Imported spreadsheet',cells:(data.cells||[]).map(row=>row.map(v=>String(v??'')))};
  if(kind==='slides')state.docs.slides={title:data.title||'Imported presentation',slides:data.slides||clone(defaults.slides.slides),current:0};
  if(kind==='notes')state.docs.notes={title:data.title||'Imported note',text:data.text||''};
  state.app=kind; state.ribbonTab='home';
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
async function openFile(choose = () => window.brightdesk.openFile()){
  if(pagesAutosave.hasUnsavedChanges()&&!confirm('You have changes that are not saved. Open another file and lose them?'))return false;
  try{
    const data=await drawPagesFileEquations(await unlockPagesFile(await choose()));
    if(!data)return false;
    const freshDocxImport = data?.kind === 'pages' && typeof data.docxSourceId === 'string';
    stopPagesReadAloud(false);
    importProject(data);
    render();
    const doc = state.docs.pages;
    if(freshDocxImport && state.app==='pages' && doc.docxSourceId && !doc.docxSourceFingerprint){
      // Read before anything waits. Words typed from here on are changes, and must not count as the opened file.
      doc.html=serializePagesDocument();
      const opened=readPagesDocxInput(doc);
      const openedFingerprint=fingerprintPagesDocxState(doc).catch(() => null);
      let bound=false;
      try { bound=await bindPagesDocxSourceParagraphs(doc, opened); }
      catch (error) {
        console.warn('The DOCX source paragraph map could not be established.', error);
      }
      let fingerprint=null;
      try { fingerprint=await (bound ? fingerprintPagesDocxState(doc) : openedFingerprint); } catch {}
      if(fingerprint) doc.docxSourceFingerprint=fingerprint;
      else {
        delete doc.docxSourceId;
        delete doc.docxSourceLayoutFingerprint;
        doc.importWarnings.push('The original Word file could not be kept with this document.');
      }
      if(state.docs.pages!==doc) return true;
      doc.html=serializePagesDocument();
    }
    savePagesNow();
    setStatus('File opened');
    return true;
  }catch(error){alert(window.BrightdeskFileProblems.opening('Could not open file', error));return false;}
}
async function saveProject(){
  try {
    const result = await window.brightdesk.saveProject({ title: $('doc-title').value, docs: state.docs });
    if (result?.canceled) return false;
    if (state.app === 'pages') { savePagesNow(); await clearPageRecoverySnapshot(); }
    setStatus('Project saved');
    return true;
  } catch (error) {
    alert(window.BrightdeskFileProblems.saving('Could not save project', error));
    return false;
  }
}
function renderPagesFileDetails() {
  const doc = state.docs.pages || defaults.pages;
  $('pages-file-title').textContent = shownPagesTitle(String(doc.title || defaults.pages.title));
  $('pages-file-word-count').textContent = String((editor.innerText.trim().match(/\S+/g) || []).length);
  const pageCount = editor.querySelectorAll('.pages-document-page').length;
  $('pages-file-page-count').textContent = pageCount ? String(pageCount) : 'Not available';
}
function openPagesBackstage() {
  if (state.app !== 'pages') return;
  if (launchAppId === 'pages') return openPagesFileArea();
  const active = document.activeElement;
  pagesFileReturnFocus = active && active !== $('pages-file-back') && !active.closest?.('#pages-file-backstage') ? active : $('pages-file-button');
  activeDoc().html = serializePagesDocument();
  activeDoc().title = storedPagesTitle($('doc-title').value);
  persist();
  state.fileBackstageOpen = true;
  renderPagesFileDetails();
  $('pages-file-backstage').hidden = false;
  $('workspace').classList.add('pages-file-open');
  $('pages-file-back').focus();
}
function closePagesBackstage() {
  state.fileBackstageOpen = false;
  $('pages-file-backstage').hidden = true;
  $('workspace').classList.remove('pages-file-open');
  const target = pagesFileReturnFocus;
  pagesFileReturnFocus = null;
  if (target?.isConnected && !target.closest('[hidden]')) target.focus();
  else $('pages-file-button').focus();
}
// The desktop program asks this when the window is closing with unsaved changes.
async function finishPagesClose(choice) {
  if (choice === 'save' && !executePagesQuickCommand('save')) return false;
  await clearPageRecoverySnapshot();
  return true;
}
async function executePagesFileAction(action) {
  switch (action) {
    case 'new': {
      if (pageHasRecoverableState(activeDoc())) {
        const shouldSave = confirm('Save the current document as a Brightdesk project before creating a new blank document?');
        if (!shouldSave) return false;
        const saved = await saveProject();
        if (!saved) return false;
      }
      recoveryDismissed = true;
      await clearPageRecoverySnapshot();
      state.docs.pages = clone(defaults.pages);
      ensurePagesWordCraftDocumentId(state.docs.pages);
      state.fileBackstageOpen = false;
      state.ribbonTab = 'home';
      savePagesNow();
      pagesFileReturnFocus = null;
      render();
      editor.focus();
      setStatus('New blank document created');
      return true;
    }
    case 'open':
      closePagesBackstage();
      return await openFile();
    case 'save': {
      const saved = executePagesQuickCommand('save');
      closePagesBackstage();
      return saved;
    }
    case 'save-project': {
      closePagesBackstage();
      return await saveProject();
    }
    case 'export':
      closePagesBackstage();
      return await exportCurrent();
    case 'pdf':
      closePagesBackstage();
      return await exportPdf();
    case 'print':
      closePagesBackstage();
      window.print();
      return true;
    default:
      return false;
  }
}
function setApp(app){if((launchAppId && app !== launchAppId) || !(configs[app] || genericConfigs[app]) || !installedApp(app))return;if(state.app==='pages'&&app!=='pages')stopPagesReadAloud(false);state.fileBackstageOpen=false;pagesFileReturnFocus=null;state.app=app;state.view='workspace';state.ribbonTab='home';render();persist();}

document.querySelectorAll('.nav[data-app]').forEach(btn=>btn.addEventListener('click',()=>setApp(btn.dataset.app)));
$('manage-apps').addEventListener('click',()=>{if (launchAppId) return; state.view='manager';render();});
$('manage-languages').addEventListener('click',openLanguageManager);
$('manage-voice-conversion').addEventListener('click', async () => {
  const button = $('manage-voice-conversion');
  button.disabled = true;
  try {
    await window.brightdesk.openVoiceConversion();
  } catch (error) {
    alert('Brightdesk Voice could not open: ' + (error?.message || 'conversion-failed'));
  } finally {
    button.disabled = false;
  }
});
$('display-language').addEventListener('change',event=>changeDisplayLanguage(event.target.value));
$('proofing-language').addEventListener('change',event=>changeProofingLanguage(event.target.value));
$('typing-font').addEventListener('change',event=>changeTypingFont(event.target.value));
$('follow-computer-language').addEventListener('click',async()=>{
  try { await followComputerLanguage({ again: true }); } catch (error) { console.warn('The language of this computer could not be used.', error); }
  render();
});
$('dictionary-search').addEventListener('input',renderAvailableDictionaryCatalogue);
$('proofing-dictionary').addEventListener('change',event=>{state.selectedDictionary=event.target.value;localStorage.setItem('brightdesk-selected-dictionary',state.selectedDictionary);renderToolbar();});
$('check-current-document').addEventListener('click',checkCurrentDocumentSpelling);
$('back-to-apps').addEventListener('click',()=>{state.view=state.setupComplete?'workspace':'manager';render();});
$('finish-app-setup').addEventListener('click',()=>{if(state.setupComplete){state.view='workspace';render();}else completeAppSetup();});
$('doc-title').addEventListener('change',()=>{activeDoc().title=storedPagesTitle($('doc-title').value);persist();});
// A page keeps its header and footer in a shadow root, and the caret cannot sit in such a page while it is empty.
// So an empty document gets its first line as soon as someone goes to write in it.
function startPagesFirstLine() {
  const page = editor.firstElementChild;
  if (state.app !== 'pages' || editor.childElementCount !== 1 || !page.classList.contains('pages-document-page') || page.childNodes.length) return;
  const line = document.createElement('p');
  line.append(document.createElement('br'));
  page.append(line);
  window.getSelection().collapse(line, 0);
}
['focus', 'mousedown', 'keydown'].forEach(name => editor.addEventListener(name, startPagesFirstLine));
editor.addEventListener('blur', () => rememberPagesEditorSelection());
editor.addEventListener('beforeinput', typePagesTextWithFormat);
pagesAdvancedOptions = window.BrightdeskPagesAdvancedOptions.create({
  window,
  editor,
  name: { value: pagesReviewer, set: setPagesReviewer },
  turns: {
    spelling: { isOn: () => editor.spellcheck, set: on => { editor.spellcheck = on; refreshPagesSpelling(); renderToolbar(); } },
    ruler: { isOn: () => state.showRuler, set: on => { state.showRuler = on; updatePagesRuler(); updatePagesSideRuler(); renderToolbar(); } },
    marks: { isOn: pagesMarksAreShown, set: on => { editor.classList.toggle('shows-marks', on); renderToolbar(); } }
  },
  isPages: () => state.app === 'pages',
  isTracking: () => pagesTrackingChanges(),
  paste: () => window.brightdesk.useClipboard('paste').catch(() => setStatus('The clipboard could not be used.')),
  setStatus,
  rulers: () => {
    updatePagesRuler();
    updatePagesSideRuler();
  },
  theme: applyPagesTheme
});
editor.addEventListener('compositionstart', startPagesComposition);
editor.addEventListener('compositionend', finishPagesComposition);
window.BrightdeskPagesTypingWindow?.start();
editor.addEventListener('input',()=>{if(state.app==='pages'){showPagesHint();activeDoc().html=serializePagesDocument();schedulePagesPagination();}else{activeDoc().html=editor.innerHTML;}persist();refreshPagesOutline();if(!$('pages-find-panel').hidden)refreshPagesFindStatus();});
$('pages-outline-search').addEventListener('input', refreshPagesOutline);
document.addEventListener('keydown', event => {
  if (state.app !== 'pages') return;
  if (state.fileBackstageOpen && event.key === 'Escape') {
    event.preventDefault();
    closePagesBackstage();
    return;
  }
  if (event.altKey && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    openPagesBackstage();
    return;
  }
  if (event.altKey) return;
  if (event.ctrlKey && event.key === 'F1') {
    event.preventDefault();
    togglePagesRibbon();
    return;
  }
  const modifier = event.ctrlKey || event.metaKey;
  if (!modifier) return;
  if (event.key.toLowerCase() === 'n') {
    event.preventDefault();
    void executePagesFileAction('new');
    return;
  }
  if (event.key.toLowerCase() === 'p') {
    event.preventDefault();
    void executePagesFileAction('print');
    return;
  }
  if (event.key.toLowerCase() === 's') {
    event.preventDefault();
    executePagesQuickCommand('save');
    return;
  }
  // With Shift this is a column break, which the list of shortcuts looks after.
  if (event.key === 'Enter' && event.shiftKey) return;
  if (event.key === 'Enter' && (event.target === editor || editor.contains(event.target))) {
    event.preventDefault();
    insertPagesPageBreak();
    return;
  }
  if (!['f','h'].includes(event.key.toLowerCase())) return;
  if (event.key.toLowerCase() === 'h' && (!event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  openPagesFindPanel(event.key.toLowerCase() === 'h');
});
$('pages-find-toggle').addEventListener('click', () => {
  const panel = $('pages-find-panel');
  panel.hidden = !panel.hidden;
  $('pages-find-toggle').setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) $('pages-find-query').focus();
});
$('pages-find-query').addEventListener('input', refreshPagesFindStatus);
$('pages-find-case').addEventListener('change', refreshPagesFindStatus);
$('pages-find-whole-word').addEventListener('change', refreshPagesFindStatus);
$('pages-find-next').addEventListener('click', findNextPagesMatch);
$('pages-replace-one').addEventListener('click', replaceCurrentPagesMatch);
$('pages-replace-all').addEventListener('click', replaceAllPagesMatches);
$('recovery-open').addEventListener('click',async()=>{
  if(!recoveryCandidate)return;
  stopPagesReadAloud(false);
  try{
    const record=await window.brightdesk.readRecovery(recoveryCandidate.id);
    if(!record||record.productId!=='pages')throw new Error('This recovery copy is no longer available.');
    state.docs.pages={
      title:record.title,html:safeHtml(record.html),
      pageSettings:pageLayout.normalizePageLayout(record.pageSettings||{}),
      styleSet:pagesStyleSets.normalizeStyleSet(record.styleSet),
      watermark:pagesStyleSets.normalizeWatermark(record.watermark),
      pageColor:pagesStyleSets.normalizePageColor(record.pageColor),
      pageBorder:pagesStyleSets.normalizePageBorder(record.pageBorder),
      ...(pagesRunning.normalizeRunning(record.running) ? { running:pagesRunning.normalizeRunning(record.running) } : {}),
      ...(pagesExtrasOf(record) ? { extras:pagesExtrasOf(record) } : {}),
      importWarnings:normalisePagesImportWarnings(record.importWarnings),
      ...(record.docxSourceId && record.docxSourceFingerprint ? {
        docxSourceId:record.docxSourceId,
        docxSourceFingerprint:record.docxSourceFingerprint,
        ...(record.docxSourceLayoutFingerprint ? { docxSourceLayoutFingerprint:record.docxSourceLayoutFingerprint } : {})
      } : {})
    };
    ensurePagesWordCraftDocumentId(state.docs.pages);
    pageRecoveryHasSnapshot=true;
    state.app='pages';state.view='workspace';state.ribbonTab='home';state.focusMode=false;
    recoveryDismissed=true;persist();render();
    setStatus('Recovered copy opened. Save or export it as a new document.');
  }catch(error){alert(`Could not recover this document: ${error.message}`);await refreshRecoveryCandidate();}
});
$('recovery-discard').addEventListener('click',async()=>{
  if(!recoveryCandidate)return;
  if(!confirm('Discard this recovery copy? This does not delete any original document file.'))return;
  try{
    await window.brightdesk.deleteRecovery(recoveryCandidate.id);
    recoveryCandidate=null;pageRecoveryHasSnapshot=false;pageRecoveryDirty=false;recoveryDismissed=true;renderRecoveryBanner();
    markPageRecoveryDirty();
    setStatus('Recovery copy discarded');
  }catch(error){alert(`Could not discard this recovery copy: ${error.message}`);}
});
$('notes-editor').addEventListener('input',()=>{activeDoc().text=$('notes-editor').value;persist();});
$('todo-create-form').addEventListener('submit', createTodoTask);
$('todo-search').addEventListener('input', event => { state.todoQuery = event.target.value; renderTodoWorkspace(); });
document.querySelectorAll('[data-todo-view]').forEach(button => button.addEventListener('click', () => { state.todoView = button.dataset.todoView; renderTodoWorkspace(); }));
$('lists-new-list-form').addEventListener('submit', createBrightdeskList);
$('lists-record-form').addEventListener('submit', saveListRecord);
$('lists-add-record').addEventListener('click',()=>openListRecordForm());
$('lists-column-form').addEventListener('submit',addBrightdeskListColumn);
$('lists-search').addEventListener('input',event=>{listQuery=event.target.value;renderListsWorkspace();});
$('lists-status-filter').addEventListener('change',event=>{listStatusFilter=event.target.value;renderListsWorkspace();});
$('lists-sort-button').addEventListener('click',()=>{const list=currentList();if(!list)return;const sorted=window.BrightdeskListsService.sortItems(list.items,$('lists-sort-column').value,$('lists-sort-direction').value);list.items=sorted;saveLists();renderListsWorkspace();});
$('lists-rename').addEventListener('click',renameCurrentList);
$('lists-delete').addEventListener('click',deleteCurrentList);
$('lists-column-type').addEventListener('change',()=>{$('lists-column-options-wrap').hidden=$('lists-column-type').value!=='choice';});
document.querySelectorAll('#pages-quick-access [data-pages-command]').forEach(button => {
  button.addEventListener('mousedown', event => {
    if (editor === document.activeElement || editor.contains(document.activeElement)) event.preventDefault();
  });
});
document.querySelector('#pages-quick-access [data-pages-command="save"]').addEventListener('click', () => executePagesQuickCommand('save'));
document.querySelector('#pages-quick-access [data-pages-command="undo"]').addEventListener('click', () => executePagesQuickCommand('undo'));
document.querySelector('#pages-quick-access [data-pages-command="redo"]').addEventListener('click', () => executePagesQuickCommand('redo'));
$('pages-file-button').addEventListener('click', openPagesBackstage);
$('pages-file-back').addEventListener('click', closePagesBackstage);
document.querySelectorAll('[data-pages-file-action]').forEach(button => {
  button.addEventListener('click', () => { void executePagesFileAction(button.dataset.pagesFileAction); });
});
$('pages-ribbon-toggle').addEventListener('click', togglePagesRibbon);
// A ribbon opened for a moment closes after a command (not a button that opens a menu), a click outside it, or Escape.
function closePagesRibbonPeek(happening) {
  if (!state.ribbonPeek) return;
  state.ribbonPeek = pagesRibbonControls.nextPeek(state.ribbonCollapsed, state.ribbonPeek, happening);
  applyPagesRibbonCollapsed();
}
$('toolbar').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button && !button.disabled && !button.hasAttribute('aria-haspopup') && !button.hasAttribute('aria-expanded')) closePagesRibbonPeek('command');
});
document.addEventListener('pointerdown', event => {
  if (!state.ribbonPeek || event.target.closest('#ribbon-tabs, #toolbar, #pages-ribbon-toggle')) return;
  closePagesRibbonPeek('outside');
}, true);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closePagesRibbonPeek('escape');
});
$('pages-zoom-out').addEventListener('click', () => changeEditorZoom(-10));
$('pages-zoom-reset').addEventListener('click', () => { state.editorZoom = 100; applyEditorZoom(); });
$('pages-zoom-in').addEventListener('click', () => changeEditorZoom(10));
editor.closest('.pages-editor-column').addEventListener('scroll', () => {
  if (pagesStatusFrame) return;
  pagesStatusFrame = requestAnimationFrame(() => { pagesStatusFrame = null; updatePagesStatusBar(); });
}, { passive: true });
systemDarkMode.addEventListener('change', applyPagesTheme);
$('export-button').addEventListener('click',exportCurrent);$('open-button').addEventListener('click',()=>openFile());$('save-project').addEventListener('click',saveProject);
function setUpdateMessage(message, loading = false) {
  const msg = $('update-message');
  msg.hidden = false;
  if (!loading) {
    msg.textContent = message;
    return;
  }
  const spinner = document.createElement('span');
  spinner.className = 'bd-motion-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  spinner.textContent = '◌';
  msg.replaceChildren(spinner, document.createTextNode(' ' + message));
}

$('updates-button').addEventListener('click', async () => {
  setUpdateMessage(t('common.updateChecking'), true);
  try {
    const result = await window.brightdesk.checkForUpdates();
    if (!result?.ok) setUpdateMessage(result?.message || 'Update checks are not configured yet.');
  } catch (error) {
    setUpdateMessage(`Update check failed: ${error.message}`);
  }
});
window.brightdesk.onUpdateState?.(updateState => {
  const loading = updateState.status === 'checking' || updateState.status === 'downloading';
  setUpdateMessage(updateState.message || 'Brightdesk update status changed.', loading);

  const addActionButton = (label, action, workingLabel) => {
    const button = document.createElement('button');
    button.className = 'text-button';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = workingLabel;
      try {
        const result = await action();
        if (result?.ok === false) throw new Error(result.message || 'The update action could not be completed.');
      } catch (error) {
        button.disabled = false;
        button.textContent = label;
        setUpdateMessage(error.message || 'The update action failed.');
      }
    });
    $('update-message').append(' ', button);
  };

  if (updateState.status === 'available') {
    addActionButton('Download update', () => window.brightdesk.downloadUpdate(), 'Starting download…');
  }
  if (updateState.status === 'downloaded') {
    addActionButton('Install update', () => window.brightdesk.installUpdate(), 'Installing…');
  }
});

const productSidebar = document.querySelector('.sidebar');
const productSidebarToggle = $('sidebar-toggle');
function setSidebarState(sidebarState) {
  if (!productSidebar || !productSidebarToggle) return;
  const compact = sidebarState === 'compact';
  productSidebar.classList.toggle('is-compact', compact);
  const label = compact ? 'Expand navigation' : 'Collapse navigation';
  productSidebarToggle.setAttribute('aria-expanded', String(!compact));
  productSidebarToggle.setAttribute('aria-label', label);
  productSidebarToggle.title = label;
}
function syncSidebarDensity() {
  setSidebarState(launchAppId && window.innerWidth <= 1007 ? 'compact' : 'expanded');
}
productSidebarToggle?.addEventListener('click', () => {
  if (!launchAppId) return;
  setSidebarState(productSidebar.classList.contains('is-compact') ? 'expanded' : 'compact');
});
window.addEventListener('resize', syncSidebarDensity);
syncSidebarDensity();
let pageRecoverySavedAt = Date.now();
window.setInterval(() => {
  if (!pagesAdvancedOptions.isTimeToSave(pageRecoverySavedAt, Date.now())) return;
  pageRecoverySavedAt = Date.now();
  void flushPageRecovery();
}, 10000);
window.addEventListener('beforeunload', () => stopPagesReadAloud(false));
window.addEventListener('blur', () => { void flushPageRecovery(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flushPageRecovery(); });

loadLocal();startAutosave();startPagesMacros();arrangePagesWindow();startPagesMiniToolbar();showPagesSaveState({ enabled: pagesAutosave.isEnabled(), unsaved: false, failed: false });window.brightdesk.onFinishClose?.(finishPagesClose);$('platform').textContent=`Brightdesk desktop · ${window.brightdesk.platform}`;
(async()=>{
  try {
    const version = await window.brightdesk.getVersion();
    if (version) { $('version-label').textContent = `Version ${version}`; $('footer-version').textContent = `Brightdesk ${version}`; }
  } catch (error) { console.warn('The desktop version could not be read.', error); }
  try { await refreshLanguageData(); } catch(error) { console.error('Language packs could not be loaded.',error); }
  try { await refreshDictionaries(); } catch(error) { console.error('Spelling dictionaries could not be loaded.',error); }
  try { await followComputerLanguage({ fonts: false }); } catch (error) { console.warn('The language of this computer could not be used.', error); }
  // Draw the work before asking for the fonts. Listing them can take many seconds, and until the page is drawn
  // there is nothing to type in, so words typed early would be lost.
  drawKeepingTypingPlace(render);
  try { await refreshRecoveryCandidate(); } catch(error) { console.error('Recovery copies could not be checked.',error); }
  // A file opened from the computer, such as by double-clicking it, does not wait for the fonts either.
  if (launchAppId === 'pages') {
    window.brightdesk.onFileWaiting(openWaitingPagesFile);
    void openWaitingPagesFile();
  }
  state.fontFamilies = await readFontFamilies();
  applyTypingFont();
  try { await followComputerLanguage(); } catch (error) { console.warn('The language of this computer could not be used.', error); }
  // The page is already on screen. Drawing it again would close an open font list and forget a font just picked.
  if (state.view !== 'workspace') render();
})();
