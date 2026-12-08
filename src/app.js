const $ = (id) => document.getElementById(id);
const t = (key) => window.BrightdeskI18n.t(key);
const defaults = {
  pages: { title: 'Untitled document', html: '', customStyles: [], customCharacterStyles: [], styleSet: 'brightdesk', watermark: 'none', pageColor: 'white', pageBorder: 'subtle' },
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
if (launchAppId) document.documentElement.classList.add('is-product-window');
const catalog = fullCatalog;
const installableCatalog = catalog.filter(item => item.availability === 'available');
const state = {
  app: launchAppId || 'pages', view: 'workspace', docs: structuredClone(defaults),
  todoView: 'my-day', todoQuery: '',
  selectedCell: { row: 0, col: 0 }, update: null, ribbonTab: 'home', ribbonCollapsed: false, fileBackstageOpen: false,
  installedApps: [], setupComplete: false, firstRunSelection: new Set(installableCatalog.map(item => item.id)),
  slideTheme: 'lavender', focusMode: false, showRuler: true, theme: 'light', editorZoom: 100, sheetZoom: 100,
  languageCatalog: [], installedLanguagePacks: [], spellCheckerLanguages: [], usesNativeMacSpellChecker: false,
  displayLanguage: 'en-AU', proofingLanguage: 'en-AU',
  installedDictionaries: [], dictionaryCatalogue: [], selectedDictionary: localStorage.getItem('brightdesk-selected-dictionary') || ''
};
let pagesFileReturnFocus = null;
let pagesPrintPrinters = [];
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
const pagesCustomStyles = window.BrightdeskPagesCustomStyles;
const pagesCustomCharacterStyles = window.BrightdeskPagesCharacterStyles;
let pagesEditingCustomCharacterStyleId = null;
const pagesFormatPainter = window.BrightdeskPagesFormatPainter;
let pagesEditingCustomStyleId = null;
let pagesFormatPainterSnapshot = null;
let pagesFormatPainterActive = false;
const pagesReferences = window.BrightdeskPagesReferences;
const pagesReadAloud = window.BrightdeskPagesReadAloud;
const pagesTheme = window.BrightdeskPagesTheme;
const pagesRibbonControls = window.BrightdeskPagesRibbonControls;
const pagesKeyboardShortcuts = window.BrightdeskPagesKeyboardShortcuts;
const pagesRibbonCustomisation = window.BrightdeskPagesRibbonCustomisation;
const pagesReusableContent = window.BrightdeskPagesReusableContent;
const PAGES_REUSABLE_CONTENT_STORAGE_KEY = 'brightdesk-pages-reusable-content-v1';
let pagesReusableEntries = [];
let pagesReusableSelectedId = null;
const PAGES_RIBBON_SETTINGS_KEY = 'brightdesk-pages-ribbon-settings-v1';
let pagesRibbonSettings = loadPagesRibbonSettings();
let pagesRibbonPendingSettings = null;
let pagesRibbonSelectedTabId = 'home';
let pagesRibbonSelectedGroupId = null;
let pagesRibbonSelectedCommandId = 'save';
let pagesOptionsView = 'keyboard';
const pagesShortcutPlatform = window.brightdesk.platform || 'win32';
const PAGES_SHORTCUT_SETTINGS_KEY = 'brightdesk-pages-keyboard-shortcuts-v1';
let pagesShortcutSettings = loadPagesShortcutSettings();
let pagesShortcutSelectedCommand = 'save';
let pagesShortcutPending = null;
let pagesShortcutCapturing = false;
const commonJsonStorage = window.BrightdeskCommonLibs;
if (!commonJsonStorage) throw new Error('Brightdesk common storage helper was not loaded.');
if (!pagesStyleSets) throw new Error('Brightdesk Pages style-set definitions were not loaded.');
if (!pagesCustomStyles) throw new Error('Brightdesk Pages custom-style definitions were not loaded.');
if (!pagesCustomCharacterStyles) throw new Error('Brightdesk Pages character-style definitions were not loaded.');
if (!pagesFormatPainter) throw new Error('Brightdesk Pages Format Painter helpers were not loaded.');
if (!pagesReferences) throw new Error('Brightdesk Pages references helpers were not loaded.');
if (!pagesReadAloud) throw new Error('Brightdesk Pages Read Aloud helpers were not loaded.');
if (!pagesTheme) throw new Error('Brightdesk Pages theme helpers were not loaded.');
if (!pagesRibbonControls) throw new Error('Brightdesk Pages ribbon controls were not loaded.');
if (!pagesKeyboardShortcuts) throw new Error('Brightdesk Pages keyboard shortcuts were not loaded.');
if (!pagesRibbonCustomisation) throw new Error('Brightdesk Pages ribbon customisation helpers were not loaded.');
if (!pagesReusableContent) throw new Error('Brightdesk Pages reusable content helpers were not loaded.');
pagesReusableEntries = loadPagesReusableContentEntries();

function loadPagesShortcutSettings() {
  try {
    const saved = localStorage.getItem(PAGES_SHORTCUT_SETTINGS_KEY);
    return pagesKeyboardShortcuts.normaliseSettings(saved ? JSON.parse(saved) : null, pagesShortcutPlatform);
  } catch {
    return pagesKeyboardShortcuts.getDefaultSettings(pagesShortcutPlatform);
  }
}
function persistPagesShortcutSettings(settings) {
  try {
    localStorage.setItem(PAGES_SHORTCUT_SETTINGS_KEY, JSON.stringify(settings));
    pagesShortcutSettings = settings;
    return true;
  } catch {
    setPagesShortcutStatus('Shortcut settings could not be saved on this device.');
    return false;
  }
}
function setPagesShortcutStatus(message) {
  const status = $('pages-shortcut-settings-status');
  if (status) status.textContent = String(message || '');
}
function selectedPagesShortcutCommand() {
  return pagesKeyboardShortcuts.COMMANDS.find(command => command.id === pagesShortcutSelectedCommand)
    || pagesKeyboardShortcuts.COMMANDS[0];
}
function renderPagesShortcutCommandList() {
  const select = $('pages-shortcut-command');
  const query = String($('pages-shortcut-search').value || '').trim().toLocaleLowerCase();
  const commands = pagesKeyboardShortcuts.COMMANDS.filter(command =>
    !query || (command.label + ' ' + command.description + ' ' + command.category).toLocaleLowerCase().includes(query));
  if (!commands.some(command => command.id === pagesShortcutSelectedCommand)) {
    pagesShortcutSelectedCommand = commands[0]?.id || 'save';
  }
  select.replaceChildren();
  for (const command of commands) {
    const option = document.createElement('option');
    option.value = command.id;
    option.textContent = command.label + ' · ' + command.category;
    select.append(option);
  }
  select.value = pagesShortcutSelectedCommand;
  renderPagesShortcutCommandDetails();
}
function renderPagesShortcutCommandDetails() {
  const command = selectedPagesShortcutCommand();
  const assignments = pagesShortcutSettings.assignments[command.id] || [];
  $('pages-shortcut-command-title').textContent = command.label;
  $('pages-shortcut-command-description').textContent = command.description;
  $('pages-shortcut-current-value').textContent = assignments.length
    ? assignments.map(value => pagesKeyboardShortcuts.formatShortcut(value, pagesShortcutPlatform)).join('  ·  ')
    : 'No shortcut assigned';
  $('pages-shortcut-remove').disabled = assignments.length === 0;
  $('pages-shortcut-reset-command').disabled = JSON.stringify(assignments)
    === JSON.stringify(pagesKeyboardShortcuts.getDefaultSettings(pagesShortcutPlatform).assignments[command.id]);
  $('pages-shortcut-assign').disabled = !pagesShortcutPending;
  if (!pagesShortcutCapturing && !pagesShortcutPending) {
    $('pages-shortcut-capture').textContent = 'Record new shortcut';
    $('pages-shortcut-capture').setAttribute('aria-pressed', 'false');
  }
}
function renderPagesShortcutSettings() {
  renderPagesShortcutCommandList();
  setPagesShortcutStatus('Shortcut settings are stored only on this device.');
}
function loadPagesRibbonSettings() {
  try {
    const saved = localStorage.getItem(PAGES_RIBBON_SETTINGS_KEY);
    return pagesRibbonCustomisation.normaliseSettings(saved ? JSON.parse(saved) : null);
  } catch {
    return pagesRibbonCustomisation.getDefaultSettings();
  }
}
function clonePagesRibbonSettings(settings) {
  return JSON.parse(JSON.stringify(settings));
}
function persistPagesRibbonSettings(settings) {
  const validation = pagesRibbonCustomisation.validateSettings(settings);
  if (!validation.ok) {
    setPagesRibbonStatus('Ribbon settings were not saved: ' + validation.errors.join(' '));
    return false;
  }
  try {
    localStorage.setItem(PAGES_RIBBON_SETTINGS_KEY, JSON.stringify(validation.settings));
    pagesRibbonSettings = validation.settings;
    return true;
  } catch {
    setPagesRibbonStatus('Ribbon settings could not be saved on this device.');
    return false;
  }
}
function setPagesRibbonStatus(message) {
  const status = $('pages-ribbon-settings-status');
  if (status) status.textContent = String(message || '');
}
function beginPagesRibbonEditing() {
  pagesRibbonPendingSettings = clonePagesRibbonSettings(pagesRibbonSettings);
  pagesRibbonSelectedTabId = state.app === 'pages' && pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, state.ribbonTab)
    ? state.ribbonTab : 'home';
  pagesRibbonSelectedGroupId = null;
  renderPagesRibbonEditor();
}
function pagesRibbonDraftIsDirty() {
  return Boolean(pagesRibbonPendingSettings)
    && JSON.stringify(pagesRibbonPendingSettings) !== JSON.stringify(pagesRibbonSettings);
}
function pagesRibbonCommandShortcut(commandId) {
  const shortcutIds = {
    'page-break': 'insert-page-break',
    'find-replace': 'find',
    'insert-date': null,
    'insert-table': null,
    'insert-horizontal-rule': null,
    'table-of-contents': null,
    'read-aloud': null,
    'stop-read-aloud': null,
    'export-pdf': null,
    'dark-mode': null,
    'font-family': null,
    'font-size': null,
    'text-colour': null,
    'highlight': null,
    'heading-1': null,
    'heading-2': null,
    'align-left': null,
    'align-centre': null,
    'align-right': null,
    'justify': null,
    'increase-indent': null,
    'decrease-indent': null,
    'bullets': null,
    'numbering': null,
    'quote': null
  };
  const shortcutId = Object.prototype.hasOwnProperty.call(shortcutIds, commandId) ? shortcutIds[commandId] : commandId;
  const values = shortcutId ? pagesShortcutSettings.assignments[shortcutId] || [] : [];
  return values.map(value => pagesKeyboardShortcuts.formatShortcut(value, pagesShortcutPlatform)).join(' · ');
}
function renderPagesRibbonPreview() {
  const preview = $('pages-ribbon-preview');
  preview.replaceChildren();
  const visible = pagesRibbonCustomisation.getVisibleTabs(pagesRibbonPendingSettings);
  for (const tabId of visible) {
    const tab = pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, tabId);
    const chip = document.createElement('span');
    chip.className = 'pages-ribbon-preview-tab' + (tabId === pagesRibbonSelectedTabId ? ' is-current' : '');
    chip.textContent = tab.builtIn ? t('ribbon.' + tabId) : tab.label;
    preview.append(chip);
  }
}
function renderPagesRibbonCommandCatalogue() {
  const select = $('pages-ribbon-command-catalogue');
  const query = String($('pages-ribbon-command-search').value || '').trim().toLocaleLowerCase();
  const commands = PAGES_LOCAL_COMMANDS.filter(command => {
    const text = (command.label + ' ' + command.searchText + ' ' + command.tab).toLocaleLowerCase();
    return !query || text.includes(query);
  });
  if (!commands.some(command => command.id === pagesRibbonSelectedCommandId)) {
    pagesRibbonSelectedCommandId = commands[0]?.id || '';
  }
  select.replaceChildren();
  for (const command of commands) {
    const option = document.createElement('option');
    option.value = command.id;
    option.textContent = command.label + ' · ' + command.tab;
    select.append(option);
  }
  select.value = pagesRibbonSelectedCommandId;
  renderPagesRibbonCommandDetails();
}
function renderPagesRibbonCommandDetails() {
  const command = PAGES_LOCAL_COMMANDS.find(item => item.id === pagesRibbonSelectedCommandId);
  const description = $('pages-ribbon-command-description');
  if (!command) {
    description.textContent = 'No matching commands. Clear the search or choose another term.';
    $('pages-ribbon-add-command').disabled = true;
    return;
  }
  const shortcut = pagesRibbonCommandShortcut(command.id);
  description.textContent = command.searchText + (shortcut ? ' · Shortcut: ' + shortcut : '');
  const tab = pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId);
  const group = tab && !tab.builtIn ? tab.groups.find(item => item.id === pagesRibbonSelectedGroupId) : null;
  $('pages-ribbon-add-command').disabled = !group || group.commands.includes(command.id);
}
function renderPagesRibbonTree() {
  const tree = $('pages-ribbon-tree');
  tree.replaceChildren();
  for (const tab of pagesRibbonPendingSettings.tabs) {
    const item = document.createElement('li');
    item.className = 'pages-ribbon-tree-tab' + (tab.id === pagesRibbonSelectedTabId ? ' is-selected' : '');
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'pages-ribbon-tree-select';
    select.textContent = tab.label + (tab.visible ? '' : ' · Hidden');
    select.setAttribute('aria-current', String(tab.id === pagesRibbonSelectedTabId));
    select.addEventListener('click', () => {
      pagesRibbonSelectedTabId = tab.id;
      pagesRibbonSelectedGroupId = null;
      renderPagesRibbonEditor();
    });
    item.append(select);
    const groups = pagesRibbonCustomisation.getGroupsForTab(pagesRibbonPendingSettings, tab.id);
    if (groups.length) {
      const groupList = document.createElement('ul');
      groupList.className = 'pages-ribbon-tree-groups';
      for (const group of groups) {
        const groupItem = document.createElement('li');
        const groupButton = document.createElement('button');
        groupButton.type = 'button';
        groupButton.className = 'pages-ribbon-tree-group';
        groupButton.textContent = group.label + (group.commands?.length ? ' · ' + group.commands.length : '');
        groupButton.setAttribute('aria-current', String(tab.id === pagesRibbonSelectedTabId && group.id === pagesRibbonSelectedGroupId));
        groupButton.addEventListener('click', () => {
          pagesRibbonSelectedTabId = tab.id;
          pagesRibbonSelectedGroupId = group.id;
          renderPagesRibbonEditor();
        });
        groupItem.append(groupButton);
        groupList.append(groupItem);
      }
      item.append(groupList);
    }
    tree.append(item);
  }
}
function renderPagesRibbonGroupCommands() {
  const list = $('pages-ribbon-group-commands');
  list.replaceChildren();
  const tab = pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId);
  const group = tab && !tab.builtIn ? tab.groups.find(item => item.id === pagesRibbonSelectedGroupId) : null;
  if (!group) {
    const empty = document.createElement('li');
    empty.className = 'pages-ribbon-empty';
    empty.textContent = 'Built-in groups are managed by Pages. Create a custom tab to add your own groups.';
    list.append(empty);
    return;
  }
  if (!group.commands.length) {
    const empty = document.createElement('li');
    empty.className = 'pages-ribbon-empty';
    empty.textContent = 'No commands in this group yet. Choose a command on the left and add it.';
    list.append(empty);
    return;
  }
  group.commands.forEach((commandId, index) => {
    const command = PAGES_LOCAL_COMMANDS.find(item => item.id === commandId);
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = command?.label || commandId;
    const actions = document.createElement('div');
    actions.className = 'pages-ribbon-command-actions';
    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'secondary';
    up.textContent = 'Up';
    up.setAttribute('aria-label', 'Move ' + (command?.label || commandId) + ' up');
    up.disabled = index === 0;
    up.addEventListener('click', () => {
      pagesRibbonPendingSettings = pagesRibbonCustomisation.moveCommandInGroup(pagesRibbonPendingSettings, tab.id, group.id, commandId, -1);
      renderPagesRibbonEditor();
    });
    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'secondary';
    down.textContent = 'Down';
    down.setAttribute('aria-label', 'Move ' + (command?.label || commandId) + ' down');
    down.disabled = index === group.commands.length - 1;
    down.addEventListener('click', () => {
      pagesRibbonPendingSettings = pagesRibbonCustomisation.moveCommandInGroup(pagesRibbonPendingSettings, tab.id, group.id, commandId, 1);
      renderPagesRibbonEditor();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + (command?.label || commandId));
    remove.addEventListener('click', () => {
      const result = pagesRibbonCustomisation.removeCommandFromGroup(pagesRibbonPendingSettings, tab.id, group.id, commandId);
      if (result.ok) pagesRibbonPendingSettings = result.settings;
      renderPagesRibbonEditor();
    });
    actions.append(up, down, remove);
    item.append(name, actions);
    list.append(item);
  });
}
function renderPagesRibbonEditor() {
  if (!pagesRibbonPendingSettings) pagesRibbonPendingSettings = clonePagesRibbonSettings(pagesRibbonSettings);
  if (!pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId)) pagesRibbonSelectedTabId = 'home';
  const tab = pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId);
  const tabSelect = $('pages-ribbon-tab-select');
  tabSelect.replaceChildren();
  for (const item of pagesRibbonPendingSettings.tabs) {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.label + (item.visible ? '' : ' · Hidden');
    tabSelect.append(option);
  }
  tabSelect.value = tab.id;
  $('pages-ribbon-tab-name').value = tab.label;
  $('pages-ribbon-tab-name').disabled = tab.builtIn;
  $('pages-ribbon-tab-visible').checked = tab.visible;
  $('pages-ribbon-tab-visible').disabled = tab.id === 'home';
  $('pages-ribbon-rename-tab').disabled = tab.builtIn;
  $('pages-ribbon-remove-tab').disabled = tab.builtIn;
  const tabIndex = pagesRibbonPendingSettings.tabs.findIndex(item => item.id === tab.id);
  $('pages-ribbon-tab-up').disabled = tabIndex <= 0;
  $('pages-ribbon-tab-down').disabled = tabIndex >= pagesRibbonPendingSettings.tabs.length - 1;
  const groups = pagesRibbonCustomisation.getGroupsForTab(pagesRibbonPendingSettings, tab.id);
  if (!groups.some(group => group.id === pagesRibbonSelectedGroupId)) pagesRibbonSelectedGroupId = groups[0]?.id || null;
  const groupSelect = $('pages-ribbon-group-select');
  groupSelect.replaceChildren();
  for (const group of groups) {
    const option = document.createElement('option');
    option.value = group.id;
    option.textContent = group.label + (group.builtIn ? ' · Built-in' : '');
    groupSelect.append(option);
  }
  groupSelect.value = pagesRibbonSelectedGroupId || '';
  const selectedGroup = groups.find(group => group.id === pagesRibbonSelectedGroupId) || null;
  const isCustomGroup = Boolean(selectedGroup && !selectedGroup.builtIn && !tab.builtIn);
  $('pages-ribbon-group-name').value = selectedGroup?.label || '';
  $('pages-ribbon-group-name').disabled = tab.builtIn || !selectedGroup;
  $('pages-ribbon-create-group').disabled = tab.builtIn || groups.length >= pagesRibbonCustomisation.MAX_GROUPS_PER_TAB;
  $('pages-ribbon-rename-group').disabled = !isCustomGroup;
  $('pages-ribbon-remove-group').disabled = !isCustomGroup;
  const groupIndex = selectedGroup ? groups.findIndex(group => group.id === selectedGroup.id) : -1;
  $('pages-ribbon-group-up').disabled = !isCustomGroup || groupIndex <= 0;
  $('pages-ribbon-group-down').disabled = !isCustomGroup || groupIndex >= groups.length - 1;
  $('pages-ribbon-add-command').disabled = !isCustomGroup || !pagesRibbonSelectedCommandId
    || selectedGroup.commands.includes(pagesRibbonSelectedCommandId);
  renderPagesRibbonTree();
  renderPagesRibbonGroupCommands();
  renderPagesRibbonCommandCatalogue();
  renderPagesRibbonPreview();
  const dirty = pagesRibbonDraftIsDirty();
  $('pages-ribbon-apply').disabled = !dirty;
  $('pages-ribbon-cancel').disabled = !dirty;
  setPagesRibbonStatus(dirty ? 'You have unapplied ribbon changes. Apply or cancel them before leaving.' : 'Changes are previewed here and are applied only when you choose Apply changes.');
}
function showPagesOptionsView(view) {
  pagesOptionsView = view === 'ribbon' ? 'ribbon' : 'keyboard';
  const isRibbon = pagesOptionsView === 'ribbon';
  $('pages-shortcut-options-view').hidden = isRibbon;
  $('pages-ribbon-options-view').hidden = !isRibbon;
  $('pages-options-keyboard-tab').setAttribute('aria-selected', String(!isRibbon));
  $('pages-options-keyboard-tab').tabIndex = isRibbon ? -1 : 0;
  $('pages-options-keyboard-tab').classList.toggle('active', !isRibbon);
  $('pages-options-ribbon-tab').setAttribute('aria-selected', String(isRibbon));
  $('pages-options-ribbon-tab').tabIndex = isRibbon ? 0 : -1;
  $('pages-options-ribbon-tab').classList.toggle('active', isRibbon);
  if (isRibbon) {
    if (!pagesRibbonPendingSettings) beginPagesRibbonEditing();
    renderPagesRibbonEditor();
    $('pages-ribbon-command-search').focus();
  } else {
    renderPagesShortcutSettings();
    $('pages-shortcut-search').focus();
  }
}
function exportPagesRibbonSettings() {
  const settings = pagesRibbonPendingSettings || pagesRibbonSettings;
  const blob = new Blob([JSON.stringify(settings, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Brightdesk-Pages-Ribbon-Settings.json';
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  setPagesRibbonStatus('Ribbon settings exported to a local JSON file.');
}
async function importPagesRibbonSettings(file) {
  if (!file || file.size > 65536) {
    setPagesRibbonStatus('Choose a JSON ribbon settings file smaller than 64 KB.');
    return false;
  }
  let candidate;
  try {
    candidate = JSON.parse(await file.text());
  } catch {
    setPagesRibbonStatus('The selected file is not valid JSON. Your ribbon was not changed.');
    return false;
  }
  const validation = pagesRibbonCustomisation.validateSettings(candidate);
  if (!validation.ok) {
    setPagesRibbonStatus('Ribbon settings were not imported: ' + validation.errors.join(' '));
    return false;
  }
  if (!confirm('Preview the imported ribbon settings? Your current ribbon will not change until you choose Apply changes.')) return false;
  pagesRibbonPendingSettings = validation.settings;
  pagesRibbonSelectedTabId = pagesRibbonCustomisation.getVisibleTabs(pagesRibbonPendingSettings)[0] || 'home';
  pagesRibbonSelectedGroupId = null;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Imported ribbon settings are staged for preview. Choose Apply changes to use them.');
  return true;
}
function openPagesOptionsBackstage(view = 'keyboard') {
  if (state.app !== 'pages') return;
  if (!state.fileBackstageOpen) openPagesBackstage();
  $('pages-file-content').hidden = true;
  $('pages-print-panel').hidden = true;
  $('pages-options-panel').hidden = false;
  document.querySelectorAll('[data-pages-file-action]').forEach(button => {
    if (button.dataset.pagesFileAction === 'options') button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $('pages-file-backstage').hidden = false;
  $('workspace').classList.add('pages-file-open');
  showPagesOptionsView(view);
}
function beginPagesShortcutCapture() {
  pagesShortcutPending = null;
  pagesShortcutCapturing = true;
  const button = $('pages-shortcut-capture');
  button.textContent = 'Press a shortcut now…';
  button.setAttribute('aria-pressed', 'true');
  $('pages-shortcut-capture-status').textContent = 'Press a key combination using Ctrl, Command, Alt or Option. Press Escape to cancel.';
  $('pages-shortcut-assign').disabled = true;
  button.focus();
}
function endPagesShortcutCapture(message) {
  pagesShortcutCapturing = false;
  const button = $('pages-shortcut-capture');
  button.textContent = pagesShortcutPending
    ? pagesKeyboardShortcuts.formatShortcut(pagesShortcutPending, pagesShortcutPlatform)
    : 'Record new shortcut';
  button.setAttribute('aria-pressed', 'false');
  $('pages-shortcut-capture-status').textContent = message || 'Choose Record new shortcut, then press the key combination you want.';
  $('pages-shortcut-assign').disabled = !pagesShortcutPending;
}
function assignPagesShortcut() {
  const command = selectedPagesShortcutCommand();
  if (!pagesShortcutPending) return false;
  let result = pagesKeyboardShortcuts.assignShortcut(pagesShortcutSettings, command.id, pagesShortcutPending, {
    platform: pagesShortcutPlatform
  });
  if (result.reason === 'conflict') {
    const labels = result.conflicts.map(id => pagesKeyboardShortcuts.COMMANDS.find(item => item.id === id)?.label || id);
    const formatted = pagesKeyboardShortcuts.formatShortcut(pagesShortcutPending, pagesShortcutPlatform);
    if (!confirm(formatted + ' is already assigned to ' + labels.join(', ') + '. Replace that assignment?')) {
      setPagesShortcutStatus('The existing shortcut assignment was kept.');
      return false;
    }
    result = pagesKeyboardShortcuts.assignShortcut(pagesShortcutSettings, command.id, pagesShortcutPending, {
      platform: pagesShortcutPlatform, replaceConflict: true
    });
  }
  if (!result.ok) {
    const message = result.reason === 'reserved'
      ? result.message
      : result.reason === 'limit'
        ? 'This command already has the maximum of three shortcuts. Remove one before adding another.'
        : result.reason === 'invalid'
          ? 'That key combination cannot be used as a shortcut. Choose a modifier and a supported key.'
          : 'The shortcut could not be assigned.';
    setPagesShortcutStatus(message);
    return false;
  }
  if (!persistPagesShortcutSettings(result.settings)) return false;
  pagesShortcutPending = null;
  endPagesShortcutCapture('Shortcut assigned to ' + command.label + '.');
  renderPagesShortcutCommandDetails();
  setPagesShortcutStatus('Shortcut assigned to ' + command.label + '.');
  return true;
}
function removePagesShortcut() {
  const command = selectedPagesShortcutCommand();
  const next = pagesKeyboardShortcuts.removeShortcut(pagesShortcutSettings, command.id, null, pagesShortcutPlatform);
  if (!persistPagesShortcutSettings(next)) return false;
  pagesShortcutPending = null;
  renderPagesShortcutCommandDetails();
  setPagesShortcutStatus('Shortcuts removed from ' + command.label + '.');
  return true;
}
function resetPagesShortcutCommand() {
  const command = selectedPagesShortcutCommand();
  const defaults = pagesKeyboardShortcuts.getDefaultSettings(pagesShortcutPlatform).assignments[command.id] || [];
  const conflicts = pagesKeyboardShortcuts.COMMANDS.filter(other => other.id !== command.id
    && (pagesShortcutSettings.assignments[other.id] || []).some(shortcut => defaults.includes(shortcut)));
  if (conflicts.length) {
    const names = conflicts.map(other => other.label).join(', ');
    if (!confirm('Restoring the default shortcut for ' + command.label + ' will remove the overlapping shortcut from ' + names + '. Continue?')) return false;
  }
  let base = pagesShortcutSettings;
  for (const shortcut of defaults) {
    for (const other of conflicts) {
      base = pagesKeyboardShortcuts.removeShortcut(base, other.id, shortcut, pagesShortcutPlatform);
    }
  }
  const next = pagesKeyboardShortcuts.resetCommand(base, command.id, pagesShortcutPlatform);
  if (!persistPagesShortcutSettings(next)) return false;
  pagesShortcutPending = null;
  renderPagesShortcutCommandDetails();
  setPagesShortcutStatus('Default shortcut restored for ' + command.label + '.');
  return true;
}
function resetAllPagesShortcuts() {
  if (!confirm('Reset all keyboard shortcuts to the Brightdesk defaults for this device?')) return false;
  const next = pagesKeyboardShortcuts.resetAll(pagesShortcutSettings, pagesShortcutPlatform);
  if (!persistPagesShortcutSettings(next)) return false;
  pagesShortcutPending = null;
  renderPagesShortcutCommandList();
  endPagesShortcutCapture('All shortcuts reset to Brightdesk defaults.');
  setPagesShortcutStatus('All shortcuts reset to Brightdesk defaults.');
  return true;
}
function exportPagesShortcutSettings() {
  const blob = new Blob([JSON.stringify(pagesShortcutSettings, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Brightdesk-Pages-Keyboard-Shortcuts.json';
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  setPagesShortcutStatus('Shortcut settings exported to a local JSON file.');
}
async function importPagesShortcutSettings(file) {
  if (!file || file.size > 65536) {
    setPagesShortcutStatus('Choose a JSON settings file smaller than 64 KB.');
    return false;
  }
  let candidate;
  try {
    candidate = JSON.parse(await file.text());
  } catch {
    setPagesShortcutStatus('The selected file is not valid JSON. Your current shortcuts were not changed.');
    return false;
  }
  const validation = pagesKeyboardShortcuts.validateSettings(candidate, pagesShortcutPlatform);
  if (!validation.ok) {
    setPagesShortcutStatus('Settings were not imported: ' + validation.errors.join(' '));
    return false;
  }
  const changedCount = pagesKeyboardShortcuts.COMMANDS.filter(command =>
    JSON.stringify(validation.settings.assignments[command.id])
    !== JSON.stringify(pagesShortcutSettings.assignments[command.id])).length;
  if (!confirm('Import shortcut settings for ' + changedCount + ' commands? This replaces the current local shortcut assignments.')) return false;
  if (!persistPagesShortcutSettings(validation.settings)) return false;
  pagesShortcutPending = null;
  renderPagesShortcutCommandList();
  endPagesShortcutCapture('Imported shortcut settings.');
  setPagesShortcutStatus('Shortcut settings imported on this device.');
  return true;
}
function clone(value) { return commonJsonStorage.cloneJsonValue(value); }
function pagesDocxFingerprintInput(doc) {
  return {
    html: String(doc.html || ''),
    customStyles: pagesCustomStyles.normaliseCustomStyles(doc.customStyles),
    customCharacterStyles: pagesCustomCharacterStyles.normaliseCustomCharacterStyles(doc.customCharacterStyles),
    pageSettings: pageLayout.normalizePageLayout(doc.pageSettings || {}),
    styleSet: pagesStyleSets.normalizeStyleSet(doc.styleSet),
    watermark: pagesStyleSets.normalizeWatermark(doc.watermark),
    pageColor: pagesStyleSets.normalizePageColor(doc.pageColor),
    pageBorder: pagesStyleSets.normalizePageBorder(doc.pageBorder)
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
function setStatus(message) { $('save-status').textContent = message; }
function applyPagesTheme() {
  state.theme = pagesTheme.normalizeTheme(state.theme);
  const dark = state.app === 'pages' && state.view === 'workspace' && state.theme === 'dark';
  document.documentElement.classList.toggle('pages-dark-mode', dark);
}
function togglePagesTheme() {
  state.theme = pagesTheme.normalizeTheme(state.theme) === 'dark' ? 'light' : 'dark';
  localStorage.setItem('brightdesk-pages-theme', state.theme);
  applyPagesTheme();
  renderToolbar();
  setStatus(state.theme === 'dark'
    ? 'Dark workspace enabled. Document pages remain light.'
    : 'Light workspace enabled.');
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
    || normalisePagesImportWarnings(doc.importWarnings).length > 0
    || pagesCustomStyles.normaliseCustomStyles(doc.customStyles).length > 0
    || pagesCustomCharacterStyles.normaliseCustomCharacterStyles(doc.customCharacterStyles).length > 0;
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
  $('recovery-summary').textContent = `${recoveryCandidate.title} · ${dateText}. This copy is stored only on this device.`;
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
function renderPagesImportWarning() {
  const panel = $('pages-import-warning');
  const list = $('pages-import-warning-list');
  if (!panel || !list) return;
  const warnings = normalisePagesImportWarnings(state.docs.pages?.importWarnings);
  const visible = state.view === 'workspace' && state.app === 'pages' && warnings.length > 0;
  panel.hidden = !visible;
  list.replaceChildren();
  if (!visible) return;
  for (const warning of warnings) {
    const item = document.createElement('li');
    item.textContent = warning;
    list.append(item);
  }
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
    importWarnings: normalisePagesImportWarnings(doc.importWarnings),
    customStyles: pagesCustomStyles.normaliseCustomStyles(doc.customStyles),
    customCharacterStyles: pagesCustomCharacterStyles.normaliseCustomCharacterStyles(doc.customCharacterStyles),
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
function persist() {
  try {
    commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-docs-v3', state.docs);
    setStatus('Saved on this device');
    markPageRecoveryDirty();
    return true;
  } catch (error) {
    setStatus('Could not save locally');
    console.error(error);
    return false;
  }
}
function loadLocal() {
  try {
    const stored = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-docs-v3', {
      fallbackKeys: ['brightdesk-docs-v2'],
      fallbackValue: null
    });
    if (stored && typeof stored === 'object') state.docs = { ...clone(defaults), ...stored };
    state.docs.pages.customStyles = pagesCustomStyles.normaliseCustomStyles(state.docs.pages.customStyles);
    state.docs.pages.customCharacterStyles = pagesCustomCharacterStyles.normaliseCustomCharacterStyles(state.docs.pages.customCharacterStyles);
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
  Aptos: 'Aptos, Arial, sans-serif',
  Arial: 'Arial, sans-serif',
  Calibri: 'Calibri, Arial, sans-serif',
  'Courier New': '"Courier New", monospace',
  Georgia: 'Georgia, serif',
  'Times New Roman': '"Times New Roman", serif',
  Verdana: 'Verdana, sans-serif'
});
const SAFE_PAGES_FONT_SIZES = new Set(['8pt','9pt','10pt','11pt','12pt','14pt','16pt','18pt','20pt','24pt','28pt','36pt','48pt','72pt']);
const SAFE_PAGES_TEXT_COLORS = /^#[0-9a-f]{6}$/i;
const SAFE_PAGES_BLOCK_ALIGNMENTS = new Set(['left','center','right','justify']);

function isSafePagesInlineStyle(value) {
  if (typeof value !== 'string' || value.length > 512) return false;
  const declarations = value.split(';').map(item => item.trim()).filter(Boolean);
  if (!declarations.length || declarations.length > 8) return false;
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
      return Object.values(SAFE_PAGES_FONT_FAMILIES).some(font => font.replace(/\s+/g, ' ').toLowerCase() === normalValue);
    }
    if (property === 'font-size') return SAFE_PAGES_FONT_SIZES.has(normalValue);
    if (property === 'color' || property === 'background-color') return SAFE_PAGES_TEXT_COLORS.test(normalValue);
    if (property === 'font-weight') return normalValue === 'bold' || normalValue === 'normal';
    if (property === 'font-style') return normalValue === 'italic' || normalValue === 'normal';
    if (property === 'text-decoration') return normalValue === 'underline' || normalValue === 'none';
    return false;
  });
}
function isSafePagesBlockStyle(value) {
  if (typeof value !== 'string' || value.length > 512) return false;
  const declarations = value.split(';').map(item => item.trim()).filter(Boolean);
  if (!declarations.length || declarations.length > 10) return false;
  const seen = new Set();
  return declarations.every(declaration => {
    const separator = declaration.indexOf(':');
    if (separator < 1) return false;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const rawValue = declaration.slice(separator + 1).trim().toLowerCase();
    const exactValue = declaration.slice(separator + 1).trim();
    const lower = rawValue;
    if (seen.has(property)) return false;
    seen.add(property);
    if (property === 'text-align') return SAFE_PAGES_BLOCK_ALIGNMENTS.has(rawValue);
    if (property === 'font-family') return Object.hasOwn(SAFE_PAGES_FONT_FAMILIES, exactValue);
    if (property === 'font-size') {
      const size = lower.endsWith('pt') ? Number(lower.slice(0, -2)) : NaN;
      return SAFE_PAGES_FONT_SIZES.has(lower) && Number.isInteger(size) && size >= 8 && size <= 72;
    }
    if (property === 'color' || property === 'background-color') return SAFE_PAGES_TEXT_COLORS.test(lower);
    if (property === 'margin-top' || property === 'margin-bottom') return /^(0|[1-9]\d?)pt$/.test(lower) && Number.parseInt(lower, 10) <= 96;
    if (property === 'line-height') return /^(1(\.\d+)?|2(\.\d+)?|3)$/.test(lower) && Number(lower) >= 1 && Number(lower) <= 3;
    if (property === 'margin-left' || property === 'margin-right') {
      const match = lower.match(/^(\d{1,3})px$/);
      return Boolean(match && Number(match[1]) <= 240);
    }
    return false;
  });
}

function safeHtml(html) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const allowed = new Set(['P','DIV','H1','H2','H3','STRONG','B','EM','I','U','UL','OL','LI','BLOCKQUOTE','BR','SPAN','A','IMG','TABLE','THEAD','TBODY','TFOOT','TR','TD','TH','HR']);
  const walk = (node) => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!allowed.has(child.tagName)) { child.replaceWith(document.createTextNode(child.textContent || '')); return; }
        [...child.attributes].forEach(attr => {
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
          const isReusableSafeLink = child.tagName === 'A' && attr.name === 'href' && isSafePagesReusableLink(attr.value);
          const isReusableImageSource = child.tagName === 'IMG' && attr.name === 'src' && isSafePagesReusableImageSource(attr.value);
          const isReusableImageAlt = child.tagName === 'IMG' && attr.name === 'alt' && attr.value.trim().length > 0 && attr.value.length <= 200;
          const isInlineFormatStyle = child.tagName === 'SPAN' && attr.name === 'style' && isSafePagesInlineStyle(attr.value);
          const isBlockFormatStyle = ['P','H1','H2','H3','DIV','BLOCKQUOTE'].includes(child.tagName) && attr.name === 'style' && isSafePagesBlockStyle(attr.value);
          const isCustomParagraphStyle = ['P','H1','H2','H3','DIV','BLOCKQUOTE'].includes(child.tagName) && attr.name === 'data-pages-custom-style' && /^custom-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(attr.value);
          const isCustomCharacterStyle = child.tagName === 'SPAN' && attr.name === 'data-pages-custom-character-style' && /^char-custom-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(attr.value);
          if (!isSpan && !isPageBreak && !isDocxSourceParagraph && !isTitleStyle && !isNoSpacingStyle && !isSubtitleStyle && !isHeadingId && !isTocClass && !isTocTitle && !isTocLevel && !isInternalTocLink && !isReusableSafeLink && !isReusableImageSource && !isReusableImageAlt && !isInlineFormatStyle && !isBlockFormatStyle && !isCustomParagraphStyle && !isCustomCharacterStyle) child.removeAttribute(attr.name);
        });
        if (child.tagName === 'IMG' && (!isSafePagesReusableImageSource(child.getAttribute('src')) || !child.getAttribute('alt')?.trim() || child.getAttribute('alt').length > 200)) {
          child.replaceWith(document.createTextNode(child.getAttribute('alt') || '[Image omitted]'));
          return;
        }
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
function ribbonGroup(toolbar, label) {
  const group = document.createElement('div'); group.className = 'ribbon-group';
  const commands = document.createElement('div'); commands.className = 'ribbon-command-row';
  const caption = document.createElement('span'); caption.className = 'ribbon-group-label'; caption.textContent = label;
  group.append(commands, caption); toolbar.append(group); return commands;
}
function getAvailablePagesRibbonTabs() {
  return state.app === 'pages'
    ? pagesRibbonCustomisation.getVisibleTabs(pagesRibbonSettings)
    : (ribbonTabs[state.app] || ['home']);
}
function selectPagesRibbonTab(tabKey, focus = false) {
  const availableTabs = getAvailablePagesRibbonTabs();
  if (!availableTabs.includes(tabKey)) return;
  state.ribbonTab = tabKey;
  renderToolbar();
  if (focus) document.querySelector(`#ribbon-tabs [data-ribbon-tab="${tabKey}"]`)?.focus();
}
function applyPagesRibbonCollapsed() {
  const workspace = $('workspace');
  const toolbar = $('toolbar');
  const toggle = $('pages-ribbon-toggle');
  if (!workspace || !toolbar || !toggle) return;
  const presentation = pagesRibbonControls.getPresentationState(state.app, state.ribbonCollapsed);
  workspace.classList.toggle('pages-ribbon-collapsed', presentation.collapsed);
  if (state.app === 'pages') toolbar.hidden = presentation.toolbarHidden;
  toggle.setAttribute('aria-expanded', String(presentation.expanded));
  toggle.textContent = presentation.expanded ? 'Collapse ribbon' : 'Expand ribbon';
  toggle.title = toggle.textContent;
}
function togglePagesRibbon() {
  state.ribbonCollapsed = !state.ribbonCollapsed;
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
  const availableTabs = getAvailablePagesRibbonTabs();
  if (!availableTabs.includes(state.ribbonTab)) state.ribbonTab = availableTabs[0] || 'home';
  availableTabs.forEach(tabKey => {
    const ribbonTab = state.app === 'pages' ? pagesRibbonCustomisation.getTab(pagesRibbonSettings, tabKey) : null;
    const tab = ribbonTab && !ribbonTab.builtIn ? ribbonTab.label : t(`ribbon.${tabKey}`);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ribbon-tab';
    button.id = `ribbon-tab-${state.app}-${tabKey}`;
    button.textContent = tab;
    button.dataset.ribbonTab = tabKey;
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
  return pagesRibbonControls.executeQuickCommand(command, {
    appId: state.app,
    getDocument: activeDoc,
    title: $('doc-title').value,
    serializeDocument: serializePagesDocument,
    persist,
    focusEditor: () => editor.focus(),
    execCommand: name => document.execCommand(name),
    refreshOutline: refreshPagesOutline,
    schedulePagination: schedulePagesPagination
  });
}

const PAGES_LOCAL_COMMANDS = Object.freeze([
  { id: 'save', label: 'Save', searchText: 'save document local quick access', tab: 'home' },
  { id: 'undo', label: 'Undo', searchText: 'undo reverse last edit', tab: 'home' },
  { id: 'redo', label: 'Redo', searchText: 'redo repeat restored edit', tab: 'home' },
  { id: 'bold', label: 'Bold', searchText: 'bold strong font emphasis', tab: 'home' },
  { id: 'italic', label: 'Italic', searchText: 'italic slanted font emphasis', tab: 'home' },
  { id: 'underline', label: 'Underline', searchText: 'underline text decoration', tab: 'home' },
  { id: 'font-family', label: 'Font family', searchText: 'font family typeface aptos arial calibri georgia', tab: 'home', targetId: 'pages-font-family' },
  { id: 'font-size', label: 'Font size', searchText: 'font size point text sizing', tab: 'home', targetId: 'pages-font-size' },
  { id: 'text-colour', label: 'Text colour', searchText: 'font colour text color type colour', tab: 'home', targetId: 'pages-font-color' },
  { id: 'highlight', label: 'Text highlight', searchText: 'highlight marker background colour color', tab: 'home', targetId: 'pages-font-highlight' },
  { id: 'heading-1', label: 'Heading 1', searchText: 'heading one title heading style', tab: 'home' },
  { id: 'heading-2', label: 'Heading 2', searchText: 'heading two subheading style', tab: 'home' },
  { id: 'align-left', label: 'Align left', searchText: 'paragraph align left alignment', tab: 'home' },
  { id: 'align-centre', label: 'Centre paragraph', searchText: 'centre center paragraph alignment', tab: 'home' },
  { id: 'align-right', label: 'Align right', searchText: 'paragraph align right alignment', tab: 'home' },
  { id: 'justify', label: 'Justify paragraph', searchText: 'justify paragraph alignment both margins', tab: 'home' },
  { id: 'increase-indent', label: 'Increase indent', searchText: 'increase indent paragraph move right', tab: 'home' },
  { id: 'decrease-indent', label: 'Decrease indent', searchText: 'decrease indent outdent paragraph move left', tab: 'home' },
  { id: 'bullets', label: 'Bulleted list', searchText: 'bullets bullet list unordered', tab: 'home' },
  { id: 'numbering', label: 'Numbered list', searchText: 'numbering numbered ordered list', tab: 'home' },
  { id: 'quote', label: 'Quote paragraph', searchText: 'quote quotation blockquote paragraph', tab: 'home' },
  { id: 'find-replace', label: 'Find and Replace', searchText: 'find replace search text edit', tab: 'home' },
  { id: 'insert-table', label: 'Insert table', searchText: 'insert table grid rows columns', tab: 'insert' },
  { id: 'insert-horizontal-rule', label: 'Insert horizontal line', searchText: 'insert horizontal line rule divider', tab: 'insert' },
  { id: 'insert-date', label: 'Insert date', searchText: 'insert current date', tab: 'insert' },
  { id: 'page-break', label: 'Insert page break', searchText: 'insert page break new page', tab: 'insert' },
  { id: 'reusable-content', label: 'Reusable Content', searchText: 'quick parts autotext saved reusable text content snippets', tab: 'insert' },
  { id: 'table-of-contents', label: 'Table of contents', searchText: 'references table contents headings toc', tab: 'references' },
  { id: 'read-aloud', label: 'Read Aloud', searchText: 'read aloud speak reading voice', tab: 'review' },
  { id: 'stop-read-aloud', label: 'Stop Read Aloud', searchText: 'stop speech reading aloud voice', tab: 'review' },
  { id: 'export-pdf', label: 'Export PDF', searchText: 'export save pdf document', tab: 'home' },
  { id: 'dark-mode', label: 'Switch workspace theme', searchText: 'dark light mode theme appearance', tab: 'view' }
]);
let pagesCommandMatches = [];
let pagesCommandActiveIndex = -1;

function normalisePagesCommandSearch(value) {
  return String(value || '').normalize('NFKD').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function filterPagesCommands(query) {
  const normalised = normalisePagesCommandSearch(query);
  if (!normalised) return [];
  const terms = normalised.split(/\s+/).filter(Boolean);
  return PAGES_LOCAL_COMMANDS.filter(command => {
    const searchText = normalisePagesCommandSearch(command.searchText + ' ' + command.label);
    return terms.every(term => searchText.includes(term));
  }).slice(0, 8);
}
function renderPagesCommandResults(query) {
  const search = $('pages-command-search');
  const results = $('pages-command-results');
  pagesCommandMatches = filterPagesCommands(query);
  pagesCommandActiveIndex = pagesCommandMatches.length ? 0 : -1;
  results.replaceChildren();
  pagesCommandMatches.forEach((command, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = `pages-command-result-${command.id}`;
    button.className = 'pages-command-result';
    button.dataset.pagesCommandResult = command.id;
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', String(index === pagesCommandActiveIndex));
    button.textContent = command.label;
    button.title = command.searchText;
    button.addEventListener('pointerdown', rememberPagesEditorSelection);
    button.addEventListener('click', () => executePagesCommand(command.id));
    results.append(button);
  });
  results.hidden = pagesCommandMatches.length === 0;
  search.setAttribute('aria-expanded', String(pagesCommandMatches.length > 0));
  if (pagesCommandActiveIndex >= 0) search.setAttribute('aria-activedescendant', `pages-command-result-${pagesCommandMatches[0].id}`);
  else search.removeAttribute('aria-activedescendant');
}
function closePagesCommandSearch(restoreFocus = false) {
  const search = $('pages-command-search');
  const results = $('pages-command-results');
  search.value = '';
  search.setAttribute('aria-expanded', 'false');
  search.removeAttribute('aria-activedescendant');
  results.hidden = true;
  results.replaceChildren();
  pagesCommandMatches = [];
  pagesCommandActiveIndex = -1;
  if (restoreFocus) search.focus();
}
function executePagesCommand(commandId, options = {}) {
  const definition = PAGES_LOCAL_COMMANDS.find(command => command.id === commandId);
  if (!definition || state.app !== 'pages') return false;
  closePagesCommandSearch(false);
  if (options.preserveRibbonTab !== true || definition.targetId) state.ribbonTab = definition.tab;
  renderToolbar();
  if (definition.targetId) {
    $(definition.targetId)?.focus();
    return true;
  }
  switch (commandId) {
    case 'save': return executePagesQuickCommand('save');
    case 'undo': return executePagesQuickCommand('undo');
    case 'redo': return executePagesQuickCommand('redo');
    case 'bold':
    case 'italic':
    case 'underline':
      editor.focus();
      if (!restorePagesEditorSelection()) { setStatus('Select text first.'); return false; }
      document.execCommand(commandId);
      finishPagesFormattingChange();
      return true;
    case 'heading-1':
      editor.focus();
      restorePagesEditorSelection();
      applyPagesParagraphStyle('heading1');
      return true;
    case 'heading-2':
      editor.focus();
      restorePagesEditorSelection();
      applyPagesParagraphStyle('heading2');
      return true;
    case 'align-left': return applyPagesParagraphCommand('justifyLeft');
    case 'align-centre': return applyPagesParagraphCommand('justifyCenter');
    case 'align-right': return applyPagesParagraphCommand('justifyRight');
    case 'justify': return applyPagesParagraphCommand('justifyFull');
    case 'increase-indent': return applyPagesParagraphCommand('indent');
    case 'decrease-indent': return applyPagesParagraphCommand('outdent');
    case 'bullets':
    case 'numbering':
      editor.focus();
      if (!restorePagesEditorSelection()) { setStatus('Place the cursor in a paragraph first.'); return false; }
      document.execCommand(commandId === 'bullets' ? 'insertUnorderedList' : 'insertOrderedList');
      finishPagesFormattingChange();
      return true;
    case 'quote':
      editor.focus();
      if (!restorePagesEditorSelection()) { setStatus('Place the cursor in a paragraph first.'); return false; }
      document.execCommand('formatBlock', false, 'BLOCKQUOTE');
      finishPagesFormattingChange();
      return true;
    case 'find-replace':
      openPagesFindPanel(false);
      return true;
    case 'insert-table':
      editor.focus();
      restorePagesEditorSelection();
      document.execCommand('insertHTML', false, '<table><tbody><tr><td> </td><td> </td></tr><tr><td> </td><td> </td></tr></tbody></table><p></p>');
      finishPagesFormattingChange();
      return true;
    case 'insert-horizontal-rule':
      editor.focus();
      restorePagesEditorSelection();
      document.execCommand('insertHorizontalRule');
      finishPagesFormattingChange();
      return true;
    case 'insert-date':
      editor.focus();
      restorePagesEditorSelection();
      document.execCommand('insertText', false, new Date().toLocaleDateString());
      finishPagesFormattingChange();
      return true;
    case 'page-break':
      editor.focus();
      restorePagesEditorSelection();
      insertPagesPageBreak();
      return true;
    case 'reusable-content':
      openPagesReusableContentPanel();
      return true;
    case 'table-of-contents':
      insertOrUpdatePagesTableOfContents();
      return true;
    case 'read-aloud':
      togglePagesReadAloud();
      return true;
    case 'stop-read-aloud':
      stopPagesReadAloud();
      return true;
    case 'export-pdf':
      void exportPdf();
      return true;
    case 'dark-mode':
      togglePagesTheme();
      return true;
    default:
      return false;
  }
}
function setPagesCommandActiveIndex(index) {
  if (!pagesCommandMatches.length) return;
  pagesCommandActiveIndex = (index + pagesCommandMatches.length) % pagesCommandMatches.length;
  const search = $('pages-command-search');
  const active = pagesCommandMatches[pagesCommandActiveIndex];
  search.setAttribute('aria-activedescendant', `pages-command-result-${active.id}`);
  $('pages-command-results').querySelectorAll('[data-pages-command-result]').forEach(button => {
    button.setAttribute('aria-selected', String(button.dataset.pagesCommandResult === active.id));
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
  });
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
  panel.hidden = false;
  $('pages-find-toggle').setAttribute('aria-expanded', 'true');
  (focusReplace ? $('pages-replace-query') : $('pages-find-query')).focus();
}

const PAGES_BUILT_IN_STYLES = Object.freeze([
  { label: 'Normal', styleKey: 'normal', tag: 'P', description: 'Standard body text.' },
  { label: 'No Spacing', styleKey: 'noSpacing', tag: 'P', className: 'pages-doc-no-spacing', description: 'Compact paragraphs without extra spacing.' },
  { label: 'Title', styleKey: 'title', tag: 'P', className: 'pages-doc-title', description: 'A prominent document title.' },
  { label: 'Subtitle', styleKey: 'subtitle', tag: 'P', className: 'pages-doc-subtitle', description: 'A supporting line beneath a title.' },
  { label: 'Heading 1', styleKey: 'heading1', tag: 'H1', description: 'A top-level document heading.' },
  { label: 'Heading 2', styleKey: 'heading2', tag: 'H2', description: 'A second-level document heading.' },
  { label: 'Heading 3', styleKey: 'heading3', tag: 'H3', description: 'A third-level document heading.' }
]);

function getPagesActiveParagraphBlock() {
  const selection = window.getSelection();
  const liveRange = selection?.rangeCount && editor.contains(selection.anchorNode)
    ? selection.getRangeAt(0)
    : null;
  const savedRange = pagesSavedEditorRange?.startContainer?.isConnected
    && editor.contains(pagesSavedEditorRange.startContainer)
    ? pagesSavedEditorRange
    : null;
  const range = liveRange || savedRange;
  let node = range?.startContainer || null;
  if (node?.nodeType === Node.TEXT_NODE) node = node.parentElement;
  while (node && node !== editor && !['P','H1','H2','H3','DIV','BLOCKQUOTE'].includes(node.tagName)) node = node.parentElement;
  return node && node !== editor ? node : null;
}
function getPagesParagraphStyleKey(block) {
  if (!block) return '';
  if (block.dataset.pagesCustomStyle) return `custom:${block.dataset.pagesCustomStyle}`;
  if (block.classList.contains('pages-doc-title')) return 'title';
  if (block.classList.contains('pages-doc-subtitle')) return 'subtitle';
  if (block.classList.contains('pages-doc-no-spacing')) return 'noSpacing';
  if (block.tagName === 'H1') return 'heading1';
  if (block.tagName === 'H2') return 'heading2';
  if (block.tagName === 'H3') return 'heading3';
  if (block.tagName === 'P') return 'normal';
  return '';
}
function renderPagesStylesManager() {
  const list = $('pages-styles-manager-list');
  if (!list) return;
  const query = normalisePagesCommandSearch($('pages-styles-search')?.value || '');
  const terms = query.split(/\s+/).filter(Boolean);
  const activeStyle = getPagesParagraphStyleKey(getPagesActiveParagraphBlock());
  const activeDefinition = PAGES_BUILT_IN_STYLES.find(style => style.styleKey === activeStyle);
  const activeCustom = activeStyle.startsWith('custom:')
    ? pagesCustomStyles.normaliseCustomStyles(activeDoc().customStyles).find(style => style.id === activeStyle.slice(7))
    : null;
  $('pages-styles-current').textContent = activeDefinition
    ? `Current style: ${activeDefinition.label}`
    : activeCustom ? `Current style: ${activeCustom.name}` : 'Place the cursor in a paragraph to identify its style.';
  const choices = PAGES_BUILT_IN_STYLES.filter(style => {
    const searchable = normalisePagesCommandSearch(style.label + ' ' + style.description);
    return terms.every(term => searchable.includes(term));
  });
  list.replaceChildren();
  if (!choices.length) {
    const empty = document.createElement('p');
    empty.className = 'pages-styles-manager-empty';
    empty.textContent = 'No matching built-in styles.';
    list.append(empty);
    renderPagesCustomStylesManager();
    return;
  }
  choices.forEach(style => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pages-style-manager-item';
    button.dataset.pagesStyleKey = style.styleKey;
    button.setAttribute('aria-pressed', String(activeStyle === style.styleKey));
    button.setAttribute('aria-label', `Apply ${style.label} paragraph style`);
    const sample = document.createElement('span');
    sample.className = `pages-style-manager-sample pages-style-manager-sample-${style.styleKey.toLowerCase()}`;
    sample.textContent = style.label === 'Normal' || style.label === 'No Spacing' ? 'AaBbCc' : style.label;
    const details = document.createElement('span');
    details.className = 'pages-style-manager-copy';
    const name = document.createElement('strong');
    name.textContent = style.label;
    const description = document.createElement('small');
    description.textContent = style.description;
    details.append(name, description);
    button.append(sample, details);
    button.addEventListener('pointerdown', rememberPagesEditorSelection);
    button.addEventListener('click', () => applyPagesParagraphStyle(style.styleKey));
    list.append(button);
  });
  renderPagesCustomStylesManager();
}

function renderPagesCustomStylesManager() {
  const list = $('pages-custom-styles-list');
  if (!list) return;
  const definitions = pagesCustomStyles.normaliseCustomStyles(activeDoc().customStyles);
  const baseSelect = $('pages-custom-style-base');
  if (baseSelect) {
    const selectedBase = baseSelect.value;
    [...baseSelect.options].filter(option => option.dataset.customBase === 'true').forEach(option => option.remove());
    definitions.forEach(style => {
      const option = document.createElement('option'); option.value = style.id; option.textContent = style.name; option.dataset.customBase = 'true'; baseSelect.append(option);
    });
    if ([...baseSelect.options].some(option => option.value === selectedBase)) baseSelect.value = selectedBase;
  }
  list.replaceChildren();
  if (!definitions.length) {
    const empty = document.createElement('p');
    empty.className = 'pages-styles-manager-empty';
    empty.textContent = 'No custom styles yet.';
    list.append(empty);
  }
  for (const style of definitions) {
    const row = document.createElement('div');
    row.className = 'pages-custom-style-row';
    const apply = document.createElement('button');
    apply.type = 'button';
    apply.className = 'pages-style-manager-item';
    apply.textContent = style.name;
    apply.setAttribute('aria-label', `Apply ${style.name} paragraph style`);
    apply.addEventListener('pointerdown', rememberPagesEditorSelection);
    apply.addEventListener('click', () => applyPagesCustomParagraphStyle(style.id));
    const edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'secondary'; edit.textContent = 'Edit';
    edit.addEventListener('click', () => editPagesCustomStyle(style.id));
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'secondary'; remove.textContent = 'Delete';
    remove.addEventListener('click', () => deletePagesCustomStyle(style.id));
    row.append(apply, edit, remove);
    list.append(row);
  }
  $('pages-custom-style-save').textContent = pagesEditingCustomStyleId ? 'Save changes' : 'Create style';
  $('pages-custom-style-cancel').hidden = !pagesEditingCustomStyleId;
}
function readPagesCustomStyleForm() {
  const properties = {};
  const fontFamily = $('pages-custom-style-font').value;
  const fontSize = $('pages-custom-style-size').value;
  const color = $('pages-custom-style-color').value;
  const backgroundEnabled = $('pages-custom-style-background-enabled').checked;
  const backgroundColor = $('pages-custom-style-background').value;
  const textAlign = $('pages-custom-style-align').value;
  const marginTop = $('pages-custom-style-margin-top').value;
  const marginBottom = $('pages-custom-style-margin-bottom').value;
  const lineSpacing = $('pages-custom-style-line-spacing').value;
  if (fontFamily) properties.fontFamily = fontFamily;
  if (fontSize) properties.fontSize = Number(fontSize);
  if (color) properties.color = color;
  if (backgroundEnabled) properties.backgroundColor = backgroundColor;
  if (textAlign) properties.textAlign = textAlign;
  if (marginTop !== '') properties.marginTop = Number(marginTop);
  if (marginBottom !== '') properties.marginBottom = Number(marginBottom);
  if (lineSpacing) properties.lineSpacing = Number(lineSpacing);
  return { name: $('pages-custom-style-name').value, basedOn: $('pages-custom-style-base').value, properties };
}
function setPagesCustomStyleStatus(message) {
  const status = $('pages-custom-style-status');
  if (status) status.textContent = String(message || '');
}

function capturePagesCustomStyleProperties(block) {
  if (!block || !editor.contains(block)) return {};
  const computed = getComputedStyle(block);
  const fontFamily = Object.entries(SAFE_PAGES_FONT_FAMILIES)
    .find(([, cssFamily]) => computed.fontFamily.toLowerCase().includes(cssFamily.split(',')[0].replaceAll('"', '').trim().toLowerCase()))?.[0];
  const pixelSize = Number.parseFloat(computed.fontSize);
  const pointSize = Number.isFinite(pixelSize) ? pixelSize * 0.75 : NaN;
  const allowedSizes = [...SAFE_PAGES_FONT_SIZES].map(value => Number(value.slice(0, -2)));
  const nearestSize = allowedSizes.sort((left, right) => Math.abs(left - pointSize) - Math.abs(right - pointSize))[0];
  const color = pagesFormatPainterColorToHex(computed.color);
  const backgroundColor = pagesFormatPainterColorToHex(computed.backgroundColor);
  const alignment = SAFE_PAGES_BLOCK_ALIGNMENTS.has(computed.textAlign) ? computed.textAlign : '';
  const marginTopPx = Number.parseFloat(computed.marginTop);
  const marginBottomPx = Number.parseFloat(computed.marginBottom);
  const lineHeightPx = Number.parseFloat(computed.lineHeight);
  const lineSpacing = Number.isFinite(lineHeightPx) && Number.isFinite(pixelSize) && pixelSize > 0
    ? [1, 1.15, 1.5, 2, 2.5, 3].sort((left, right) =>
      Math.abs(left - (lineHeightPx / pixelSize)) - Math.abs(right - (lineHeightPx / pixelSize)))[0]
    : undefined;
  return pagesCustomStyles.cleanProperties({
    ...(fontFamily ? { fontFamily } : {}),
    ...(Number.isFinite(pointSize) && Number.isFinite(nearestSize) ? { fontSize: nearestSize } : {}),
    ...(color ? { color } : {}),
    ...(backgroundColor ? { backgroundColor } : {}),
    ...(alignment ? { textAlign: alignment } : {}),
    ...(Number.isFinite(marginTopPx) ? { marginTop: Math.max(0, Math.min(96, Math.round(marginTopPx * 0.75))) } : {}),
    ...(Number.isFinite(marginBottomPx) ? { marginBottom: Math.max(0, Math.min(96, Math.round(marginBottomPx * 0.75))) } : {}),
    ...(lineSpacing !== undefined ? { lineSpacing } : {})
  });
}

function createPagesCustomStyleFromSelection() {
  if (!restorePagesEditorSelection() && !rememberPagesEditorSelection()) {
    setPagesCustomStyleStatus('Place the cursor in a paragraph first.');
    return false;
  }
  restorePagesEditorSelection();
  const block = getPagesActiveParagraphBlock();
  if (!block || !['P', 'H1', 'H2', 'H3', 'DIV', 'BLOCKQUOTE'].includes(block.tagName)) {
    setPagesCustomStyleStatus('Place the cursor in a paragraph first.');
    return false;
  }
  const definitions = pagesCustomStyles.normaliseCustomStyles(activeDoc().customStyles);
  const existingCustomId = block.dataset.pagesCustomStyle;
  const basedOn = existingCustomId && definitions.some(style => style.id === existingCustomId)
    ? existingCustomId
    : (['normal', 'noSpacing', 'title', 'subtitle', 'heading1', 'heading2', 'heading3'].includes(getPagesParagraphStyleKey(block))
      ? getPagesParagraphStyleKey(block) : 'normal');
  let sequence = 1;
  let name = 'Custom Style';
  const usedNames = new Set(definitions.map(style => style.name.toLocaleLowerCase('en-AU')));
  while (usedNames.has(name.toLocaleLowerCase('en-AU'))) {
    sequence++;
    name = `Custom Style ${sequence}`;
  }
  pagesEditingCustomStyleId = null;
  $('pages-custom-style-form').reset();
  $('pages-custom-style-name').value = name;
  $('pages-custom-style-base').value = basedOn;
  const properties = capturePagesCustomStyleProperties(block);
  $('pages-custom-style-font').value = properties.fontFamily || '';
  $('pages-custom-style-size').value = properties.fontSize ? String(properties.fontSize) : '';
  $('pages-custom-style-color').value = properties.color || '#333333';
  $('pages-custom-style-background-enabled').checked = Boolean(properties.backgroundColor);
  $('pages-custom-style-background').value = properties.backgroundColor || '#ffffff';
  $('pages-custom-style-align').value = properties.textAlign || '';
  $('pages-custom-style-margin-top').value = properties.marginTop ?? '';
  $('pages-custom-style-margin-bottom').value = properties.marginBottom ?? '';
  $('pages-custom-style-line-spacing').value = properties.lineSpacing ? String(properties.lineSpacing) : '';
  setPagesCustomStyleStatus('Formatting copied from the current paragraph. Review the values, then save the new style.');
  renderPagesCustomStylesManager();
  $('pages-custom-style-name').focus();
  return true;
}

function editPagesCustomStyle(id) {
  const style = pagesCustomStyles.normaliseCustomStyles(activeDoc().customStyles).find(item => item.id === id);
  if (!style) return;
  pagesEditingCustomStyleId = id;
  $('pages-custom-style-name').value = style.name;
  $('pages-custom-style-base').value = style.basedOn;
  $('pages-custom-style-font').value = style.properties.fontFamily || '';
  $('pages-custom-style-size').value = style.properties.fontSize ? String(style.properties.fontSize) : '';
  $('pages-custom-style-color').value = style.properties.color || '#333333';
  $('pages-custom-style-background-enabled').checked = Boolean(style.properties.backgroundColor);
  $('pages-custom-style-background').value = style.properties.backgroundColor || '#ffffff';
  $('pages-custom-style-align').value = style.properties.textAlign || '';
  $('pages-custom-style-margin-top').value = style.properties.marginTop ?? '';
  $('pages-custom-style-margin-bottom').value = style.properties.marginBottom ?? '';
  $('pages-custom-style-line-spacing').value = style.properties.lineSpacing ? String(style.properties.lineSpacing) : '';
  $('pages-custom-style-status').textContent = `Editing ${style.name}`;
  renderPagesCustomStylesManager();
  $('pages-custom-style-name').focus();
}
function deletePagesCustomStyle(id) {
  try {
    activeDoc().customStyles = pagesCustomStyles.deleteCustomStyle(activeDoc().customStyles, id);
    editor.querySelectorAll('[data-pages-custom-style]').forEach(block => {
      if (block.dataset.pagesCustomStyle === id) {
        block.removeAttribute('data-pages-custom-style');
        block.removeAttribute('style');
      }
    });
    if (pagesEditingCustomStyleId === id) pagesEditingCustomStyleId = null;
    finishPagesFormattingChange();
    persist();
    renderPagesStylesManager();
    $('pages-custom-style-status').textContent = 'Custom style deleted.';
  } catch (error) {
    $('pages-custom-style-status').textContent = error.message;
  }
}
function applyPagesCustomParagraphStyle(id) {
  if (!restorePagesEditorSelection() && !rememberPagesEditorSelection()) {
    setStatus('Place the cursor in a paragraph first.');
    return false;
  }
  const definition = pagesCustomStyles.normaliseCustomStyles(activeDoc().customStyles).find(style => style.id === id);
  if (!definition) return false;
  restorePagesEditorSelection();
  editor.focus();
  const selection = window.getSelection();
  let block = selection?.anchorNode;
  if (block?.nodeType === Node.TEXT_NODE) block = block.parentElement;
  while (block && block !== editor && !['P','H1','H2','H3','DIV','BLOCKQUOTE'].includes(block.tagName)) block = block.parentElement;
  if (!block || block === editor) {
    setStatus('Place the cursor in a paragraph first.');
    return false;
  }
  const builtInBase = {
    normal: { tag: 'P' }, noSpacing: { tag: 'P', className: 'pages-doc-no-spacing' },
    title: { tag: 'P', className: 'pages-doc-title' }, subtitle: { tag: 'P', className: 'pages-doc-subtitle' },
    heading1: { tag: 'H1' }, heading2: { tag: 'H2' }, heading3: { tag: 'H3' }
  }[definition.basedOn];
  if (builtInBase) {
    document.execCommand('formatBlock', false, builtInBase.tag);
    block = getPagesActiveParagraphBlock() || block;
    block.classList.remove('pages-doc-title', 'pages-doc-no-spacing', 'pages-doc-subtitle');
    if (builtInBase.className) block.classList.add(builtInBase.className);
  }
  block.dataset.pagesCustomStyle = id;
  const declarations = pagesCustomStyles.toSafeBlockStyle(pagesCustomStyles.resolveCustomStyle(activeDoc().customStyles, id));
  if (declarations) block.setAttribute('style', declarations);
  else block.removeAttribute('style');
  block.classList.remove('pages-doc-title', 'pages-doc-no-spacing', 'pages-doc-subtitle');
  finishPagesFormattingChange();
  renderPagesStylesManager();
  setStatus(`${definition.name} style applied.`);
  return true;
}
function savePagesCustomStyle(event) {
  event.preventDefault();
  try {
    const definition = readPagesCustomStyleForm();
    const editedId = pagesEditingCustomStyleId;
    activeDoc().customStyles = editedId
      ? pagesCustomStyles.updateCustomStyle(activeDoc().customStyles, editedId, definition)
      : pagesCustomStyles.createCustomStyle(activeDoc().customStyles, definition);
    if (editedId) {
      editor.querySelectorAll('[data-pages-custom-style]').forEach(block => {
        const appliedId = block.dataset.pagesCustomStyle;
        try {
          const declarations = pagesCustomStyles.toSafeBlockStyle(pagesCustomStyles.resolveCustomStyle(activeDoc().customStyles, appliedId));
          if (declarations) block.setAttribute('style', declarations);
          else block.removeAttribute('style');
        } catch { block.removeAttribute('data-pages-custom-style'); block.removeAttribute('style'); }
      });
    }
    pagesEditingCustomStyleId = null;
    $('pages-custom-style-form').reset();
    persist();
    renderPagesStylesManager();
    $('pages-custom-style-status').textContent = 'Custom style saved on this device.';
  } catch (error) {
    $('pages-custom-style-status').textContent = error.message;
  }
  renderPagesCustomStylesManager();
}

function renderPagesCustomCharacterStylesManager() {
  const list = $('pages-character-styles-list');
  if (!list) return;
  const definitions = pagesCustomCharacterStyles.normaliseCustomCharacterStyles(activeDoc().customCharacterStyles);
  const baseSelect = $('pages-character-style-base');
  if (baseSelect) {
    const selectedBase = baseSelect.value;
    [...baseSelect.options].filter(option => option.dataset.customCharacterBase === 'true').forEach(option => option.remove());
    definitions.forEach(style => {
      const option = document.createElement('option');
      option.value = style.id;
      option.textContent = style.name;
      option.dataset.customCharacterBase = 'true';
      baseSelect.append(option);
    });
    if ([...baseSelect.options].some(option => option.value === selectedBase)) baseSelect.value = selectedBase;
  }
  list.replaceChildren();
  if (!definitions.length) {
    const empty = document.createElement('p');
    empty.className = 'pages-styles-manager-empty';
    empty.textContent = 'No custom character styles yet.';
    list.append(empty);
  }
  for (const style of definitions) {
    const row = document.createElement('div');
    row.className = 'pages-custom-character-style-row';
    const apply = document.createElement('button');
    apply.type = 'button';
    apply.className = 'pages-style-manager-item';
    apply.textContent = style.name;
    apply.setAttribute('aria-label', `Apply ${style.name} to selected text`);
    apply.addEventListener('pointerdown', rememberPagesEditorSelection);
    apply.addEventListener('click', () => applyPagesCustomCharacterStyle(style.id));
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'secondary';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => editPagesCustomCharacterStyle(style.id));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary';
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => deletePagesCustomCharacterStyle(style.id));
    row.append(apply, edit, remove);
    list.append(row);
  }
  $('pages-character-style-save').textContent = pagesEditingCustomCharacterStyleId ? 'Save changes' : 'Create style';
  $('pages-character-style-cancel').hidden = !pagesEditingCustomCharacterStyleId;
}

function readPagesCustomCharacterStyleForm() {
  const properties = {};
  const fontFamily = $('pages-character-style-font').value;
  const fontSize = $('pages-character-style-size').value;
  const color = $('pages-character-style-color').value.trim();
  const backgroundColor = $('pages-character-style-highlight').value.trim();
  const bold = $('pages-character-style-bold').value;
  const italic = $('pages-character-style-italic').value;
  const underline = $('pages-character-style-underline').value;
  if (fontFamily) properties.fontFamily = fontFamily;
  if (fontSize) properties.fontSize = Number(fontSize);
  if (color) properties.color = color;
  if (backgroundColor) properties.backgroundColor = backgroundColor;
  if (bold) properties.bold = bold === 'true';
  if (italic) properties.italic = italic === 'true';
  if (underline) properties.underline = underline === 'true';
  return {
    name: $('pages-character-style-name').value,
    basedOn: $('pages-character-style-base').value,
    properties
  };
}

function editPagesCustomCharacterStyle(id) {
  const style = pagesCustomCharacterStyles.normaliseCustomCharacterStyles(activeDoc().customCharacterStyles).find(item => item.id === id);
  if (!style) return;
  pagesEditingCustomCharacterStyleId = id;
  $('pages-character-style-name').value = style.name;
  $('pages-character-style-base').value = style.basedOn;
  $('pages-character-style-font').value = style.properties.fontFamily || '';
  $('pages-character-style-size').value = style.properties.fontSize ? String(style.properties.fontSize) : '';
  $('pages-character-style-color').value = style.properties.color || '';
  $('pages-character-style-highlight').value = style.properties.backgroundColor || '';
  $('pages-character-style-bold').value = Object.hasOwn(style.properties, 'bold') ? String(style.properties.bold) : '';
  $('pages-character-style-italic').value = Object.hasOwn(style.properties, 'italic') ? String(style.properties.italic) : '';
  $('pages-character-style-underline').value = Object.hasOwn(style.properties, 'underline') ? String(style.properties.underline) : '';
  $('pages-character-style-status').textContent = `Editing ${style.name}`;
  renderPagesCustomCharacterStylesManager();
  $('pages-character-style-name').focus();
}

function unwrapPagesCustomCharacterStyle(span) {
  span.removeAttribute('data-pages-custom-character-style');
  span.removeAttribute('style');
  if (span.attributes.length) return;
  const parent = span.parentNode;
  if (!parent) return;
  while (span.firstChild) parent.insertBefore(span.firstChild, span);
  span.remove();
}

function refreshPagesCustomCharacterStyleMarkup() {
  const definitions = pagesCustomCharacterStyles.normaliseCustomCharacterStyles(activeDoc().customCharacterStyles);
  editor.querySelectorAll('span[data-pages-custom-character-style]').forEach(span => {
    const id = span.dataset.pagesCustomCharacterStyle;
    const style = definitions.find(item => item.id === id);
    if (!style) {
      unwrapPagesCustomCharacterStyle(span);
      return;
    }
    const declarations = pagesCustomCharacterStyles.toSafeInlineStyle(
      pagesCustomCharacterStyles.resolveCustomCharacterStyle(definitions, id)
    );
    if (declarations) span.setAttribute('style', declarations);
    else span.removeAttribute('style');
  });
}

function deletePagesCustomCharacterStyle(id) {
  try {
    activeDoc().customCharacterStyles = pagesCustomCharacterStyles.deleteCustomCharacterStyle(activeDoc().customCharacterStyles, id);
    editor.querySelectorAll('span[data-pages-custom-character-style]').forEach(span => {
      if (span.dataset.pagesCustomCharacterStyle === id) unwrapPagesCustomCharacterStyle(span);
    });
    if (pagesEditingCustomCharacterStyleId === id) {
      pagesEditingCustomCharacterStyleId = null;
      $('pages-character-style-form').reset();
    }
    persist();
    renderPagesStylesManager();
    $('pages-character-style-status').textContent = 'Custom character style deleted.';
  } catch (error) {
    $('pages-character-style-status').textContent = error.message;
  }
}

function applyPagesCustomCharacterStyle(id) {
  if (!restorePagesEditorSelection() && !rememberPagesEditorSelection()) {
    setStatus('Select some text in the document first.');
    return false;
  }
  restorePagesEditorSelection();
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!range || range.collapsed || !editor.contains(range.commonAncestorContainer)) {
    setStatus('Select some text in the document first.');
    return false;
  }
  const definitions = pagesCustomCharacterStyles.normaliseCustomCharacterStyles(activeDoc().customCharacterStyles);
  const definition = definitions.find(style => style.id === id);
  if (!definition) return false;
  const declarations = pagesCustomCharacterStyles.toSafeInlineStyle(
    pagesCustomCharacterStyles.resolveCustomCharacterStyle(definitions, id)
  );
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const segments = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.nodeValue || !range.intersectsNode(node)) continue;
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : node.nodeValue.length;
    if (end > start) segments.push({ node, start, end });
  }
  if (!segments.length) {
    setStatus('Select some text in the document first.');
    return false;
  }
  const applied = [];
  for (const segment of segments) {
    let selectedNode = segment.node;
    if (segment.end < selectedNode.nodeValue.length) selectedNode.splitText(segment.end);
    if (segment.start > 0) selectedNode = selectedNode.splitText(segment.start);
    const span = document.createElement('span');
    span.dataset.pagesCustomCharacterStyle = id;
    if (declarations) span.setAttribute('style', declarations);
    selectedNode.parentNode.insertBefore(span, selectedNode);
    span.append(selectedNode);
    applied.push(span);
  }
  const nextSelection = window.getSelection();
  if (nextSelection && applied.length) {
    const selectedRange = document.createRange();
    selectedRange.setStartBefore(applied[0]);
    selectedRange.setEndAfter(applied[applied.length - 1]);
    nextSelection.removeAllRanges();
    nextSelection.addRange(selectedRange);
  }
  finishPagesFormattingChange();
  renderPagesStylesManager();
  setStatus(`${definition.name} character style applied to selected text.`);
  return true;
}

function savePagesCustomCharacterStyle(event) {
  event.preventDefault();
  try {
    const definition = readPagesCustomCharacterStyleForm();
    const editedId = pagesEditingCustomCharacterStyleId;
    activeDoc().customCharacterStyles = editedId
      ? pagesCustomCharacterStyles.updateCustomCharacterStyle(activeDoc().customCharacterStyles, editedId, definition)
      : pagesCustomCharacterStyles.createCustomCharacterStyle(activeDoc().customCharacterStyles, definition);
    if (editedId) refreshPagesCustomCharacterStyleMarkup();
    pagesEditingCustomCharacterStyleId = null;
    $('pages-character-style-form').reset();
    persist();
    renderPagesStylesManager();
    $('pages-character-style-status').textContent = 'Custom character style saved on this device.';
  } catch (error) {
    $('pages-character-style-status').textContent = error.message;
  }
  renderPagesCustomCharacterStylesManager();
}

function applyPagesParagraphStyle(styleKey) {
  const style = PAGES_BUILT_IN_STYLES.find(item => item.styleKey === styleKey);
  if (!style) return false;
  editor.focus();
  if (!restorePagesEditorSelection()) rememberPagesEditorSelection();
  if (!restorePagesEditorSelection()) {
    setStatus('Place the cursor in a paragraph first.');
    return false;
  }
  document.execCommand('formatBlock', false, style.tag);
  const selection = window.getSelection();
  let block = selection?.anchorNode;
  if (block?.nodeType === Node.TEXT_NODE) block = block.parentElement;
  while (block && block !== editor && !['P','H1','H2','H3','DIV','BLOCKQUOTE'].includes(block.tagName)) block = block.parentElement;
  if (block && block !== editor) {
    block.classList.remove('pages-doc-title', 'pages-doc-no-spacing', 'pages-doc-subtitle');
    if (style.className) block.classList.add(style.className);
  }
  finishPagesFormattingChange();
  renderPagesStylesManager();
  setStatus(`${style.label} style applied.`);
  return true;
}

function addPagesStylesGallery(toolbar) {
  const group = document.createElement('div');
  group.className = 'ribbon-group pages-style-gallery';
  const choices = [
    { label: 'Normal', styleKey: 'normal', style: 'normal', sample: 'AaBbCcDd' },
    { label: 'No Spacing', styleKey: 'noSpacing', style: 'no-spacing', sample: 'AaBbCcDd' },
    { label: 'Heading 1', styleKey: 'heading1', style: 'heading-one', sample: 'Heading 1' },
    { label: 'Title', styleKey: 'title', style: 'title', sample: 'Document title' },
    { label: 'Heading 2', styleKey: 'heading2', style: 'heading-two', sample: 'Heading 2' },
    { label: 'Subtitle', styleKey: 'subtitle', style: 'subtitle', sample: 'Document subtitle' }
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
    button.addEventListener('pointerdown', rememberPagesEditorSelection);
    button.addEventListener('click', () => applyPagesParagraphStyle(choice.styleKey));
    commands.append(button);
  });
  const painter = document.createElement('button');
  painter.type = 'button';
  painter.id = 'pages-format-painter';
  painter.className = 'secondary pages-format-painter';
  painter.textContent = 'Format Painter';
  painter.setAttribute('aria-pressed', 'false');
  painter.setAttribute('aria-label', 'Format Painter: copy paragraph formatting');
  painter.addEventListener('pointerdown', rememberPagesEditorSelection);
  painter.addEventListener('click', () => {
    if (pagesFormatPainterActive) stopPagesFormatPainter();
    else capturePagesFormatPainter();
  });
  group.append(painter);
  const caption = document.createElement('span');
  caption.className = 'ribbon-group-label';
  caption.textContent = 'Styles';
  group.append(commands, caption);
  toolbar.append(group);
}

function pagesFormatPainterColorToHex(value) {
  if (typeof value !== 'string') return '';
  if (SAFE_PAGES_TEXT_COLORS.test(value)) return value.toLowerCase();
  const match = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (!match || (match[4] !== undefined && Number(match[4]) <= 0)) return '';
  return '#' + match.slice(1, 4).map(part => Math.max(0, Math.min(255, Number(part))).toString(16).padStart(2, '0')).join('');
}

function capturePagesFormatPainterInlineStyle() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed
    || !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return {};
  let node = selection.anchorNode;
  if (node?.nodeType === Node.TEXT_NODE) node = node.parentElement;
  if (!node || !editor.contains(node)) return {};
  const computed = getComputedStyle(node);
  const family = Object.keys(SAFE_PAGES_FONT_FAMILIES)
    .find(name => computed.fontFamily.toLowerCase().includes(name.toLowerCase()));
  const pixelSize = Number.parseFloat(computed.fontSize);
  const pointSize = Number.isFinite(pixelSize) ? pixelSize * 0.75 : NaN;
  const fontSize = Array.from(SAFE_PAGES_FONT_SIZES)
    .map(value => Number(value.slice(0, -2)))
    .sort((a, b) => Math.abs(a - pointSize) - Math.abs(b - pointSize))[0];
  const color = pagesFormatPainterColorToHex(computed.color);
  const backgroundColor = pagesFormatPainterColorToHex(computed.backgroundColor);
  const weight = computed.fontWeight === 'bold' ? 700 : Number.parseInt(computed.fontWeight, 10);
  return {
    ...(family ? { fontFamily: family } : {}),
    ...(Number.isFinite(pointSize) && fontSize ? { fontSize: `${fontSize}pt` } : {}),
    ...(color ? { color } : {}),
    ...(backgroundColor ? { backgroundColor } : {}),
    bold: Number.isFinite(weight) && weight >= 600,
    italic: computed.fontStyle === 'italic',
    underline: computed.textDecorationLine.includes('underline')
  };
}

function capturePagesFormatPainter() {
  if (!restorePagesEditorSelection() && !rememberPagesEditorSelection()) {
    setStatus('Place the cursor in a paragraph first.');
    return false;
  }
  restorePagesEditorSelection();
  const block = getPagesActiveParagraphBlock();
  if (!block) {
    setStatus('Place the cursor in a paragraph first.');
    return false;
  }
  pagesFormatPainterSnapshot = pagesFormatPainter.normaliseFormatSnapshot({
    tag: block.tagName,
    className: [...block.classList].find(name => ['pages-doc-title', 'pages-doc-no-spacing', 'pages-doc-subtitle'].includes(name)) || '',
    customStyleId: block.dataset.pagesCustomStyle || '',
    blockStyle: block.getAttribute('style') || '',
    inlineStyle: capturePagesFormatPainterInlineStyle()
  });
  pagesFormatPainterActive = true;
  $('pages-format-painter')?.setAttribute('aria-pressed', 'true');
  setStatus('Format Painter ready. Select a paragraph to apply formatting.');
  return true;
}
function stopPagesFormatPainter() {
  pagesFormatPainterActive = false;
  pagesFormatPainterSnapshot = null;
  $('pages-format-painter')?.setAttribute('aria-pressed', 'false');
}
function applyPagesFormatPainter() {
  if (!pagesFormatPainterActive || !pagesFormatPainterSnapshot) return false;
  const snapshot = pagesFormatPainter.normaliseFormatSnapshot(pagesFormatPainterSnapshot);
  const block = getPagesActiveParagraphBlock();
  if (!block) return false;
  if (block.tagName !== snapshot.tag) {
    rememberPagesEditorSelection();
    editor.focus();
    if (!restorePagesEditorSelection()) return false;
    document.execCommand('formatBlock', false, snapshot.tag);
  }
  const target = getPagesActiveParagraphBlock() || block;
  target.classList.remove('pages-doc-title', 'pages-doc-no-spacing', 'pages-doc-subtitle');
  if (snapshot.className) target.classList.add(snapshot.className);
  if (snapshot.customStyleId && pagesCustomStyles.normaliseCustomStyles(activeDoc().customStyles).some(style => style.id === snapshot.customStyleId)) {
    target.dataset.pagesCustomStyle = snapshot.customStyleId;
  } else {
    target.removeAttribute('data-pages-custom-style');
  }
  if (snapshot.blockStyle) target.setAttribute('style', snapshot.blockStyle);
  else target.removeAttribute('style');
  const selection = window.getSelection();
  const targetHasTextSelection = Boolean(selection?.rangeCount && !selection.isCollapsed
    && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode));
  const inline = snapshot.inlineStyle || {};
  if (targetHasTextSelection) rememberPagesEditorSelection();
  finishPagesFormattingChange();
  if (targetHasTextSelection && Object.keys(inline).length) {
    if (inline.fontFamily) applyPagesInlineFormat('font-family', SAFE_PAGES_FONT_FAMILIES[inline.fontFamily]);
    if (inline.fontSize) applyPagesInlineFormat('font-size', inline.fontSize);
    if (inline.color) applyPagesInlineFormat('color', inline.color);
    if (inline.backgroundColor) applyPagesInlineFormat('background-color', inline.backgroundColor);
    for (const [key, command] of [['bold', 'bold'], ['italic', 'italic'], ['underline', 'underline']]) {
      if (typeof inline[key] !== 'boolean' || !restorePagesEditorSelection()) continue;
      const activeSelection = window.getSelection();
      let activeNode = activeSelection?.anchorNode;
      if (activeNode?.nodeType === Node.TEXT_NODE) activeNode = activeNode.parentElement;
      if (!activeNode) continue;
      const computed = getComputedStyle(activeNode);
      const current = key === 'bold'
        ? (computed.fontWeight === 'bold' || Number.parseInt(computed.fontWeight, 10) >= 600)
        : key === 'italic' ? computed.fontStyle === 'italic' : computed.textDecorationLine.includes('underline');
      if (current !== inline[key]) {
        document.execCommand(command, false, null);
        rememberPagesEditorSelection();
      }
    }
  }
  renderPagesStylesManager();
  stopPagesFormatPainter();
  setStatus(targetHasTextSelection && Object.keys(inline).length
    ? 'Paragraph and text formatting copied.' : 'Paragraph formatting copied.');
  return true;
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

function rememberPagesEditorSelection() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.anchorNode || !selection.focusNode) return false;
  if (!editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return false;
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
function applyPagesInlineFormat(property, value) {
  const allowedProperties = new Set(['font-family','font-size','color','background-color']);
  if (!allowedProperties.has(property)) return false;
  const probe = document.createElement('span');
  probe.style.setProperty(property, value);
  if (!probe.style.getPropertyValue(property)) {
    setStatus('That formatting choice is not supported.');
    return false;
  }
  editor.focus();
  if (!restorePagesEditorSelection()) {
    setStatus('Select some document text first, then choose the formatting.');
    return false;
  }
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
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
  if (!textNodes.length) {
    setStatus('Select some document text first, then choose the formatting.');
    return false;
  }
  const wrappers = [];
  for (const textNode of textNodes.reverse()) {
    const start = range.startContainer === textNode ? range.startOffset : 0;
    const end = range.endContainer === textNode ? range.endOffset : textNode.length;
    if (end <= start) continue;
    const segment = document.createRange();
    segment.setStart(textNode, start);
    segment.setEnd(textNode, end);
    const span = document.createElement('span');
    span.style.setProperty(property, value);
    segment.surroundContents(span);
    wrappers.push(span);
  }
  if (!wrappers.length) return false;
  wrappers.reverse();
  const formattedRange = document.createRange();
  formattedRange.setStartBefore(wrappers[0]);
  formattedRange.setEndAfter(wrappers[wrappers.length - 1]);
  selection.removeAllRanges();
  selection.addRange(formattedRange);
  pagesSavedEditorRange = formattedRange.cloneRange();
  finishPagesFormattingChange();
  setStatus('Text formatting applied.');
  return true;
}
function addPagesFontControls(container) {
  const group = document.createElement('div');
  group.className = 'pages-font-controls';
  const controls = document.createElement('div');
  controls.className = 'pages-font-control-row';
  const addChoice = (id, label, choices, property) => {
    const select = document.createElement('select');
    select.id = id;
    select.className = 'pages-format-select';
    select.setAttribute('aria-label', label);
    select.title = label;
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
    select.addEventListener('pointerdown', rememberPagesEditorSelection);
    select.addEventListener('focus', rememberPagesEditorSelection);
    select.addEventListener('change', () => {
      const value = select.value;
      if (value) applyPagesInlineFormat(property, value);
      select.value = '';
    });
    controls.append(select);
  };
  addChoice('pages-font-family', 'Font family', Object.entries(SAFE_PAGES_FONT_FAMILIES).map(([name, value]) => [value, name]), 'font-family');
  addChoice('pages-font-size', 'Font size', ['8','9','10','11','12','14','16','18','20','24','28','36','48','72'].map(size => [size + 'pt', size]), 'font-size');
  const addColour = (id, label, property, initial) => {
    const wrap = document.createElement('label');
    wrap.className = 'pages-colour-control';
    wrap.textContent = label;
    const input = document.createElement('input');
    input.type = 'color';
    input.id = id;
    input.value = initial;
    input.setAttribute('aria-label', label);
    input.title = label;
    input.addEventListener('pointerdown', rememberPagesEditorSelection);
    input.addEventListener('focus', rememberPagesEditorSelection);
    input.addEventListener('change', () => applyPagesInlineFormat(property, input.value));
    wrap.append(input);
    controls.append(wrap);
  };
  addColour('pages-font-color', 'Text colour', 'color', '#202124');
  addColour('pages-font-highlight', 'Highlight', 'background-color', '#ffff00');
  const caption = document.createElement('span');
  caption.className = 'ribbon-group-label';
  caption.textContent = 'Font';
  group.append(controls, caption);
  container.append(group);
}
function applyPagesParagraphCommand(command) {
  const allowed = new Set(['justifyLeft','justifyCenter','justifyRight','justifyFull','indent','outdent']);
  if (!allowed.has(command)) return false;
  editor.focus();
  if (!restorePagesEditorSelection()) {
    setStatus('Place the cursor in a paragraph first.');
    return false;
  }
  document.execCommand(command);
  finishPagesFormattingChange();
  return true;
}


function loadPagesReusableContentEntries() {
  try {
    const saved = localStorage.getItem(PAGES_REUSABLE_CONTENT_STORAGE_KEY);
    if (!saved) return [];
    const collection = JSON.parse(saved);
    if (!collection || collection.schemaVersion !== pagesReusableContent.SCHEMA_VERSION) return [];
    return pagesReusableContent.normaliseEntries(collection.entries);
  } catch {
    return [];
  }
}

function persistPagesReusableContentEntries(entries) {
  try {
    const normalised = pagesReusableContent.normaliseEntries(entries);
    const encoded = pagesReusableContent.exportEntries(normalised);
    localStorage.setItem(PAGES_REUSABLE_CONTENT_STORAGE_KEY, encoded);
    pagesReusableEntries = normalised;
    return true;
  } catch (error) {
    setPagesReusableContentStatus('Reusable Content could not be saved on this device: ' + (error?.message || 'storage is unavailable.'));
    return false;
  }
}

function setPagesReusableContentStatus(message) {
  const status = $('pages-reusable-content-status');
  if (status) status.textContent = String(message || '');
}

function escapePagesReusableHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function pagesReusableCssColour(value) {
  if (typeof value !== 'string') return '';
  const hex = value.trim().match(/^#[0-9a-f]{6}$/i);
  if (hex) return hex[0].toLowerCase();
  const rgb = value.trim().match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i);
  if (!rgb) return '';
  const channels = rgb.slice(1, 4).map(Number);
  if (channels.some(channel => channel < 0 || channel > 255)) return '';
  return '#' + channels.map(channel => channel.toString(16).padStart(2, '0')).join('');
}

function getPagesReusableSelectionBlocks() {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) throw new Error('Select some document content first.');
  const range = selection.getRangeAt(0);
  if (!range || range.collapsed || !editor.contains(range.commonAncestorContainer)) {
    throw new Error('Select some text or a supported local image in the document first.');
  }

  const holder = document.createElement('div');
  holder.append(range.cloneContents());
  const blocks = [];
  let currentRuns = [];
  let currentAlignment = 'left';
  const blockTags = new Set(['ADDRESS','ARTICLE','BLOCKQUOTE','DIV','H1','H2','H3','LI','PRE','SECTION','TD','TH','P']);

  const flushParagraph = () => {
    if (currentRuns.length) blocks.push({ type: 'paragraph', alignment: currentAlignment, runs: currentRuns });
    currentRuns = [];
    currentAlignment = 'left';
  };

  const appendText = (text, marks, link) => {
    if (!text) return;
    const run = {
      text,
      ...(Object.keys(marks).length ? { marks: { ...marks } } : {}),
      ...(link ? { link } : {})
    };
    const previous = currentRuns[currentRuns.length - 1];
    if (previous && JSON.stringify(previous.marks || {}) === JSON.stringify(run.marks || {})
      && (previous.link || '') === (run.link || '')) previous.text += text;
    else currentRuns.push(run);
  };

  const collectMarks = (node, inherited) => {
    const marks = { ...inherited };
    const tag = node.tagName;
    const style = node.style || {};
    if (tag === 'B' || tag === 'STRONG' || style.fontWeight === 'bold' || Number.parseInt(style.fontWeight, 10) >= 600) marks.bold = true;
    if (tag === 'I' || tag === 'EM' || style.fontStyle === 'italic') marks.italic = true;
    if (tag === 'U' || /underline/i.test(style.textDecoration || '')) marks.underline = true;
    const family = String(style.fontFamily || '').split(',')[0].replace(/["']/g, '').trim();
    if (['Aptos','Arial','Calibri','Courier New','Georgia','Times New Roman','Verdana'].includes(family)) marks.fontFamily = family;
    const sizeMatch = String(style.fontSize || '').trim().match(/^(\d+(?:\.\d+)?)(pt|px)$/i);
    if (sizeMatch) {
      const numeric = Number(sizeMatch[1]) * (sizeMatch[2].toLowerCase() === 'px' ? 0.75 : 1);
      const size = Math.round(numeric);
      if (Number.isInteger(size) && size >= 8 && size <= 72) marks.fontSize = size;
    }
    const color = pagesReusableCssColour(style.color);
    if (color) marks.color = color;
    const highlight = pagesReusableCssColour(style.backgroundColor);
    if (highlight) marks.highlight = highlight;
    return marks;
  };

  const walk = (node, inheritedMarks = {}, inheritedLink = null) => {
    if (node.nodeType === Node.TEXT_NODE) {
      appendText(node.nodeValue || '', inheritedMarks, inheritedLink);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.tagName === 'IMG') {
      flushParagraph();
      const dataUrl = node.getAttribute('src') || '';
      const alt = node.getAttribute('alt') || '';
      if (!isSafePagesReusableImageSource(dataUrl)) {
        throw new Error('Only small local PNG, JPEG, GIF or WebP images can be saved in Reusable Content.');
      }
      if (!alt.trim()) throw new Error('Add alternative text to the image before saving it as reusable content.');
      blocks.push({ type: 'image', dataUrl, alt });
      return;
    }
    const isBlock = blockTags.has(node.tagName);
    if (isBlock) {
      flushParagraph();
      if (['left','center','right','justify'].includes(node.style?.textAlign)) currentAlignment = node.style.textAlign;
    }
    const marks = collectMarks(node, inheritedMarks);
    const link = node.tagName === 'A' ? (node.getAttribute('href') || inheritedLink) : inheritedLink;
    if (node.tagName === 'BR') appendText('\n', marks, link);
    else [...node.childNodes].forEach(child => walk(child, marks, link));
    if (isBlock) flushParagraph();
  };

  [...holder.childNodes].forEach(node => walk(node));
  flushParagraph();
  if (!blocks.length) throw new Error('The selected content does not contain reusable text or images.');
  return blocks;
}

function buildPagesReusableContentHtml(entry) {
  const validated = pagesReusableContent.importEntries(JSON.stringify({
    schemaVersion: pagesReusableContent.SCHEMA_VERSION,
    entries: [entry]
  }))[0];
  return validated.blocks.map(block => {
    if (block.type === 'image') {
      return '<p><img src="' + escapePagesReusableHtml(block.dataUrl) + '" alt="' + escapePagesReusableHtml(block.alt) + '"></p>';
    }
    const runs = block.runs.map(run => {
      let value = escapePagesReusableHtml(run.text);
      const marks = run.marks || {};
      const styles = [];
      if (marks.fontFamily && SAFE_PAGES_FONT_FAMILIES[marks.fontFamily]) styles.push('font-family:' + SAFE_PAGES_FONT_FAMILIES[marks.fontFamily]);
      if (marks.fontSize) styles.push('font-size:' + marks.fontSize + 'pt');
      if (marks.color) styles.push('color:' + marks.color);
      if (marks.highlight) styles.push('background-color:' + marks.highlight);
      if (styles.length) value = '<span style="' + escapePagesReusableHtml(styles.join(';')) + '">' + value + '</span>';
      if (marks.bold) value = '<strong>' + value + '</strong>';
      if (marks.italic) value = '<em>' + value + '</em>';
      if (marks.underline) value = '<u>' + value + '</u>';
      if (run.link) value = '<a href="' + escapePagesReusableHtml(run.link) + '">' + value + '</a>';
      return value;
    }).join('');
    return '<p style="text-align:' + block.alignment + '">' + runs + '</p>';
  }).join('');
}

function renderPagesReusableContentPreview(entry) {
  const preview = $('pages-reusable-content-preview');
  preview.replaceChildren();
  if (!entry) {
    const empty = document.createElement('p');
    empty.textContent = 'Select a saved item to preview it, or save a selection from your document.';
    preview.append(empty);
    return;
  }
  if (entry.description) {
    const description = document.createElement('p');
    description.className = 'pages-reusable-content-preview-description';
    description.textContent = entry.description;
    preview.append(description);
  }
  for (const block of entry.blocks) {
    if (block.type === 'image') {
      const image = document.createElement('img');
      image.src = block.dataUrl;
      image.alt = block.alt;
      preview.append(image);
      continue;
    }
    const paragraph = document.createElement('p');
    paragraph.style.textAlign = block.alignment;
    for (const run of block.runs) {
      let node = document.createTextNode(run.text);
      const marks = run.marks || {};
      const wrap = (tag, style = null) => {
        const element = document.createElement(tag);
        if (style) Object.assign(element.style, style);
        element.append(node);
        node = element;
      };
      if (marks.fontFamily && SAFE_PAGES_FONT_FAMILIES[marks.fontFamily]) wrap('span', { fontFamily: SAFE_PAGES_FONT_FAMILIES[marks.fontFamily] });
      if (marks.fontSize) wrap('span', { fontSize: marks.fontSize + 'pt' });
      if (marks.color) wrap('span', { color: marks.color });
      if (marks.highlight) wrap('span', { backgroundColor: marks.highlight });
      if (marks.bold) wrap('strong');
      if (marks.italic) wrap('em');
      if (marks.underline) wrap('u');
      if (run.link) {
        const link = document.createElement('a');
        link.href = run.link;
        link.rel = 'noopener noreferrer';
        link.append(node);
        node = link;
      }
      paragraph.append(node);
    }
    preview.append(paragraph);
  }
}

function renderPagesReusableContentGallery() {
  const results = $('pages-reusable-content-results');
  const query = $('pages-reusable-content-search').value || '';
  const category = $('pages-reusable-content-category').value || 'all';
  const matches = pagesReusableContent.searchEntries(pagesReusableEntries, query, category);
  if (!pagesReusableEntries.some(entry => entry.id === pagesReusableSelectedId)) {
    pagesReusableSelectedId = matches[0]?.id || null;
  }
  results.replaceChildren();
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'pages-reusable-content-empty';
    empty.textContent = pagesReusableEntries.length ? 'No saved content matches this search.' : 'Your saved content will appear here.';
    results.append(empty);
  } else {
    for (const entry of matches) {
      const item = document.createElement('div');
      item.setAttribute('role', 'listitem');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pages-reusable-content-result' + (entry.id === pagesReusableSelectedId ? ' is-selected' : '');
      button.setAttribute('aria-pressed', String(entry.id === pagesReusableSelectedId));
      button.textContent = entry.name + ' · ' + entry.category;
      button.addEventListener('click', () => {
        pagesReusableSelectedId = entry.id;
        renderPagesReusableContentGallery();
      });
      item.append(button);
      results.append(item);
    }
  }
  const selected = pagesReusableEntries.find(entry => entry.id === pagesReusableSelectedId) || null;
  if (selected) {
    $('pages-reusable-content-name').value = selected.name;
    $('pages-reusable-content-entry-category').value = selected.category;
    $('pages-reusable-content-description').value = selected.description;
  } else {
    $('pages-reusable-content-name').value = '';
    $('pages-reusable-content-entry-category').value = 'General';
    $('pages-reusable-content-description').value = '';
  }
  const hasSelection = Boolean(selected);
  $('pages-reusable-content-update').disabled = !hasSelection;
  $('pages-reusable-content-rename').disabled = !hasSelection;
  $('pages-reusable-content-insert').disabled = !hasSelection;
  $('pages-reusable-content-delete').disabled = !hasSelection;
  renderPagesReusableContentPreview(selected);
}

function openPagesReusableContentPanel() {
  if (state.app !== 'pages') return false;
  const panel = $('pages-reusable-content-panel');
  if (!panel) return false;
  panel.hidden = false;
  renderPagesReusableContentGallery();
  $('pages-reusable-content-search').focus();
  setPagesReusableContentStatus('Your reusable content is stored only on this device.');
  return true;
}

function closePagesReusableContentPanel() {
  $('pages-reusable-content-panel').hidden = true;
  editor.focus();
  restorePagesEditorSelection();
}

function savePagesSelectionAsReusableContent(replaceSelected = false) {
  try {
    if (!restorePagesEditorSelection()) throw new Error('Select content in the document before saving it.');
    const blocks = getPagesReusableSelectionBlocks();
    const definition = {
      name: $('pages-reusable-content-name').value,
      category: $('pages-reusable-content-entry-category').value || 'General',
      description: $('pages-reusable-content-description').value,
      blocks
    };
    let next;
    if (replaceSelected) {
      if (!pagesReusableSelectedId) throw new Error('Choose a saved item to replace.');
      next = pagesReusableContent.updateEntry(pagesReusableEntries, pagesReusableSelectedId, definition);
    } else {
      next = pagesReusableContent.createEntry(pagesReusableEntries, definition);
    }
    if (!persistPagesReusableContentEntries(next)) return false;
    pagesReusableSelectedId = next.find(entry => entry.name.toLocaleLowerCase('en-AU') === definition.name.trim().toLocaleLowerCase('en-AU'))?.id || next[next.length - 1]?.id || null;
    renderPagesReusableContentGallery();
    setPagesReusableContentStatus(replaceSelected ? 'Saved content updated on this device.' : 'Selection saved on this device.');
    return true;
  } catch (error) {
    setPagesReusableContentStatus(error?.message || 'The selected content could not be saved.');
    return false;
  }
}

function renamePagesReusableContent() {
  try {
    if (!pagesReusableSelectedId) throw new Error('Choose a saved item to rename.');
    const next = pagesReusableContent.updateEntry(pagesReusableEntries, pagesReusableSelectedId, {
      name: $('pages-reusable-content-name').value
    });
    if (!persistPagesReusableContentEntries(next)) return false;
    renderPagesReusableContentGallery();
    setPagesReusableContentStatus('Saved item renamed.');
    return true;
  } catch (error) {
    setPagesReusableContentStatus(error?.message || 'The saved item could not be renamed.');
    return false;
  }
}

function deletePagesReusableContent() {
  if (!pagesReusableSelectedId) return false;
  const entry = pagesReusableEntries.find(item => item.id === pagesReusableSelectedId);
  if (!entry || !window.confirm('Delete "' + entry.name + '" from this device?')) return false;
  const next = pagesReusableContent.deleteEntry(pagesReusableEntries, pagesReusableSelectedId);
  if (!persistPagesReusableContentEntries(next)) return false;
  pagesReusableSelectedId = next[0]?.id || null;
  renderPagesReusableContentGallery();
  setPagesReusableContentStatus('Saved item deleted from this device.');
  return true;
}

function insertPagesReusableContent() {
  const entries = pagesReusableContent.normaliseEntries(pagesReusableEntries);
  const entry = entries.find(item => item.id === pagesReusableSelectedId);
  if (!entry) {
    setPagesReusableContentStatus('Choose a saved item to insert.');
    return false;
  }
  editor.focus();
  if (!restorePagesEditorSelection()) {
    setPagesReusableContentStatus('Place the cursor in the document, then choose Insert into document again.');
    return false;
  }
  const html = buildPagesReusableContentHtml(entry);
  const inserted = document.execCommand('insertHTML', false, html);
  if (!inserted) {
    setPagesReusableContentStatus('Pages could not insert this saved content at the current cursor.');
    return false;
  }
  finishPagesFormattingChange();
  rememberPagesEditorSelection();
  setPagesReusableContentStatus('Reusable content inserted into the document.');
  setStatus('Reusable content inserted.');
  return true;
}

function exportPagesReusableContent() {
  try {
    const json = pagesReusableContent.exportEntries(pagesReusableEntries);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Brightdesk-Pages-Reusable-Content.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    setPagesReusableContentStatus('Reusable Content collection exported.');
    return true;
  } catch (error) {
    setPagesReusableContentStatus(error?.message || 'The collection could not be exported.');
    return false;
  }
}

async function importPagesReusableContent(file) {
  try {
    if (!file) return false;
    if (file.size > pagesReusableContent.MAX_IMPORT_BYTES) {
      throw new Error('The import file is larger than the supported size limit.');
    }
    const imported = pagesReusableContent.importEntries(await file.text());
    if (!window.confirm('Replace the reusable content saved on this device with the imported collection?')) return false;
    if (!persistPagesReusableContentEntries(imported)) return false;
    pagesReusableSelectedId = imported[0]?.id || null;
    renderPagesReusableContentGallery();
    setPagesReusableContentStatus('Reusable Content collection imported on this device.');
    return true;
  } catch (error) {
    setPagesReusableContentStatus(error?.message || 'The collection could not be imported.');
    return false;
  }
}

function isSafePagesReusableLink(value) {
  if (typeof value !== 'string' || !value || /[\u0000-\u0020\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (['http:','https:'].includes(url.protocol)) return Boolean(url.hostname) && !url.username && !url.password;
    if (url.protocol === 'mailto:') return /^mailto:[^?]+(?:\?.*)?$/i.test(value);
    if (url.protocol === 'tel:') return /^tel:\+?[0-9().-]+$/i.test(value);
    return false;
  } catch {
    return false;
  }
}

function isSafePagesReusableImageSource(value) {
  if (typeof value !== 'string') return false;
  const match = /^data:image\/(?:png|jpeg|gif|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(value);
  if (!match) return false;
  const encoded = match[1];
  if (!encoded || encoded.length % 4 !== 0
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) return false;
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
  const bytes = (encoded.length / 4) * 3 - padding;
  return bytes > 0 && bytes <= pagesReusableContent.MAX_IMAGE_BYTES;
}

function renderCustomPagesRibbonTab(toolbar, tab, addButton) {
  const groups = Array.isArray(tab.groups) ? tab.groups : [];
  if (!groups.length) {
    const message = document.createElement('p');
    message.className = 'pages-ribbon-empty-tab';
    message.textContent = 'This custom tab has no groups yet. Open File > Options > Customise Ribbon to add commands.';
    toolbar.append(message);
    return;
  }
  for (const group of groups) {
    const commands = ribbonGroup(toolbar, group.label);
    if (!group.commands.length) {
      const empty = document.createElement('span');
      empty.className = 'pages-ribbon-empty-group';
      empty.textContent = 'Add a command in Options';
      commands.append(empty);
      continue;
    }
    for (const commandId of group.commands) {
      const definition = PAGES_LOCAL_COMMANDS.find(command => command.id === commandId);
      if (!definition) continue;
      addButton(commands, definition.label, () => executePagesCommand(commandId, {
        preserveRibbonTab: !definition.targetId
      }), definition.description);
    }
  }
}

function renderToolbar() {
  const toolbar = $('toolbar'); toolbar.innerHTML = ''; renderRibbonTabs();
  const label = (key) => t(`common.${key}`);
  const group = (key) => ribbonGroup(toolbar, label(key));
  const addButton = (container, label, action, title = label) => {
    const button = document.createElement('button'); button.className = 'tool'; button.textContent = label; button.title = title;
    button.addEventListener('pointerdown', rememberPagesEditorSelection);
    button.addEventListener('click', action); container.append(button); return button;
  };
  const app = state.app, tab = state.ribbonTab;
  if (app === 'pages') {
    const selectedRibbonTab = pagesRibbonCustomisation.getTab(pagesRibbonSettings, tab);
    if (selectedRibbonTab && !selectedRibbonTab.builtIn) {
      renderCustomPagesRibbonTab(toolbar, selectedRibbonTab, addButton);
    } else if (tab === 'home') {
      const font = group('text');
      addPagesFontControls(toolbar);
      [[label('bold'),'bold'],[label('italic'),'italic'],[label('underline'),'underline'],[label('heading1'),'heading'],[label('heading2'),'subheading']].forEach(([buttonLabel, cmd]) => addButton(font, buttonLabel, () => {
        editor.focus();
        restorePagesEditorSelection();
        if (cmd === 'heading') document.execCommand('formatBlock', false, 'H1');
        else if (cmd === 'subheading') document.execCommand('formatBlock', false, 'H2');
        else document.execCommand(cmd);
        finishPagesFormattingChange();
      }, buttonLabel));
      addPagesStylesGallery(toolbar);
      const para = group('paragraph');
      [
        ['Align left','justifyLeft'],['Centre','justifyCenter'],['Align right','justifyRight'],
        ['Justify','justifyFull'],['Increase indent','indent'],['Decrease indent','outdent']
      ].forEach(([buttonLabel, command]) => addButton(para, buttonLabel, () => applyPagesParagraphCommand(command), buttonLabel));
      addButton(para, label('bullets'), () => { editor.focus(); restorePagesEditorSelection(); document.execCommand('insertUnorderedList'); finishPagesFormattingChange(); });
      addButton(para, label('numbering'), () => { editor.focus(); restorePagesEditorSelection(); document.execCommand('insertOrderedList'); finishPagesFormattingChange(); });
      addButton(para, label('quote'), () => { editor.focus(); restorePagesEditorSelection(); document.execCommand('formatBlock', false, 'BLOCKQUOTE'); finishPagesFormattingChange(); });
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
      addButton(insert, 'Reusable Content', openPagesReusableContentPanel, 'Save, preview and insert reusable content');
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
      addPageSelect('Paper', 'size', [['A4','A4'],['Letter','US Letter'],['Legal','US Legal']]);
      addPageSelect('Orientation', 'orientation', [['portrait','Portrait'],['landscape','Landscape']]);
      addPageSelect('Margins', 'margin', [['normal','Normal'],['narrow','Narrow'],['moderate','Moderate'],['wide','Wide']]);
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
      const view = group('zoom');
      const themeButton = addButton(view, state.theme === 'dark' ? 'Light mode' : 'Dark mode', togglePagesTheme, 'Switch the Pages workspace between light and dark themes');
      themeButton.setAttribute('aria-pressed', String(state.theme === 'dark'));
      addButton(view, label('zoomOut'), () => changeEditorZoom(-10)); addButton(view, '100%', () => { state.editorZoom = 100; applyEditorZoom(); }); addButton(view, label('zoomIn'), () => changeEditorZoom(10));
      const rulerButton = addButton(view, 'Show ruler', () => {
        state.showRuler = !state.showRuler;
        updatePagesRuler();
        renderToolbar();
      }, 'Show or hide the document ruler');
      rulerButton.setAttribute('aria-pressed', String(state.showRuler));
      rulerButton.classList.toggle('is-selected', state.showRuler);
      addButton(view, label('focusMode'), () => { state.focusMode = !state.focusMode; $('workspace').classList.toggle('focus-mode', state.focusMode);
    $('workspace').classList.toggle('todo-mode', isTodo); });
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
  for (const mark of pageLayout.getRulerMarks(settings, 'cm')) {
    const tick = document.createElement('span');
    tick.className = mark.major ? 'pages-ruler-tick is-major' : 'pages-ruler-tick';
    tick.style.left = `${mark.position / dimensions.width * 100}%`;
    tick.setAttribute('aria-label', `${mark.value} centimetres`);
    if (mark.label) {
      const label = document.createElement('span');
      label.className = 'pages-ruler-label';
      label.textContent = mark.label;
      tick.append(label);
    }
    ticks.append(tick);
  }
  ruler.setAttribute('aria-label', `Horizontal ruler in centimetres for ${settings.size} ${settings.orientation}`);
}

let pagesPaginationTimer = null;

function serializePagesDocument() {
  const output = document.createElement('div');
  for (const node of [...editor.childNodes]) {
    if (node.nodeType === Node.ELEMENT_NODE && node.classList.contains('pages-document-page')) {
      for (const child of [...node.childNodes]) output.append(child.cloneNode(true));
    } else {
      output.append(node.cloneNode(true));
    }
  }
  return output.innerHTML;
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

function measurePagesDocumentBlocks(items, settings) {
  const dimensions = pageLayout.getPageDimensions(settings);
  const margin = pageLayout.PAGE_MARGINS[settings.margin];
  const contentWidth = Math.max(80, dimensions.width - margin * 2);
  const measurer = document.createElement('div');
  measurer.className = 'editor pages-page-measurer';
  const editorStyle = getComputedStyle(editor);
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
  try {
    return items.map(item => {
      measurer.replaceChildren(item.node.cloneNode(true));
      const measured = measurer.firstElementChild;
      if (!measured) return { ...item, height: 0 };
      const rect = measured.getBoundingClientRect();
      const style = getComputedStyle(measured);
      const marginTop = Number.parseFloat(style.marginTop) || 0;
      const marginBottom = Number.parseFloat(style.marginBottom) || 0;
      return { ...item, height: rect.height + marginTop + marginBottom };
    });
  } finally {
    measurer.remove();
  }
}

function getCurrentPagesPageNumber() {
  const pages = [...editor.querySelectorAll('.pages-document-page[data-page-number]')];
  if (!pages.length) return 1;
  const selection = window.getSelection();
  let anchor = selection?.anchorNode || null;
  if (anchor?.nodeType === Node.TEXT_NODE) anchor = anchor.parentElement;
  const selectedPage = anchor?.closest?.('.pages-document-page[data-page-number]');
  const selectedNumber = Number(selectedPage?.dataset.pageNumber);
  if (Number.isInteger(selectedNumber) && selectedNumber > 0) return selectedNumber;
  const column = editor.closest('.pages-editor-column');
  if (!column) return 1;
  const columnRect = column.getBoundingClientRect();
  const viewportCentre = columnRect.top + Math.min(column.clientHeight, window.innerHeight || column.clientHeight) / 2;
  let nearestPage = pages[0];
  let nearestDistance = Infinity;
  for (const page of pages) {
    const rect = page.getBoundingClientRect();
    const centre = rect.top + rect.height / 2;
    const distance = Math.abs(centre - viewportCentre);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestPage = page;
    }
  }
  const pageNumber = Number(nearestPage.dataset.pageNumber);
  return Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
}
function updatePagesStatusBar() {
  const bar = $('pages-status-bar');
  if (!bar) return;
  if (state.app !== 'pages' || state.view !== 'workspace') {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const pages = editor.querySelectorAll('.pages-document-page[data-page-number]');
  const totalPages = Math.max(1, pages.length);
  const currentPage = Math.min(totalPages, getCurrentPagesPageNumber());
  const wordCount = (editor.innerText.trim().match(/\S+/g) || []).length;
  $('pages-status-page-count').textContent = `Page ${currentPage} of ${totalPages}`;
  $('pages-status-word-count').textContent = `${wordCount} ${wordCount === 1 ? 'word' : 'words'}`;
  $('pages-status-zoom').textContent = `${state.editorZoom}%`;
  $('pages-status-zoom').setAttribute('aria-label', `Document zoom ${state.editorZoom} percent`);
  const slider = $('pages-status-zoom-slider');
  slider.value = String(state.editorZoom);
  slider.setAttribute('aria-valuetext', `Document zoom ${state.editorZoom} percent`);
}



let pagesStatusUpdateFrame = 0;
function schedulePagesStatusBarUpdate() {
  if (pagesStatusUpdateFrame) return;
  pagesStatusUpdateFrame = window.requestAnimationFrame(() => {
    pagesStatusUpdateFrame = 0;
    updatePagesStatusBar();
  });
}

function paginatePagesDocument() {
  if (state.app !== 'pages' || !pageLayout || !pagePagination) return 0;
  const selection = window.getSelection();
  const savedRange = selection?.rangeCount && editor.contains(selection.anchorNode)
    ? selection.getRangeAt(0).cloneRange()
    : null;
  const existingPages = [...editor.children].filter(node => node.classList.contains('pages-document-page'));
  const sourceNodes = getPagesSourceNodes();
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
      pageBreakBefore: pendingBreaks.length > 0,
      keepWithNext: ['H1', 'H2', 'H3'].includes(node.tagName),
      leadingBreaks: pendingBreaks,
      trailingBreaks: []
    });
    pendingBreaks = [];
  }
  if (pendingBreaks.length) {
    if (flowItems.length) flowItems[flowItems.length - 1].trailingBreaks.push(...pendingBreaks);
    else orphanBreaks = pendingBreaks;
  }

  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  const dimensions = pageLayout.getPageDimensions(settings);
  const margin = pageLayout.PAGE_MARGINS[settings.margin];
  const availableHeight = Math.max(80, dimensions.height - margin * 2);
  const measured = measurePagesDocumentBlocks(flowItems, settings);
  const groups = pagePagination.paginateBlocks(measured, availableHeight);
  const pageGroups = groups.length ? groups : [[]];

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
    const page = document.createElement('div');
    page.className = 'pages-document-page';
    page.setAttribute('role', 'group');
    page.setAttribute('aria-label', `Page ${pageIndex + 1}`);
    page.dataset.pageNumber = String(pageIndex + 1);
    const watermark = pagesStyleSets.normalizeWatermark(activeDoc().watermark);
    if (watermark !== 'none') page.dataset.watermark = watermark;
    page.setAttribute('data-placeholder', editor.getAttribute('data-placeholder') || 'Start writing…');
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
    editor.append(page);

    for (const itemIndex of indices) {
      const item = measured[itemIndex];
      if (!item) continue;
      item.leadingBreaks.forEach(marker => page.append(marker));
      if (item.node) page.append(item.node);
      item.trailingBreaks.forEach(marker => page.append(marker));
    }
    if (pageIndex === 0) orphanBreaks.forEach(marker => page.append(marker));
    if (page.scrollHeight > page.clientHeight + 1) {
      page.classList.add('is-overflowing');
      page.style.height = `${page.scrollHeight}px`;
      page.style.minHeight = `${page.scrollHeight}px`;
    }
  });

  existingPages.forEach(page => page.remove());
  if (savedRange && savedRange.startContainer.isConnected && savedRange.endContainer.isConnected) {
    try {
      selection.removeAllRanges();
      selection.addRange(savedRange);
    } catch {}
  }
  updatePagesStatusBar();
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
  applyPagesDocumentDesign();
  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  activeDoc().pageSettings = settings;
  paginatePagesDocument();
  updatePagesRuler();
}
function changeEditorZoom(delta) { state.editorZoom = Math.max(70, Math.min(160, state.editorZoom + delta)); applyEditorZoom(); }
function applyEditorZoom() {
  editor.style.fontSize = `${14 * state.editorZoom / 100}px`;
  updatePagesStatusBar();
  setStatus(`Document zoom ${state.editorZoom}%`);
  schedulePagesPagination();
}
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

async function refreshLanguageData() {
  const data = await window.brightdesk.listLanguagePacks();
  state.languageCatalog = data.available || [];
  state.installedLanguagePacks = data.installed || [];
  state.spellCheckerLanguages = data.spellCheckerLanguages || [];
  state.usesNativeMacSpellChecker = data.usesNativeMacSpellChecker === true;
  if (!installedPack(state.displayLanguage)) state.displayLanguage = 'en-AU';
  if (!installedPack(state.proofingLanguage)) state.proofingLanguage = state.displayLanguage;
  window.BrightdeskI18n.setPacks(state.installedLanguagePacks, state.displayLanguage);
  updateDocumentLanguage();
  try { await window.brightdesk.setProofingLanguage(state.proofingLanguage); } catch (error) { console.warn('Could not configure the proofing dictionary.', error); }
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
  for (const pack of state.installedLanguagePacks) {
    const displayOption = document.createElement('option'); displayOption.value = pack.code; displayOption.textContent = `${pack.nativeName} (${pack.code})`; display.append(displayOption);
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
async function changeDisplayLanguage(code) {
  if (!installedPack(code)) return;
  state.displayLanguage = code; localStorage.setItem('brightdesk-display-language', code);
  window.BrightdeskI18n.setPacks(state.installedLanguagePacks, code);
  render();
}
async function changeProofingLanguage(code) {
  if (!installedPack(code)) return;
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
    $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (result?.supported ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  } catch (error) { $('proofing-status').textContent = error.message; }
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
    $('doc-title').value = doc.title || defaults[state.app].title;
    const isTodo = state.app === 'todo';
    const isLists = state.app === 'lists';
    const isForms = state.app === 'forms';
    const isPlanner = state.app === 'planner';
    const isDatabase = state.app === 'database';
    const isWorkspace = state.app === 'loop';
    $('todo-wrap').hidden = !isTodo; $('lists-wrap').hidden = !isLists; $('forms-wrap').hidden = !isForms; $('planner-wrap').hidden = !isPlanner; $('database-wrap').hidden = !isDatabase; $('workspace-app-wrap').hidden = !isWorkspace;
    $('open-button').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('save-project').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('export-button').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace;
    $('pages-ribbon-utility-bar').hidden = state.app !== 'pages';
    $('pages-status-bar').hidden = state.app !== 'pages';
    $('pages-reusable-content-panel').hidden = state.app !== 'pages' || state.view !== 'workspace';
    $('pages-file-backstage').hidden = state.app !== 'pages' || !state.fileBackstageOpen;
    $('workspace').classList.toggle('pages-file-open', state.app === 'pages' && state.fileBackstageOpen);
    document.querySelector('.document-bar').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('ribbon-tabs').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('toolbar').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace;
    $('pages-editor-layout').hidden = state.app !== 'pages';
    editor.hidden = !['pages'].includes(state.app); sheetWrap.hidden = state.app !== 'sheets'; slideWrap.hidden = state.app !== 'slides'; notesWrap.hidden = !['notes'].includes(state.app);
    editor.innerHTML = state.app === 'pages' ? safeHtml(doc.html) : '';
    if (state.app === 'pages') applyPageLayout(); else editor.removeAttribute('style');
    refreshPagesOutline();
    renderPagesStylesManager();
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
    updatePagesStatusBar();
    $('workspace').classList.toggle('focus-mode', state.focusMode);
  }
  renderRecoveryBanner();
  renderPagesImportWarning();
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
    const plainChildren = node.nodeType === Node.ELEMENT_NODE && [...node.childNodes].every(child => child.nodeType === Node.TEXT_NODE);
    const simpleText = ['p', 'h1', 'h2', 'h3'].includes(tagName) && allowedAttributes && plainChildren;
    return { tagName, text: node.textContent || '', simpleText, ...(hasValidIndex ? { sourceParagraphIndex: Number(rawIndex) } : {}) };
  });
}
function collectDocxSourceProjection() {
  return projectDocxSourceNodes(getPagesSourceNodes());
}
async function bindPagesDocxSourceParagraphs(doc) {
  const layoutFingerprint = await fingerprintPagesDocxLayoutState(doc);
  if (!layoutFingerprint || !window.brightdesk.bindDocxSourceParagraphs) return false;
  const nodes = getPagesSourceNodes();
  const projection = projectDocxSourceNodes(nodes);
  const result = await window.brightdesk.bindDocxSourceParagraphs(doc.docxSourceId, projection);
  if (!result?.supported || !Array.isArray(result.bindings) || result.bindings.length !== nodes.length) {
    doc.importWarnings = normalisePagesImportWarnings([...normalisePagesImportWarnings(doc.importWarnings), result?.reason || 'This Word document cannot use safe text-only DOCX editing. Edited export will require the existing loss-warning confirmation.']);
    return false;
  }
  const bindingsAreValid = result.bindings.every((binding, index) =>
    binding?.sourceParagraphIndex === index && binding?.sourceRunIndex === 0 &&
    ['p', 'h1', 'h2', 'h3'].includes(binding.tagName));
  if (!bindingsAreValid) {
    doc.importWarnings = normalisePagesImportWarnings([...normalisePagesImportWarnings(doc.importWarnings), 'Pages could not verify the Word paragraph mapping. Edited DOCX export will require the existing loss-warning confirmation.']);
    return false;
  }
  nodes.forEach((node, index) => node.setAttribute('data-bd-docx-source-paragraph', String(index)));
  const boundHtml = serializePagesDocument();
  if (new TextEncoder().encode(boundHtml).byteLength > 10 * 1024 * 1024) {
    nodes.forEach(node => node.removeAttribute?.('data-bd-docx-source-paragraph'));
    doc.importWarnings = normalisePagesImportWarnings([...normalisePagesImportWarnings(doc.importWarnings), 'This Word document is too large for safe text-only source markers. Edited DOCX export will require the existing loss-warning confirmation.']);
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
      const runs=[];const run=(node,style={})=>{if(node.nodeType===Node.TEXT_NODE){if(node.textContent)runs.push({text:node.textContent,...style});}else if(node.nodeType===Node.ELEMENT_NODE){const next={...style,bold:style.bold||['b','strong'].includes(node.tagName.toLowerCase()),italic:style.italic||['i','em'].includes(node.tagName.toLowerCase()),underline:style.underline||node.tagName.toLowerCase()==='u'};node.childNodes.forEach(n=>run(n,next));}};
      el.childNodes.forEach(n=>run(n));const text=runs.map(r=>r.text).join('').trim();if(text)blocks.push({type:blockType,text,bold:runs.length>0&&runs.every(r=>r.bold),italic:runs.length>0&&runs.every(r=>r.italic),underline:runs.length>0&&runs.every(r=>r.underline)});
    } else el.childNodes.forEach(n=>walk(n,type));
  };
  editor.childNodes.forEach(n=>walk(n));return blocks;
}
function collectPagesCustomStyleExportWarnings(doc, html) {
  if (typeof html !== 'string') return [];
  const usedIds = [];
  const pattern = /data-pages-custom-style="(custom-[a-z0-9]+(?:-[a-z0-9]+)*)"/g;
  let match;
  while ((match = pattern.exec(html)) !== null) usedIds.push(match[1]);
  return pagesCustomStyles.getDocxExportWarnings(doc?.customStyles, usedIds);
}

function collectPagesCustomCharacterStyleExportWarnings(doc, html) {
  if (typeof html !== 'string') return [];
  const usedIds = [];
  const pattern = /data-pages-custom-character-style="(char-custom-[a-z0-9]+(?:-[a-z0-9]+)*)"/g;
  let match;
  while ((match = pattern.exec(html)) !== null) usedIds.push(match[1]);
  return pagesCustomCharacterStyles.getDocxExportWarnings(doc?.customCharacterStyles, usedIds);
}

async function exportPayload(){
  const doc=activeDoc(),title=$('doc-title').value||'Brightdesk file';doc.title=title;
  if(state.app==='pages'){
    const html=serializePagesDocument();
    const customStyleExportWarnings = [
      ...collectPagesCustomStyleExportWarnings(doc, html),
      ...collectPagesCustomCharacterStyleExportWarnings(doc, html)
    ];
    const sourceProjection = doc.docxSourceId && doc.docxSourceLayoutFingerprint && customStyleExportWarnings.length === 0
      ? collectDocxSourceProjection() : undefined;
    let docxSourceUnchanged=false;
    let docxSourceLayoutUnchanged=false;
    let docxProjection;
    if(doc.docxSourceId && doc.docxSourceFingerprint){
      try { docxSourceUnchanged=await fingerprintPagesDocxState({ ...doc, html })===doc.docxSourceFingerprint; }
      catch { docxSourceUnchanged=false; }
    }
    if(doc.docxSourceId && doc.docxSourceLayoutFingerprint){
      try {
        docxSourceLayoutUnchanged=await fingerprintPagesDocxLayoutState(doc)===doc.docxSourceLayoutFingerprint;
        if(docxSourceLayoutUnchanged && !docxSourceUnchanged) docxProjection=sourceProjection;
      } catch { docxSourceLayoutUnchanged=false; }
    }
    return {
      kind:'pages',title,html,blocks:collectDocxBlocks(),
      importWarnings:normalisePagesImportWarnings([...normalisePagesImportWarnings(doc.importWarnings), ...customStyleExportWarnings]),
      ...(doc.docxSourceId ? { docxSourceId:doc.docxSourceId, docxSourceUnchanged, docxSourceLayoutUnchanged, ...(docxProjection ? { docxProjection } : {}) } : {})
    };
  }
  if(state.app==='sheets')return {kind:'sheets',title,rows:doc.cells||[]};
  if(state.app==='slides')return {kind:'slides',title,slides:doc.slides||[]};
  return {kind:'notes',title,text:$('notes-editor').value||''};
}
async function exportCurrent(){try{const payload=await exportPayload();const result=await window.brightdesk.exportFile(payload);if(result?.canceled)return false;if(state.app==='pages')await clearPageRecoverySnapshot();setStatus(result?.preservedSourcePackage?'Original Word document preserved':result?.appliedDocxTextTransaction?'Word text edits saved; other Word content preserved':'Exported successfully');return true;}catch(error){alert(`Export failed: ${error.message}`);return false;}}
async function exportPdf(){try{const settings=pageLayout.normalizePageLayout(activeDoc().pageSettings||{});const result=await window.brightdesk.exportPdf({title:$('doc-title').value,pageSize:settings.size,landscape:settings.orientation==='landscape'});if(result?.canceled)return false;if(state.app==='pages')await clearPageRecoverySnapshot();setStatus('PDF exported');return true;}catch(error){alert(`PDF export failed: ${error.message}`);return false;}}
function importProject(data){
  if (launchAppId && data?.kind && data.kind !== launchAppId) throw new Error(`This Brightdesk ${appLabel(launchAppId)} installation opens ${appLabel(launchAppId)} files only.`);
  if(data?.docs && typeof data.docs === 'object'){
    state.docs={...clone(defaults),...data.docs};
    for (const id of Object.keys(configs)) if (!state.docs[id] || typeof state.docs[id] !== 'object') state.docs[id] = clone(defaults[id]);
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
    customStyles:pagesCustomStyles.normaliseCustomStyles(data.customStyles),
    customCharacterStyles:pagesCustomCharacterStyles.normaliseCustomCharacterStyles(data.customCharacterStyles),
    ...(typeof data.docxSourceId==='string' && /^[a-f0-9]{64}$/.test(data.docxSourceId) ? { docxSourceId:data.docxSourceId } : {})
  };
  if(kind==='sheets')state.docs.sheets={title:data.title||'Imported spreadsheet',cells:(data.cells||[]).map(row=>row.map(v=>String(v??'')))};
  if(kind==='slides')state.docs.slides={title:data.title||'Imported presentation',slides:data.slides||clone(defaults.slides.slides),current:0};
  if(kind==='notes')state.docs.notes={title:data.title||'Imported note',text:data.text||''};
  state.app=kind; state.ribbonTab='home';
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
async function importOpenedFile(data) {
  if (!data) return false;
  const freshDocxImport = data?.kind === 'pages' && typeof data.docxSourceId === 'string';
  stopPagesReadAloud(false);
  state.fileBackstageOpen = false;
  pagesFileReturnFocus = null;
  importProject(data);
  render();
  if (freshDocxImport && state.app === 'pages' && state.docs.pages.docxSourceId && !state.docs.pages.docxSourceFingerprint) {
    try { await bindPagesDocxSourceParagraphs(state.docs.pages); }
    catch (error) {
      state.docs.pages.importWarnings = normalisePagesImportWarnings([...normalisePagesImportWarnings(state.docs.pages.importWarnings), 'Pages could not establish a safe Word text-edit mapping. The original remains available while unchanged; edited DOCX export will require the loss-warning confirmation.']);
      console.warn('The DOCX source paragraph map could not be established.', error);
    }
    state.docs.pages.html = serializePagesDocument();
    let fingerprint = null;
    try { fingerprint = await fingerprintPagesDocxState(state.docs.pages); } catch {}
    if (fingerprint) state.docs.pages.docxSourceFingerprint = fingerprint;
    else {
      delete state.docs.pages.docxSourceId;
      delete state.docs.pages.docxSourceLayoutFingerprint;
      state.docs.pages.importWarnings.push('This runtime could not verify the original DOCX package against the current document. DOCX export will use conversion.');
    }
  }
  persist();
  renderPagesImportWarning();
  setStatus('File opened');
  return true;
}
async function openFile() {
  try {
    const data = await window.brightdesk.openFile();
    if (!data) return false;
    return await importOpenedFile(data);
  } catch (error) {
    alert(`Could not open file: ${error.message}`);
    return false;
  }
}
async function openRecentPagesDocument(id) {
  try {
    const data = await window.brightdesk.openRecentDocument(id);
    if (!data) throw new Error('This recent document is no longer available at its saved location.');
    return await importOpenedFile(data);
  } catch (error) {
    alert(`Could not open recent document: ${error.message}`);
    return false;
  }
}
async function saveProject(){
  try {
    const result = await window.brightdesk.saveProject({ title: $('doc-title').value, docs: state.docs });
    if (result?.canceled) return false;
    if (state.app === 'pages') await clearPageRecoverySnapshot();
    setStatus('Project saved');
    return true;
  } catch (error) {
    alert(`Could not save project: ${error.message}`);
    return false;
  }
}
function formatRecentDocumentDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return date.toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' });
}
async function renderPagesRecentDocuments() {
  const list = $('pages-recent-documents');
  if (!list) return;
  list.replaceChildren();
  const loading = document.createElement('p');
  loading.className = 'pages-recent-empty';
  loading.textContent = 'Loading recent documents…';
  list.append(loading);
  try {
    if (typeof window.brightdesk.listRecentDocuments !== 'function') {
      throw new Error('Recent document history is not available in this desktop session.');
    }
    const records = await window.brightdesk.listRecentDocuments();
    list.replaceChildren();
    if (!Array.isArray(records) || records.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'pages-recent-empty';
      empty.textContent = 'Documents you open will appear here. Your files stay in their original locations.';
      list.append(empty);
      $('pages-recent-clear').disabled = true;
      return;
    }
    $('pages-recent-clear').disabled = false;
    for (const record of records) {
      if (!record || typeof record.id !== 'string') continue;
      const entry = document.createElement('article');
      entry.className = 'pages-recent-entry';
      entry.setAttribute('role', 'listitem');

      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'pages-recent-open';
      open.dataset.pagesRecentAction = 'open';
      open.dataset.recentId = record.id;
      open.disabled = record.available !== true;
      open.setAttribute('aria-label', `Open ${String(record.displayName || 'recent document')}`);
      const name = document.createElement('strong');
      name.className = 'pages-recent-name';
      name.textContent = String(record.displayName || 'Untitled document').slice(0, 255);
      const details = document.createElement('span');
      details.className = 'pages-recent-details';
      details.textContent = `${String(record.fileType || 'FILE')} · ${formatRecentDocumentDate(record.openedAt)} · On this device`;
      open.append(name, details);
      entry.append(open);

      if (record.available !== true) {
        const unavailable = document.createElement('span');
        unavailable.className = 'pages-recent-unavailable';
        unavailable.textContent = 'File not found';
        entry.append(unavailable);
      }

      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'pages-recent-action';
      pin.dataset.pagesRecentAction = 'pin';
      pin.dataset.recentId = record.id;
      pin.textContent = record.pinned === true ? 'Unpin' : 'Pin';
      pin.setAttribute('aria-label', `${record.pinned === true ? 'Unpin' : 'Pin'} ${String(record.displayName || 'recent document')}`);
      entry.append(pin);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'pages-recent-action';
      remove.dataset.pagesRecentAction = 'remove';
      remove.dataset.recentId = record.id;
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove ${String(record.displayName || 'recent document')} from the list`);
      entry.append(remove);
      list.append(entry);
    }
    if (!list.children.length) {
      const empty = document.createElement('p');
      empty.className = 'pages-recent-empty';
      empty.textContent = 'Documents you open will appear here.';
      list.append(empty);
    }
  } catch {
    list.replaceChildren();
    const unavailable = document.createElement('p');
    unavailable.className = 'pages-recent-empty';
    unavailable.textContent = 'Recent documents could not be loaded. Your original files have not been changed.';
    list.append(unavailable);
    $('pages-recent-clear').disabled = true;
  }
}
async function showPagesStartBackstage() {
  if (!state.fileBackstageOpen) {
    openPagesBackstage();
    return;
  }
  $('pages-file-content').hidden = false;
  $('pages-print-panel').hidden = true;
  $('pages-options-panel').hidden = true;
  document.querySelectorAll('[data-pages-file-action]').forEach(button => {
    if (button.dataset.pagesFileAction === 'start') button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  renderPagesFileDetails();
  await renderPagesRecentDocuments();
}
function renderPagesFileDetails() {
  const doc = state.docs.pages || defaults.pages;
  $('pages-file-title').textContent = String(doc.title || defaults.pages.title);
  $('pages-file-word-count').textContent = String((editor.innerText.trim().match(/\S+/g) || []).length);
  const pageCount = editor.querySelectorAll('.pages-document-page').length;
  $('pages-file-page-count').textContent = pageCount ? String(pageCount) : 'Not available';
}
function openPagesBackstage() {
  if (state.app !== 'pages') return;
  const active = document.activeElement;
  pagesFileReturnFocus = active && active !== $('pages-file-back') && !active.closest?.('#pages-file-backstage') ? active : $('pages-file-button');
  activeDoc().html = serializePagesDocument();
  activeDoc().title = $('doc-title').value;
  persist();
  state.fileBackstageOpen = true;
  renderPagesFileDetails();
  $('pages-file-content').hidden = false;
  $('pages-print-panel').hidden = true;
  $('pages-options-panel').hidden = true;
  document.querySelectorAll('[data-pages-file-action]').forEach(button => {
    if (button.dataset.pagesFileAction === 'start') button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $('pages-file-backstage').hidden = false;
  $('workspace').classList.add('pages-file-open');
  void renderPagesRecentDocuments();
  $('pages-file-back').focus();
}
function closePagesBackstage() {
  state.fileBackstageOpen = false;
  $('pages-file-backstage').hidden = true;
  $('pages-file-content').hidden = false;
  $('pages-print-panel').hidden = true;
  $('pages-options-panel').hidden = true;
  $('workspace').classList.remove('pages-file-open');
  const target = pagesFileReturnFocus;
  pagesFileReturnFocus = null;
  if (target?.isConnected && !target.closest('[hidden]')) target.focus();
  else $('pages-file-button').focus();
}
function renderPagesPrintPreview() {
  const preview = $('pages-print-preview');
  if (!preview) return 0;
  const sourcePages = [...editor.querySelectorAll('.pages-document-page[data-page-number]')];
  const pages = sourcePages.length ? sourcePages : [editor];
  preview.replaceChildren();
  pages.forEach((source, index) => {
    const card = document.createElement('div');
    card.className = 'pages-print-preview-page';
    card.setAttribute('role', 'img');
    card.setAttribute('aria-label', `Page ${index + 1} preview`);
    const page = source.cloneNode(true);
    page.className = 'pages-print-preview-document';
    page.removeAttribute('data-page-number');
    page.removeAttribute('role');
    page.removeAttribute('aria-label');
    page.style.cssText = 'box-sizing:border-box;width:100%;height:148px;min-height:148px;max-height:148px;margin:0;padding:8px;border:0;box-shadow:none;overflow:hidden;position:relative;font-size:5px;line-height:1.2;pointer-events:none;';
    page.querySelectorAll('[contenteditable]').forEach(node => node.removeAttribute('contenteditable'));
    card.append(page);
    preview.append(card);
  });
  $('pages-print-page-count').textContent = `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`;
  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  $('pages-print-layout-summary').textContent = `${settings.size} · ${settings.orientation === 'landscape' ? 'Landscape' : 'Portrait'}`;
  return pages.length;
}
function setPagesPrintSelectOptions(select, allowedValues) {
  if (!select || !Array.isArray(allowedValues)) return;
  const allowed = new Set(allowedValues.map(String));
  for (const option of select.options) option.hidden = !allowed.has(option.value);
  if (!allowed.has(select.value)) {
    const replacement = [...select.options].find(option => allowed.has(option.value));
    if (replacement) select.value = replacement.value;
  }
}

function applyPagesPrintCapabilityControls() {
  const printer = pagesPrintPrinters.find(item => item.name === $('pages-print-printer')?.value);
  const capabilities = printer?.capabilities || {};
  const notes = [];
  const blockers = [];
  const colour = $('pages-print-colour');
  const duplex = $('pages-print-duplex');
  const pagesPerSheet = $('pages-print-pages-per-sheet');
  const copies = $('pages-print-copies');
  const collate = $('pages-print-collate');
  const printButton = $('pages-print-submit');
  const note = $('pages-print-capability-note');
  if (!printer) {
    printButton.disabled = true;
    note.textContent = 'Choose an installed printer to check its supported options.';
    return;
  }

  const colourStatus = capabilities.colour?.status || 'unknown';
  if (colourStatus === 'supported') {
    colour.disabled = false;
    for (const option of colour.options) option.hidden = false;
  } else {
    colour.value = 'grayscale';
    colour.disabled = true;
    notes.push(colourStatus === 'unsupported' ? 'Colour is not supported; grayscale will be used.' : 'Colour support cannot be confirmed; grayscale will be used for direct printing.');
  }

  const duplexStatus = capabilities.duplex?.status || 'unknown';
  if (duplexStatus === 'supported' && Array.isArray(capabilities.duplex.modes)) {
    duplex.disabled = false;
    setPagesPrintSelectOptions(duplex, capabilities.duplex.modes);
  } else {
    duplex.value = 'simplex';
    duplex.disabled = true;
    notes.push(duplexStatus === 'unsupported' ? 'Two-sided printing is not supported; single-sided printing will be used.' : 'Two-sided printing support cannot be confirmed; single-sided printing will be used.');
  }

  const sheetStatus = capabilities.pagesPerSheet?.status || 'unknown';
  if (sheetStatus === 'supported' && Array.isArray(capabilities.pagesPerSheet.values)) {
    pagesPerSheet.disabled = false;
    setPagesPrintSelectOptions(pagesPerSheet, capabilities.pagesPerSheet.values);
  } else {
    pagesPerSheet.value = '1';
    pagesPerSheet.disabled = true;
    notes.push(sheetStatus === 'unsupported' ? 'Multiple pages per sheet are not supported; one page per sheet will be used.' : 'Pages-per-sheet support cannot be confirmed; one page per sheet will be used.');
  }

  const copiesStatus = capabilities.copies?.status || 'unknown';
  if (copiesStatus === 'supported') {
    copies.min = String(capabilities.copies.minimum);
    copies.max = String(capabilities.copies.maximum);
    const current = Number(copies.value);
    if (!Number.isInteger(current) || current < capabilities.copies.minimum || current > capabilities.copies.maximum) {
      copies.value = String(capabilities.copies.minimum);
    }
    copies.disabled = false;
  } else {
    copies.min = '1';
    copies.max = '1';
    copies.value = '1';
    copies.disabled = true;
    notes.push(copiesStatus === 'unsupported' ? 'Multiple copies are not supported; one copy will be used.' : 'Copy limits cannot be confirmed; one copy will be used for direct printing.');
  }

  const collateStatus = capabilities.collation?.status || 'unknown';
  if (collateStatus === 'supported') {
    collate.disabled = false;
  } else {
    collate.checked = false;
    collate.disabled = true;
    notes.push(collateStatus === 'unsupported' ? 'Collating is not supported.' : 'Collating support cannot be confirmed; it is turned off for direct printing.');
  }

  const pageSettings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  const pageSize = pageSettings.size;
  if (!(capabilities.paperSizes?.status === 'supported' && capabilities.paperSizes.values?.includes(pageSize))) {
    blockers.push('paper size');
  }
  const orientation = pageSettings.orientation === 'landscape' ? 'landscape' : 'portrait';
  if (!(capabilities.orientation?.status === 'supported' && capabilities.orientation.values?.includes(orientation))) {
    blockers.push('page orientation');
  }
  const rangeValue = $('pages-print-range').value.trim();
  if (rangeValue && capabilities.pageRanges?.status !== 'supported') blockers.push('custom page ranges');

  if (blockers.length) {
    printButton.disabled = true;
    notes.push(`Direct printing cannot confirm ${blockers.join(' and ')}. Use More printer options to choose these settings in the operating system's print dialog.`);
  } else {
    printButton.disabled = false;
  }
  note.textContent = notes.length
    ? notes.join(' ')
    : 'This printer reports support for the selected direct-print options.';
}
function setPagesPrintStatus(message, isError = false) {
  const status = $('pages-print-status');
  if (!status) return;
  status.textContent = message;
  status.dataset.state = isError ? 'error' : 'normal';
}
async function refreshPagesPrinters() {
  const select = $('pages-print-printer');
  if (!select) return;
  const previous = select.value;
  pagesPrintPrinters = [];
  select.replaceChildren(new Option('Finding installed printers…', ''));
  applyPagesPrintCapabilityControls();
  setPagesPrintStatus('Finding installed printers on this device…');
  try {
    if (typeof window.brightdesk.listPrinters !== 'function') {
      throw new Error('Printer access is not available in this desktop session.');
    }
    const printers = await window.brightdesk.listPrinters();
    if (!Array.isArray(printers)) throw new Error('The printer list could not be read.');
    pagesPrintPrinters = printers;
    select.replaceChildren();
    if (!printers.length) {
      select.add(new Option('No printers found', ''));
      applyPagesPrintCapabilityControls();
      setPagesPrintStatus('No installed printers were found. Connect a printer or use More printer options.', true);
      return;
    }
    for (const printer of printers) {
      if (!printer || typeof printer.name !== 'string' || !printer.name) continue;
      select.add(new Option(String(printer.displayName || printer.name), printer.name));
    }
    const preferred = printers.find(printer => printer.name === previous)
      || printers.find(printer => printer.isDefault === true)
      || printers.find(printer => typeof printer.name === 'string' && printer.name);
    if (preferred?.name) select.value = preferred.name;
    applyPagesPrintCapabilityControls();
    setPagesPrintStatus(`${select.options.length} installed ${select.options.length === 1 ? 'printer is' : 'printers are'} available.`);
  } catch (error) {
    pagesPrintPrinters = [];
    select.replaceChildren(new Option('Printer list unavailable', ''));
    applyPagesPrintCapabilityControls();
    setPagesPrintStatus(error?.message || 'Installed printers could not be loaded.', true);
  }
}
function openPagesPrintBackstage() {
  if (state.app !== 'pages') return;
  if (!state.fileBackstageOpen) openPagesBackstage();
  activeDoc().html = serializePagesDocument();
  activeDoc().title = $('doc-title').value;
  persist();
  paginatePagesDocument();
  renderPagesPrintPreview();
  $('pages-file-content').hidden = true;
  $('pages-print-panel').hidden = false;
  $('pages-options-panel').hidden = true;
  $('pages-file-backstage').hidden = false;
  document.querySelectorAll('[data-pages-file-action]').forEach(button => {
    if (button.dataset.pagesFileAction === 'print') button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $('workspace').classList.add('pages-file-open');
  void refreshPagesPrinters();
  $('pages-print-printer').focus();
}
async function submitPagesPrint(useSystemDialog = false) {
  if (state.app !== 'pages') return false;
  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  const pageCount = Math.max(1, paginatePagesDocument());
  const payload = {
    pageCount,
    pageSize: settings.size,
    landscape: settings.orientation === 'landscape',
    printBackground: $('pages-print-background').checked
  };
  if (!useSystemDialog) {
    payload.color = $('pages-print-colour').value === 'colour';
    payload.deviceName = $('pages-print-printer').value;
    payload.copies = Number($('pages-print-copies').value);
    payload.pageRange = $('pages-print-range').value;
    payload.duplexMode = $('pages-print-duplex').value;
    payload.pagesPerSheet = Number($('pages-print-pages-per-sheet').value);
    payload.collate = $('pages-print-collate').checked;
    if (!payload.deviceName) {
      setPagesPrintStatus('Choose an installed printer before printing.', true);
      $('pages-print-printer').focus();
      return false;
    }
  }
  activeDoc().html = serializePagesDocument();
  persist();
  setStatus(useSystemDialog ? 'Opening system printer options…' : 'Sending document to printer…');
  closePagesBackstage();
  try {
    const result = useSystemDialog
      ? await window.brightdesk.openSystemPrintDialog(payload)
      : await window.brightdesk.printDocument(payload);
    if (result?.success === true) {
      setStatus(useSystemDialog ? 'Print job sent using the system printer options.' : 'Print job sent to the selected printer.');
      return true;
    }
    const message = String(result?.failureReason || 'The print job could not be completed.').slice(0, 300);
    openPagesPrintBackstage();
    setPagesPrintStatus(message, true);
    setStatus('Printing was not completed. Check the Print settings.');
    return false;
  } catch (error) {
    openPagesPrintBackstage();
    setPagesPrintStatus(error?.message || 'The print job could not be completed.', true);
    setStatus('Printing was not completed. Check the Print settings.');
    return false;
  }
}
async function executePagesFileAction(action) {
  switch (action) {
    case 'start':
      await showPagesStartBackstage();
      return true;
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
      state.fileBackstageOpen = false;
      state.ribbonTab = 'home';
      persist();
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
      openPagesPrintBackstage();
      return true;
    case 'options':
      openPagesOptionsBackstage();
      return true;
    default:
      return false;
  }
}
function setApp(app){if((launchAppId && app !== launchAppId) || !(configs[app] || genericConfigs[app]) || !installedApp(app))return;if(state.app==='pages'&&app!=='pages')stopPagesReadAloud(false);state.fileBackstageOpen=false;pagesFileReturnFocus=null;state.app=app;state.view='workspace';state.ribbonTab='home';render();persist();}

document.querySelectorAll('.nav[data-app]').forEach(btn=>btn.addEventListener('click',()=>setApp(btn.dataset.app)));
$('manage-apps').addEventListener('click',()=>{if (launchAppId) return; state.view='manager';render();});
$('manage-languages').addEventListener('click',openLanguageManager);
$('display-language').addEventListener('change',event=>changeDisplayLanguage(event.target.value));
$('proofing-language').addEventListener('change',event=>changeProofingLanguage(event.target.value));
$('dictionary-search').addEventListener('input',renderAvailableDictionaryCatalogue);
$('proofing-dictionary').addEventListener('change',event=>{state.selectedDictionary=event.target.value;localStorage.setItem('brightdesk-selected-dictionary',state.selectedDictionary);renderToolbar();});
$('check-current-document').addEventListener('click',checkCurrentDocumentSpelling);
$('back-to-apps').addEventListener('click',()=>{state.view=state.setupComplete?'workspace':'manager';render();});
$('finish-app-setup').addEventListener('click',()=>{if(state.setupComplete){state.view='workspace';render();}else completeAppSetup();});
$('doc-title').addEventListener('change',()=>{activeDoc().title=$('doc-title').value;persist();});
editor.addEventListener('mouseup', () => { if (pagesFormatPainterActive) applyPagesFormatPainter(); });
editor.addEventListener('keyup', event => {
  if (pagesFormatPainterActive && !['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) applyPagesFormatPainter();
});
document.addEventListener('keydown', event => { if (pagesFormatPainterActive && event.key === 'Escape') stopPagesFormatPainter(); });
editor.addEventListener('blur', rememberPagesEditorSelection);
editor.addEventListener('input',()=>{if(state.app==='pages'){activeDoc().html=serializePagesDocument();schedulePagesPagination();updatePagesStatusBar();}else{activeDoc().html=editor.innerHTML;}persist();refreshPagesOutline();if(!$('pages-find-panel').hidden)refreshPagesFindStatus();});
$('pages-outline-search').addEventListener('input', refreshPagesOutline);
document.querySelector('#pages-styles-search')?.addEventListener('pointerdown', rememberPagesEditorSelection);
document.querySelector('#pages-styles-search')?.addEventListener('focus', rememberPagesEditorSelection);
document.querySelector('#pages-styles-search')?.addEventListener('input', renderPagesStylesManager);
$('pages-custom-style-form')?.addEventListener('submit', savePagesCustomStyle);
$('pages-character-style-form')?.addEventListener('submit', savePagesCustomCharacterStyle);
$('pages-custom-style-create-from-selection')?.addEventListener('pointerdown', rememberPagesEditorSelection);
$('pages-custom-style-create-from-selection')?.addEventListener('click', createPagesCustomStyleFromSelection);
$('pages-custom-style-cancel')?.addEventListener('click', () => {
  pagesEditingCustomStyleId = null;
  $('pages-custom-style-form').reset();
  $('pages-custom-style-status').textContent = 'Edit cancelled.';
  renderPagesCustomStylesManager();
});
$('pages-character-style-cancel')?.addEventListener('click', () => {
  pagesEditingCustomCharacterStyleId = null;
  $('pages-character-style-form').reset();
  $('pages-character-style-status').textContent = 'Edit cancelled.';
  renderPagesCustomCharacterStylesManager();
});
document.addEventListener('selectionchange', () => {
  if ($('pages-styles-manager')?.open) renderPagesStylesManager();
});
document.addEventListener('selectionchange', updatePagesStatusBar);
document.querySelectorAll('[data-pages-zoom]').forEach(button => {
  button.addEventListener('click', () => {
    if (button.dataset.pagesZoom === 'reset') {
      state.editorZoom = 100;
      applyEditorZoom();
      return;
    }
    changeEditorZoom(Number(button.dataset.pagesZoom));
  });
});
$('pages-status-zoom-slider').addEventListener('input', event => {
  state.editorZoom = Math.max(70, Math.min(160, Number(event.target.value) || 100));
  applyEditorZoom();
});
document.querySelector('.pages-editor-column')?.addEventListener('scroll', schedulePagesStatusBarUpdate, { passive: true });
window.addEventListener('resize', schedulePagesStatusBarUpdate);
function executePagesKeyboardCommand(commandId, event) {
  const editorHasFocus = event.target === editor || editor.contains(event.target);
  switch (commandId) {
    case 'save':
      return executePagesQuickCommand('save');
    case 'new-document':
      void executePagesFileAction('new');
      return true;
    case 'open-document':
      closePagesBackstage();
      void openFile();
      return true;
    case 'print':
      void executePagesFileAction('print');
      return true;
    case 'open-file-backstage':
      openPagesBackstage();
      return true;
    case 'open-command-search':
      rememberPagesEditorSelection();
      $('pages-command-search').focus();
      $('pages-command-search').select();
      return true;
    case 'find':
      openPagesFindPanel(false);
      return true;
    case 'replace':
      openPagesFindPanel(true);
      return true;
    case 'toggle-ribbon':
      togglePagesRibbon();
      return true;
    case 'bold':
    case 'italic':
    case 'underline':
      if (!editorHasFocus) return false;
      editor.focus();
      document.execCommand(commandId);
      finishPagesFormattingChange();
      return true;
    case 'undo':
    case 'redo':
      if (!editorHasFocus) return false;
      return executePagesQuickCommand(commandId);
    case 'insert-page-break':
      if (!editorHasFocus) return false;
      insertPagesPageBreak();
      return true;
    default:
      return false;
  }
}
document.addEventListener('keydown', event => {
  if (state.app !== 'pages') return;
  if (state.fileBackstageOpen && event.key === 'Escape') {
    event.preventDefault();
    closePagesBackstage();
    return;
  }
  const commandId = pagesKeyboardShortcuts.resolveShortcutCommand(
    pagesShortcutSettings, event, pagesShortcutPlatform
  );
  if (!commandId) return;
  if (executePagesKeyboardCommand(commandId, event)) event.preventDefault();
});
$('pages-command-search').addEventListener('pointerdown', rememberPagesEditorSelection);
$('pages-command-search').addEventListener('focus', rememberPagesEditorSelection);
$('pages-command-search').addEventListener('input', event => renderPagesCommandResults(event.target.value));
$('pages-command-search').addEventListener('keydown', event => {
  if (event.key === 'ArrowDown' && pagesCommandMatches.length) {
    event.preventDefault();
    setPagesCommandActiveIndex(pagesCommandActiveIndex + 1);
  } else if (event.key === 'ArrowUp' && pagesCommandMatches.length) {
    event.preventDefault();
    setPagesCommandActiveIndex(pagesCommandActiveIndex - 1);
  } else if (event.key === 'Enter' && pagesCommandMatches.length) {
    event.preventDefault();
    const selected = pagesCommandMatches[Math.max(0, pagesCommandActiveIndex)];
    if (selected) executePagesCommand(selected.id);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    closePagesCommandSearch(true);
  }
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
      importWarnings:normalisePagesImportWarnings(record.importWarnings),
      customStyles:pagesCustomStyles.normaliseCustomStyles(record.customStyles),
      customCharacterStyles:pagesCustomCharacterStyles.normaliseCustomCharacterStyles(record.customCharacterStyles),
      ...(record.docxSourceId && record.docxSourceFingerprint ? {
        docxSourceId:record.docxSourceId,
        docxSourceFingerprint:record.docxSourceFingerprint,
        ...(record.docxSourceLayoutFingerprint ? { docxSourceLayoutFingerprint:record.docxSourceLayoutFingerprint } : {})
      } : {})
    };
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
function applyPagesRibbonChanges() {
  if (!pagesRibbonPendingSettings) return false;
  const validation = pagesRibbonCustomisation.validateSettings(pagesRibbonPendingSettings);
  if (!validation.ok) {
    setPagesRibbonStatus('Ribbon changes were not applied: ' + validation.errors.join(' '));
    return false;
  }
  if (!persistPagesRibbonSettings(validation.settings)) return false;
  pagesRibbonPendingSettings = clonePagesRibbonSettings(pagesRibbonSettings);
  const visibleTabs = pagesRibbonCustomisation.getVisibleTabs(pagesRibbonSettings);
  if (!visibleTabs.includes(state.ribbonTab)) state.ribbonTab = 'home';
  renderToolbar();
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Ribbon changes applied and saved on this device.');
  return true;
}
function cancelPagesRibbonChanges() {
  if (pagesRibbonDraftIsDirty() && !confirm('Discard your unapplied ribbon changes?')) return false;
  pagesRibbonPendingSettings = clonePagesRibbonSettings(pagesRibbonSettings);
  pagesRibbonSelectedTabId = pagesRibbonCustomisation.getVisibleTabs(pagesRibbonPendingSettings).includes(state.ribbonTab)
    ? state.ribbonTab : 'home';
  pagesRibbonSelectedGroupId = null;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Unapplied ribbon changes were cancelled.');
  return true;
}
function resetPagesRibbonChanges() {
  if (!confirm('Reset the ribbon to the original Brightdesk Pages layout? This removes custom tabs and groups.')) return false;
  pagesRibbonPendingSettings = pagesRibbonCustomisation.getDefaultSettings();
  pagesRibbonSelectedTabId = 'home';
  pagesRibbonSelectedGroupId = null;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Brightdesk default ribbon is ready to preview. Choose Apply changes to save it.');
  return true;
}
function addPagesRibbonCustomTab() {
  const name = prompt('Name for the new ribbon tab', 'My commands');
  if (name === null) return false;
  const result = pagesRibbonCustomisation.createCustomTab(pagesRibbonPendingSettings, name);
  if (!result.ok) {
    setPagesRibbonStatus(result.reason === 'limit' ? 'You have reached the limit of 10 custom ribbon tabs.' : 'Choose a unique tab name with up to 40 characters.');
    return false;
  }
  pagesRibbonPendingSettings = result.settings;
  pagesRibbonSelectedTabId = result.tabId;
  pagesRibbonSelectedGroupId = null;
  renderPagesRibbonEditor();
  $('pages-ribbon-tab-name').focus();
  setPagesRibbonStatus('Custom tab created. Add a group, then choose commands.');
  return true;
}
function renamePagesRibbonCustomTab() {
  const result = pagesRibbonCustomisation.renameCustomTab(
    pagesRibbonPendingSettings, pagesRibbonSelectedTabId, $('pages-ribbon-tab-name').value
  );
  if (!result.ok) {
    setPagesRibbonStatus(result.reason === 'duplicate-label' ? 'Another ribbon tab already uses that name.' : 'Choose a tab name with up to 40 characters.');
    return false;
  }
  pagesRibbonPendingSettings = result.settings;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Custom tab renamed.');
  return true;
}
function removePagesRibbonCustomTab() {
  const tab = pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId);
  if (!tab || tab.builtIn) return false;
  if (!confirm('Remove the custom tab "' + tab.label + '" and all its groups?')) return false;
  const result = pagesRibbonCustomisation.removeCustomTab(pagesRibbonPendingSettings, tab.id);
  if (!result.ok) return false;
  pagesRibbonPendingSettings = result.settings;
  pagesRibbonSelectedTabId = 'home';
  pagesRibbonSelectedGroupId = null;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Custom tab removed from the preview.');
  return true;
}
function createPagesRibbonCustomGroup() {
  const tab = pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId);
  if (!tab || tab.builtIn) return false;
  const name = prompt('Name for the new ribbon group', 'My group');
  if (name === null) return false;
  const result = pagesRibbonCustomisation.createCustomGroup(pagesRibbonPendingSettings, tab.id, name);
  if (!result.ok) {
    setPagesRibbonStatus(result.reason === 'limit' ? 'This tab has reached the limit of 12 groups.' : 'Choose a unique group name with up to 40 characters.');
    return false;
  }
  pagesRibbonPendingSettings = result.settings;
  pagesRibbonSelectedGroupId = result.groupId;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Custom group created. Select commands on the left to add them.');
  return true;
}
function renamePagesRibbonCustomGroup() {
  const result = pagesRibbonCustomisation.renameCustomGroup(
    pagesRibbonPendingSettings, pagesRibbonSelectedTabId, pagesRibbonSelectedGroupId, $('pages-ribbon-group-name').value
  );
  if (!result.ok) {
    setPagesRibbonStatus(result.reason === 'duplicate-label' ? 'Another group in this tab already uses that name.' : 'Choose a group name with up to 40 characters.');
    return false;
  }
  pagesRibbonPendingSettings = result.settings;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Custom group renamed.');
  return true;
}
function removePagesRibbonCustomGroup() {
  const tab = pagesRibbonCustomisation.getTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId);
  const group = tab?.groups?.find(item => item.id === pagesRibbonSelectedGroupId);
  if (!group || !confirm('Remove the group "' + group.label + '" and its ribbon commands?')) return false;
  const result = pagesRibbonCustomisation.removeCustomGroup(pagesRibbonPendingSettings, tab.id, group.id);
  if (!result.ok) return false;
  pagesRibbonPendingSettings = result.settings;
  pagesRibbonSelectedGroupId = null;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Custom group removed from the preview.');
  return true;
}
function addPagesRibbonCommandToGroup() {
  const result = pagesRibbonCustomisation.addCommandToGroup(
    pagesRibbonPendingSettings, pagesRibbonSelectedTabId, pagesRibbonSelectedGroupId, pagesRibbonSelectedCommandId
  );
  if (!result.ok) {
    setPagesRibbonStatus(result.reason === 'duplicate-command' ? 'That command is already in this group.' : 'Choose a custom group and supported command.');
    return false;
  }
  pagesRibbonPendingSettings = result.settings;
  renderPagesRibbonEditor();
  setPagesRibbonStatus('Command added to the selected custom group.');
  return true;
}
document.querySelectorAll('[data-pages-options-view]').forEach(button => {
  button.addEventListener('click', () => showPagesOptionsView(button.dataset.pagesOptionsView));
  button.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    showPagesOptionsView(button.dataset.pagesOptionsView === 'keyboard' ? 'ribbon' : 'keyboard');
    (pagesOptionsView === 'ribbon' ? $('pages-options-ribbon-tab') : $('pages-options-keyboard-tab')).focus();
  });
});
$('pages-ribbon-tab-select').addEventListener('change', event => {
  pagesRibbonSelectedTabId = event.target.value;
  pagesRibbonSelectedGroupId = null;
  renderPagesRibbonEditor();
});
$('pages-ribbon-tab-visible').addEventListener('change', event => {
  const result = pagesRibbonCustomisation.setTabVisibility(pagesRibbonPendingSettings, pagesRibbonSelectedTabId, event.target.checked);
  if (!result.ok) {
    setPagesRibbonStatus('The Home tab must remain visible.');
    renderPagesRibbonEditor();
    return;
  }
  pagesRibbonPendingSettings = result.settings;
  if (!event.target.checked && pagesRibbonSelectedTabId === state.ribbonTab) state.ribbonTab = 'home';
  renderPagesRibbonEditor();
});
$('pages-ribbon-tab-up').addEventListener('click', () => {
  pagesRibbonPendingSettings = pagesRibbonCustomisation.moveTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId, -1);
  renderPagesRibbonEditor();
});
$('pages-ribbon-tab-down').addEventListener('click', () => {
  pagesRibbonPendingSettings = pagesRibbonCustomisation.moveTab(pagesRibbonPendingSettings, pagesRibbonSelectedTabId, 1);
  renderPagesRibbonEditor();
});
$('pages-ribbon-create-tab').addEventListener('click', addPagesRibbonCustomTab);
$('pages-ribbon-rename-tab').addEventListener('click', renamePagesRibbonCustomTab);
$('pages-ribbon-remove-tab').addEventListener('click', removePagesRibbonCustomTab);
$('pages-ribbon-group-select').addEventListener('change', event => {
  pagesRibbonSelectedGroupId = event.target.value || null;
  renderPagesRibbonEditor();
});
$('pages-ribbon-create-group').addEventListener('click', createPagesRibbonCustomGroup);
$('pages-ribbon-rename-group').addEventListener('click', renamePagesRibbonCustomGroup);
$('pages-ribbon-remove-group').addEventListener('click', removePagesRibbonCustomGroup);
$('pages-ribbon-group-up').addEventListener('click', () => {
  pagesRibbonPendingSettings = pagesRibbonCustomisation.moveGroup(pagesRibbonPendingSettings, pagesRibbonSelectedTabId, pagesRibbonSelectedGroupId, -1);
  renderPagesRibbonEditor();
});
$('pages-ribbon-group-down').addEventListener('click', () => {
  pagesRibbonPendingSettings = pagesRibbonCustomisation.moveGroup(pagesRibbonPendingSettings, pagesRibbonSelectedTabId, pagesRibbonSelectedGroupId, 1);
  renderPagesRibbonEditor();
});
$('pages-ribbon-command-search').addEventListener('input', () => renderPagesRibbonCommandCatalogue());
$('pages-ribbon-command-catalogue').addEventListener('change', event => {
  pagesRibbonSelectedCommandId = event.target.value;
  renderPagesRibbonCommandDetails();
});
$('pages-ribbon-add-command').addEventListener('click', addPagesRibbonCommandToGroup);
$('pages-ribbon-apply').addEventListener('click', applyPagesRibbonChanges);
$('pages-ribbon-cancel').addEventListener('click', cancelPagesRibbonChanges);
$('pages-ribbon-reset').addEventListener('click', resetPagesRibbonChanges);
$('pages-ribbon-export').addEventListener('click', exportPagesRibbonSettings);
$('pages-ribbon-import-button').addEventListener('click', () => $('pages-ribbon-import-file').click());
$('pages-ribbon-import-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  try {
    await importPagesRibbonSettings(file);
  } finally {
    event.target.value = '';
  }
});
$('pages-shortcut-search').addEventListener('input', () => renderPagesShortcutCommandList());
$('pages-shortcut-command').addEventListener('change', event => {
  pagesShortcutSelectedCommand = event.target.value;
  pagesShortcutPending = null;
  renderPagesShortcutCommandDetails();
  $('pages-shortcut-capture-status').textContent = 'Choose Record new shortcut, then press the key combination you want.';
});
$('pages-shortcut-capture').addEventListener('click', () => {
  if (pagesShortcutCapturing) {
    pagesShortcutPending = null;
    endPagesShortcutCapture('Shortcut recording cancelled.');
  } else {
    beginPagesShortcutCapture();
  }
});
$('pages-shortcut-capture').addEventListener('keydown', event => {
  if (!pagesShortcutCapturing) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === 'Escape' || event.code === 'Escape') {
    pagesShortcutPending = null;
    endPagesShortcutCapture('Shortcut recording cancelled.');
    return;
  }
  const shortcut = pagesKeyboardShortcuts.getShortcutFromEvent(event, pagesShortcutPlatform);
  if (!shortcut) {
    $('pages-shortcut-capture-status').textContent = 'That key is not supported alone. Use Ctrl, Command, Alt or Option with another key. Ctrl+Alt combinations are avoided for international AltGr input.';
    return;
  }
  pagesShortcutPending = shortcut;
  endPagesShortcutCapture('Recorded ' + pagesKeyboardShortcuts.formatShortcut(shortcut, pagesShortcutPlatform) + '. Choose Assign shortcut to save it.');
});
$('pages-shortcut-capture').addEventListener('blur', () => {
  if (pagesShortcutCapturing) {
    pagesShortcutPending = null;
    endPagesShortcutCapture('Shortcut recording cancelled.');
  }
});
$('pages-shortcut-assign').addEventListener('click', assignPagesShortcut);
$('pages-shortcut-remove').addEventListener('click', removePagesShortcut);
$('pages-shortcut-reset-command').addEventListener('click', resetPagesShortcutCommand);
$('pages-shortcut-reset-all').addEventListener('click', resetAllPagesShortcuts);
$('pages-shortcut-export').addEventListener('click', exportPagesShortcutSettings);
$('pages-shortcut-import-button').addEventListener('click', () => $('pages-shortcut-import-file').click());
$('pages-shortcut-import-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  try {
    await importPagesShortcutSettings(file);
  } finally {
    event.target.value = '';
  }
});
$('pages-reusable-content-close').addEventListener('click', closePagesReusableContentPanel);
$('pages-reusable-content-search').addEventListener('input', renderPagesReusableContentGallery);
$('pages-reusable-content-category').addEventListener('change', renderPagesReusableContentGallery);
$('pages-reusable-content-save').addEventListener('pointerdown', rememberPagesEditorSelection);
$('pages-reusable-content-save').addEventListener('click', () => savePagesSelectionAsReusableContent(false));
$('pages-reusable-content-update').addEventListener('pointerdown', rememberPagesEditorSelection);
$('pages-reusable-content-update').addEventListener('click', () => savePagesSelectionAsReusableContent(true));
$('pages-reusable-content-rename').addEventListener('click', renamePagesReusableContent);
$('pages-reusable-content-insert').addEventListener('pointerdown', rememberPagesEditorSelection);
$('pages-reusable-content-insert').addEventListener('click', insertPagesReusableContent);
$('pages-reusable-content-delete').addEventListener('click', deletePagesReusableContent);
$('pages-reusable-content-export').addEventListener('click', exportPagesReusableContent);
$('pages-reusable-content-import-button').addEventListener('click', () => $('pages-reusable-content-import-file').click());
$('pages-reusable-content-import-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  try {
    await importPagesReusableContent(file);
  } finally {
    event.target.value = '';
  }
});
$('pages-file-button').addEventListener('click', openPagesBackstage);
$('pages-file-back').addEventListener('click', closePagesBackstage);
document.querySelectorAll('[data-pages-file-action]').forEach(button => {
  button.addEventListener('click', () => { void executePagesFileAction(button.dataset.pagesFileAction); });
});
$('pages-print-printer').addEventListener('change', applyPagesPrintCapabilityControls);
$('pages-print-range').addEventListener('input', applyPagesPrintCapabilityControls);
$('pages-print-submit').addEventListener('click', () => { void submitPagesPrint(false); });
$('pages-print-system-dialog').addEventListener('click', () => { void submitPagesPrint(true); });
$('pages-recent-clear').addEventListener('click', async () => {
  try {
    const records = await window.brightdesk.listRecentDocuments();
    if (!Array.isArray(records) || records.length === 0) return;
    if (!confirm('Clear the recent document list? This will not delete any files.')) return;
    await window.brightdesk.clearRecentDocuments();
    await renderPagesRecentDocuments();
  } catch {
    alert('The recent document list could not be cleared. Your original files have not been changed.');
  }
});
$('pages-recent-documents').addEventListener('click', async event => {
  const button = event.target.closest('button[data-pages-recent-action]');
  if (!button || button.disabled) return;
  const id = button.dataset.recentId;
  try {
    if (button.dataset.pagesRecentAction === 'open') {
      await openRecentPagesDocument(id);
    } else if (button.dataset.pagesRecentAction === 'pin') {
      const pinned = button.textContent.trim() !== 'Unpin';
      await window.brightdesk.setRecentDocumentPinned(id, pinned);
      await renderPagesRecentDocuments();
    } else if (button.dataset.pagesRecentAction === 'remove') {
      await window.brightdesk.removeRecentDocument(id);
      await renderPagesRecentDocuments();
    }
  } catch {
    alert('The recent document action could not be completed.');
    await renderPagesRecentDocuments();
  }
});
$('pages-ribbon-toggle').addEventListener('click', togglePagesRibbon);
$('export-button').addEventListener('click',exportCurrent);$('open-button').addEventListener('click',openFile);$('save-project').addEventListener('click',saveProject);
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
  setUpdateMessage(updateState.message, loading);
  if (updateState.status === 'available') {
    setUpdateMessage(updateState.message);
  }
  if (updateState.status === 'downloaded') {
    const button = document.createElement('button');
    button.className = 'text-button';
    button.textContent = t('common.restartInstall');
    button.onclick = () => window.brightdesk.installUpdate();
    $('update-message').append(' ', button);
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
window.setInterval(() => { void flushPageRecovery(); }, 10000);
window.addEventListener('beforeunload', () => stopPagesReadAloud(false));
window.addEventListener('blur', () => { void flushPageRecovery(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flushPageRecovery(); });

loadLocal();$('platform').textContent=`Desktop app · ${window.brightdesk.platform}`;
(async()=>{
  try {
    const version = await window.brightdesk.getVersion();
    if (version) { $('version-label').textContent = `Version ${version}`; $('footer-version').textContent = `Brightdesk ${version}`; }
  } catch (error) { console.warn('The desktop version could not be read.', error); }
  try { await refreshLanguageData(); } catch(error) { console.error('Language packs could not be loaded.',error); }
  try { await refreshDictionaries(); } catch(error) { console.error('Spelling dictionaries could not be loaded.',error); }
  try { await refreshRecoveryCandidate(); } catch(error) { console.error('Recovery copies could not be checked.',error); }
  render();
})();
