// The standalone Pages window: title bar, Home ribbon, navigation tabs, command search and status bar.
// Loaded before app.js and shares its helpers ($, state, editor, persist). Nothing here runs on load.
/* global arrangePagesProofing, $, state, editor, t, pagesRibbonIcons, pagesAutosave, launchAppId, ribbonTabs, SAFE_PAGES_FONT_SIZES */
/* exported arrangePagesWindow, addPagesHomeRibbon, addPagesHelpRibbon, updatePagesStatusBar, showPagesSaveState */

const PAGES_TEXT_COLOURS = [
  ['Black', 'rgb(17, 17, 20)'],
  ['Red', 'rgb(198, 40, 40)'],
  ['Orange', 'rgb(178, 74, 0)'],
  ['Green', 'rgb(30, 123, 69)'],
  ['Blue', 'rgb(37, 99, 201)'],
  ['Purple', 'rgb(116, 51, 168)'],
  ['Grey', 'rgb(92, 92, 102)']
];
const PAGES_HIGHLIGHTS = [
  ['No highlight', 'transparent'],
  ['Yellow', 'rgb(255, 236, 130)'],
  ['Green', 'rgb(198, 239, 206)'],
  ['Blue', 'rgb(205, 224, 252)'],
  ['Pink', 'rgb(250, 211, 232)']
];
const PAGES_LINE_SPACINGS = ['1', '1.15', '1.5', '2'];
const PAGES_INDENT_STEP = 36;
const PAGES_INDENT_LIMIT = 360;
const PAGES_BLOCKS = 'p,h1,h2,h3,li,blockquote';

/* ---------- title bar ---------- */
function arrangePagesWindow() {
  if (launchAppId !== 'pages') return;
  const root = document.documentElement;
  root.classList.add('pages-window');
  root.dataset.platform = window.brightdesk.platform;
  const quickAccess = $('pages-quick-access');
  quickAccess.querySelectorAll('[data-pages-command]').forEach(button => {
    button.replaceChildren(pagesRibbonIcons.createIcon(button.dataset.pagesCommand, 17));
  });
  const documentName = document.createElement('div');
  documentName.className = 'pages-title-document';
  documentName.append($('doc-title'), $('save-status'));
  const topbar = document.querySelector('.topbar');
  $('pages-autosave-control').hidden = false;
  $('pages-command-search').hidden = false;
  topbar.append($('pages-autosave-control'), quickAccess, documentName, $('pages-command-search'));
  const tabsRow = $('pages-ribbon-utility-bar');
  tabsRow.insertBefore($('ribbon-tabs'), $('pages-ribbon-toggle'));
  tabsRow.insertBefore($('top-actions'), $('pages-ribbon-toggle'));
  arrangePagesShare();
  arrangePagesNavigation();
  arrangePagesCommandSearch();
  $('pages-autosave').addEventListener('click', () => setPagesAutosave(!pagesAutosave.isEnabled()));
  $('pages-focus-toggle').prepend(pagesRibbonIcons.createIcon('focus', 15));
  $('pages-focus-toggle').addEventListener('click', togglePagesFocusMode);
  arrangePagesStatusBar();
  arrangePagesReview();
  arrangePagesObjects();
  arrangePagesExtras();
  arrangePagesTables();
  arrangePagesParts();
  arrangePagesSafety();
  arrangePagesProofing();
  arrangePagesFileArea();
  // The window opens on Home once everything else is in place.
  if (state.view === 'workspace') setTimeout(() => pagesFileArea.openAtStart());
  document.addEventListener('selectionchange', schedulePagesFontReadout);
}

function setPagesAutosave(on) {
  try {
    localStorage.setItem(window.BrightdeskPagesAutosave.STORAGE_KEY, on ? 'on' : 'off');
  } catch (error) {
    console.warn('The AutoSave choice could not be remembered.', error);
  }
  pagesAutosave.setEnabled(on);
}

let pagesSaveWord = '';
let pagesSaveWordTimer = null;

// Short messages share the place of the save state, so the save state comes back after a moment.
function returnToPagesSaveState() {
  clearTimeout(pagesSaveWordTimer);
  pagesSaveWordTimer = setTimeout(() => {
    if (state.view === 'workspace') $('save-status').textContent = pagesSaveWord;
  }, 4000);
}

function showPagesSaveState({ enabled, unsaved, failed }) {
  const control = $('pages-autosave');
  control.setAttribute('aria-checked', String(enabled));
  $('pages-autosave-word').textContent = enabled ? 'On' : 'Off';
  pagesSaveWord = failed ? 'Could not save locally' : unsaved ? 'Not saved' : 'Saved on this device';
  setStatus(pagesSaveWord);
  if (launchAppId === 'pages') {
    void window.brightdesk.setUnsavedChanges?.(unsaved, failed)?.catch(error => console.warn('The close reminder could not be updated.', error));
  }
}

function togglePagesFocusMode() {
  state.focusMode = !state.focusMode;
  $('workspace').classList.toggle('focus-mode', state.focusMode);
  $('pages-focus-toggle').setAttribute('aria-pressed', String(state.focusMode));
}

/* ---------- ribbon building blocks ---------- */
function pagesTool(container, { icon, text, caption, hint = caption, size = 'icon', action, pressed, menu, unavailable }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `tool pages-tool-${size}`;
  button.title = unavailable || hint;
  if (icon) button.append(pagesRibbonIcons.createIcon(icon, size === 'large' ? 25 : 17));
  if (text) {
    const mark = document.createElement('span');
    mark.className = `pages-tool-mark ${text.className || ''}`.trim();
    mark.textContent = text.mark;
    mark.setAttribute('aria-hidden', 'true');
    button.append(mark);
  }
  if (size === 'icon') button.setAttribute('aria-label', caption);
  else {
    const label = document.createElement('span');
    label.className = 'tool-caption';
    label.textContent = caption;
    button.append(label);
  }
  if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
  if (menu) {
    button.classList.add('has-menu');
    button.setAttribute('aria-haspopup', 'true');
  }
  if (unavailable) button.setAttribute('aria-disabled', 'true');
  // Keep the text selection while the button is used.
  button.addEventListener('pointerdown', () => rememberPagesEditorSelection(true));
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => (unavailable ? setStatus(unavailable) : action(button)));
  container.append(button);
  return button;
}

function pagesToolStack(container, className) {
  const stack = document.createElement('div');
  stack.className = className;
  container.append(stack);
  return stack;
}

const pagesCaretBlock = () => {
  const node = window.getSelection()?.anchorNode;
  return (node?.nodeType === Node.TEXT_NODE ? node.parentElement : node)?.closest?.(PAGES_BLOCKS);
};
// How many letters of its line are in front of the caret. The browser moves the caret to the start of a line that becomes a list or a heading.
function pagesLinePlace() {
  const selection = window.getSelection();
  const block = pagesCaretBlock();
  if (!selection.isCollapsed || !block || !editor.contains(block)) return null;
  const before = document.createRange();
  before.selectNodeContents(block);
  before.setEnd(selection.anchorNode, selection.anchorOffset);
  return before.toString().length;
}
function setPagesLinePlace(block, place) {
  if (!block || !editor.contains(block)) return;
  const words = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let left = place;
  while (words.nextNode()) {
    if (left <= words.currentNode.length) {
      window.getSelection().collapse(words.currentNode, left);
      return;
    }
    left -= words.currentNode.length;
  }
}
// The browser puts a new list inside the paragraph it came from, where a list may not be.
function freePagesLists() {
  editor.querySelectorAll('p > ol, p > ul').forEach(list => {
    const paragraph = list.parentElement;
    if (paragraph.children.length === 1 && paragraph.textContent === list.textContent) paragraph.replaceWith(list);
  });
}

// Puts something in the line with the caret. The browser adds an empty line when that is at the end of a paragraph.
function insertPagesInline(html, { spaced = false } = {}) {
  const loose = () => [...editor.querySelectorAll('.pages-document-page > br')];
  const before = loose();
  let space = '';
  let spaceNode = null;
  if (spaced) {
    // One space in front of it. A plain space at the end of a line would be lost, so it goes in as a fixed one first.
    const selection = window.getSelection();
    const { anchorNode: node, anchorOffset: offset } = selection;
    const words = node?.nodeType === Node.TEXT_NODE ? node.data.slice(0, offset) : '';
    const bare = words.trimEnd();
    if (bare && !/[([“‘]$/.test(bare)) {
      space = '\u00a0';
      spaceNode = node;
      selection.setBaseAndExtent(node, bare.length, node, offset);
    }
  }
  document.execCommand('insertHTML', false, space + html);
  if (space) {
    const before = editor.contains(spaceNode) ? spaceNode : null;
    if (before?.data.endsWith(space)) before.replaceData(before.length - 1, 1, ' ');
  }
  loose().forEach(line => !before.includes(line) && line.remove());
}

function changePagesText(command, value) {
  editor.focus();
  if (pagesSavedEditorRange) restorePagesEditorSelection();
  const place = /List$|^formatBlock$/.test(command) ? pagesLinePlace() : null;
  document.execCommand(command, false, value);
  const line = pagesCaretBlock();
  if (/List$/.test(command)) freePagesLists();
  if (place !== null) setPagesLinePlace(line, place);
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
}

// Runs copy, cut or paste in the document through the desktop program, as the keyboard does.
async function usePagesClipboard(command) {
  editor.focus();
  if (pagesSavedEditorRange) restorePagesEditorSelection();
  try {
    await window.brightdesk.useClipboard(command);
  } catch (error) {
    setStatus('The clipboard could not be used.');
    console.warn(error);
  }
}

function selectedPagesBlocks() {
  editor.focus();
  if (pagesSavedEditorRange) restorePagesEditorSelection();
  const selection = window.getSelection();
  if (!selection?.rangeCount || !editor.contains(selection.anchorNode)) return [];
  const range = selection.getRangeAt(0);
  return [...editor.querySelectorAll(PAGES_BLOCKS)].filter(
    block => range.intersectsNode(block) && !block.querySelector(PAGES_BLOCKS) && !block.closest('.pages-toc')
  );
}

function styleSelectedPagesBlocks(apply) {
  const blocks = selectedPagesBlocks();
  if (!blocks.length) {
    setStatus('Click in some document text first.');
    return;
  }
  blocks.forEach(block => {
    apply(block);
    if (!block.getAttribute('style')) block.removeAttribute('style');
  });
  finishPagesFormattingChange();
}

function indentPagesBlocks(direction) {
  styleSelectedPagesBlocks(block => {
    const now = Number.parseInt(block.style.marginLeft, 10) || 0;
    const next = Math.min(PAGES_INDENT_LIMIT, Math.max(0, now + direction * PAGES_INDENT_STEP));
    block.style.marginLeft = next ? `${next}px` : '';
  });
}

function stepPagesFontSize(direction) {
  const sizes = [...SAFE_PAGES_FONT_SIZES].map(size => Number.parseInt(size, 10));
  const now = currentPagesFont().size;
  const next = direction > 0 ? sizes.find(size => size > now + 0.5) : [...sizes].reverse().find(size => size < now - 0.5);
  if (next) applyPagesInlineFormat('font-size', `${next}pt`);
}

// A small list of choices under a ribbon button. The browser closes it on Escape or an outside click.
function openPagesMenu(button, label, choices, className) {
  document.querySelector('.pages-menu')?.remove();
  const menu = document.createElement('div');
  menu.className = `pages-menu ${className}`;
  menu.popover = 'auto';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', label);
  choices.forEach(({ caption, swatch, current, own, pick, divider }) => {
    // A line between groups of choices, as in a desktop menu.
    if (divider) {
      const line = document.createElement('hr');
      line.className = 'pages-menu-divider';
      menu.append(line);
      return;
    }
    const choice = document.createElement('button');
    choice.type = 'button';
    // Words that somebody typed are never translated.
    if (own) choice.dataset.ownWords = '';
    if (swatch) {
      const chip = document.createElement('span');
      chip.className = 'pages-menu-swatch';
      chip.style.background = swatch;
      chip.setAttribute('aria-hidden', 'true');
      choice.append(chip);
    }
    choice.append(caption);
    if (current) choice.setAttribute('aria-current', 'true');
    choice.addEventListener('mousedown', event => event.preventDefault());
    choice.addEventListener('click', () => {
      menu.hidePopover();
      pick();
    });
    menu.append(choice);
  });
  menu.addEventListener('toggle', event => {
    if (event.newState === 'closed') menu.remove();
  });
  document.body.append(menu);
  window.BrightdeskWindowWords.show(menu);
  menu.showPopover();
  const place = button.getBoundingClientRect();
  menu.style.left = `${Math.max(6, Math.min(place.left, window.innerWidth - menu.offsetWidth - 6))}px`;
  menu.style.top = `${place.bottom + 4}px`;
  menu.querySelector('button')?.focus();
  return menu;
}

/* ---------- Home and Help ribbons ---------- */
function addPagesHomeRibbon(toolbar) {
  const word = key => t(`common.${key}`);

  const clipboard = ribbonGroup(toolbar, 'Clipboard');
  pagesTool(clipboard, {
    icon: 'paste',
    caption: 'Paste',
    size: 'large',
    action: () => usePagesClipboard('paste')
  });
  const clips = pagesToolStack(clipboard, 'pages-tool-stack');
  pagesTool(clips, {
    icon: 'cut',
    caption: 'Cut',
    size: 'small',
    action: () => usePagesClipboard('cut')
  });
  pagesTool(clips, {
    icon: 'copy',
    caption: 'Copy',
    size: 'small',
    action: () => usePagesClipboard('copy')
  });
  pagesTool(clips, {
    icon: 'painter',
    caption: 'Format painter',
    hint: 'Copy how this text looks, then select the text to change',
    size: 'small',
    pressed: Boolean(pagesPainter),
    action: togglePagesPainter
  }).dataset.pagesPainter = 'true';

  addPagesFontControls(toolbar);
  const font = toolbar.querySelector('.pages-font-controls');
  const sizeRow = font.querySelector('.pages-font-control-row');
  pagesTool(sizeRow, {
    text: { mark: 'A+' },
    caption: 'Larger text',
    action: () => stepPagesFontSize(1)
  });
  pagesTool(sizeRow, {
    text: { mark: 'A−', className: 'is-small' },
    caption: 'Smaller text',
    action: () => stepPagesFontSize(-1)
  });
  pagesTool(sizeRow, {
    icon: 'eraser',
    caption: 'Clear formatting',
    action: () => changePagesText('removeFormat')
  });
  const textRow = document.createElement('div');
  textRow.className = 'pages-tool-row';
  sizeRow.after(textRow);
  [
    ['B', word('bold'), 'bold', 'is-bold'],
    ['I', word('italic'), 'italic', 'is-italic'],
    ['U', word('underline'), 'underline', 'is-underline'],
    ['ab', 'Strikethrough', 'strikeThrough', 'is-struck'],
    ['x₂', 'Subscript', 'subscript', ''],
    ['x²', 'Superscript', 'superscript', '']
  ].forEach(([mark, caption, command, className]) => {
    const button = pagesTool(textRow, {
      text: { mark, className },
      caption,
      action: () => changePagesText(command)
    });
    button.dataset.pagesFormat = command;
  });
  const paint = (label, choices, property) => button =>
    openPagesMenu(
      button,
      label,
      choices.map(([caption, value]) => ({
        caption,
        swatch: value,
        pick: () => applyPagesInlineFormat(property, value)
      })),
      'pages-menu-colours'
    );
  pagesTool(textRow, {
    text: { mark: 'ab', className: 'is-highlight' },
    caption: 'Highlight colour',
    action: paint('Highlight colour', PAGES_HIGHLIGHTS, 'background-color')
  });
  pagesTool(textRow, {
    text: { mark: 'A', className: 'is-coloured' },
    caption: 'Text colour',
    action: paint('Text colour', PAGES_TEXT_COLOURS, 'color')
  });
  pagesTool(textRow, { text: { mark: 'Aa' }, caption: 'Change case', action: openPagesCaseMenu });
  pagesTool(textRow, { icon: 'letterSpace', caption: 'Space between letters', action: openPagesLetterSpace });
  pagesTool(textRow, { icon: 'textEffect', caption: 'Text effects', hint: 'A shadow, a glow or only the outline', action: openPagesEffects });

  const paragraph = ribbonGroup(toolbar, word('paragraph'));
  const rows = pagesToolStack(paragraph, 'pages-tool-rows');
  const listRow = pagesToolStack(rows, 'pages-tool-row');
  pagesTool(listRow, {
    icon: 'bullets',
    caption: word('bullets'),
    action: () => changePagesText('insertUnorderedList')
  });
  pagesTool(listRow, {
    icon: 'numbering',
    caption: word('numbering'),
    action: () => changePagesText('insertOrderedList')
  });
  pagesTool(listRow, { icon: 'levels', caption: 'List on several levels', action: openPagesLevelsMenu });
  pagesTool(listRow, {
    icon: 'outdent',
    caption: 'Decrease indent',
    action: () => indentPagesBlocks(-1)
  });
  pagesTool(listRow, {
    icon: 'indent',
    caption: 'Increase indent',
    action: () => indentPagesBlocks(1)
  });
  pagesTool(listRow, {
    icon: 'quote',
    caption: word('quote'),
    action: () => changePagesText('formatBlock', 'BLOCKQUOTE')
  });
  pagesTool(listRow, { icon: 'sort', caption: 'Sort A to Z', action: sortPagesBlocks });
  pagesTool(listRow, {
    text: { mark: '¶' },
    caption: 'Show paragraph marks',
    pressed: pagesMarksAreShown(),
    action: togglePagesMarks
  });
  const alignRow = pagesToolStack(rows, 'pages-tool-row');
  [
    ['alignLeft', 'justifyLeft'],
    ['centre', 'justifyCenter', 'alignCentre'],
    ['alignRight', 'justifyRight'],
    ['justify', 'justifyFull']
  ].forEach(([key, command, icon = key]) => {
    const button = pagesTool(alignRow, {
      icon,
      caption: word(key),
      action: () => changePagesText(command)
    });
    button.dataset.pagesFormat = command;
  });
  pagesTool(alignRow, {
    icon: 'lineSpacing',
    caption: 'Line spacing',
    action: button =>
      openPagesMenu(
        button,
        'Line spacing',
        PAGES_LINE_SPACINGS.map(value => ({
          caption: value,
          pick: () =>
            styleSelectedPagesBlocks(block => {
              block.style.lineHeight = value;
            })
        })),
        'pages-menu-lines'
      )
  });

  addPagesStylesGallery(toolbar);
  addPagesOwnStyles(toolbar);

  const editing = pagesToolStack(ribbonGroup(toolbar, word('editing')), 'pages-tool-stack');
  pagesTool(editing, {
    icon: 'find',
    caption: 'Find',
    size: 'small',
    action: () => openPagesFindPanel()
  });
  pagesTool(editing, {
    icon: 'replace',
    caption: 'Replace',
    size: 'small',
    action: () => openPagesFindPanel(true)
  });
  pagesTool(editing, {
    icon: 'select',
    caption: 'Select all',
    size: 'small',
    action: selectAllPagesText
  });

  addPagesVoiceGroup(toolbar);
  updatePagesFontReadout();
}

function selectAllPagesText() {
  editor.focus();
  document.execCommand('selectAll');
  rememberPagesEditorSelection();
}

function togglePagesSpelling() {
  editor.spellcheck = !editor.spellcheck;
  setStatus(`Spell check ${editor.spellcheck ? 'on' : 'off'}`);
}

function addPagesHelpRibbon(toolbar) {
  const help = ribbonGroup(toolbar, 'Brightdesk Pages');
  pagesTool(help, {
    icon: 'update',
    caption: 'Check for updates',
    size: 'large',
    action: () => $('updates-button').click()
  });
  pagesTool(help, {
    icon: 'language',
    caption: 'Languages',
    size: 'large',
    action: () => $('manage-languages').click()
  });
  const about = document.createElement('p');
  about.className = 'pages-about';
  about.textContent = `${$('version-label').textContent}. Free and independent. Your documents stay on this device.`;
  help.append(about);
}

/* ---------- what the cursor is on ---------- */
let pagesFontFrame = null;

function currentPagesFont() {
  const node = window.getSelection()?.anchorNode;
  const inside = node && editor.contains(node) ? node : pagesSavedEditorRange?.startContainer;
  const element = (inside?.nodeType === Node.TEXT_NODE ? inside.parentElement : inside) || editor.querySelector('.pages-document-page') || editor;
  const style = getComputedStyle(element);
  // Zoom changes the size on screen, not the size of the text in the document.
  const points = Number.parseFloat(style.fontSize) * 0.75;
  // A font or size chosen with nothing selected is shown until the cursor moves, as Word does.
  const waiting = (typeof pagesFormatAtCursorHere === 'function' && pagesFormatAtCursorHere())?.styles || {};
  return {
    family: (waiting['font-family'] || style.fontFamily).split(',')[0].replace(/["']/g, '').trim(),
    size: waiting['font-size'] ? Number.parseFloat(waiting['font-size']) : points
  };
}

function currentPagesStyle() {
  const node = window.getSelection()?.anchorNode;
  const inside = node && editor.contains(node) ? node : pagesSavedEditorRange?.startContainer;
  const block = (inside?.nodeType === Node.TEXT_NODE ? inside.parentElement : inside)?.closest('h1,h2,h3,p');
  if (!block) return 'normal';
  if (block.tagName !== 'P') return { H1: 'heading-one', H2: 'heading-two' }[block.tagName] || '';
  if (pagesOwnStyleId(block)) return `own-${pagesOwnStyleId(block)}`;
  const named = ['title', 'subtitle', 'no-spacing'].find(name => block.classList.contains(`pages-doc-${name}`));
  return named || 'normal';
}

function updatePagesFontReadout() {
  const family = document.querySelector('.pages-font-family-select');
  const size = document.querySelector('.pages-font-size-select');
  if (!family || !size) return;
  const now = currentPagesFont();
  family.options[0].textContent = now.family;
  // Word's half sizes, such as 10.5, are shown as they are. Anything between is rounded.
  size.options[0].textContent = String(Math.abs((now.size % 1) - 0.5) < 0.01 ? Math.round(now.size * 2) / 2 : Math.round(now.size));
  const style = currentPagesStyle();
  document.querySelectorAll('#toolbar .pages-style-preview').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.style === style));
  });
  document.querySelectorAll('#toolbar [data-pages-format]').forEach(button => {
    let on = false;
    try {
      on = document.queryCommandState(button.dataset.pagesFormat);
    } catch {
      on = false;
    }
    button.setAttribute('aria-pressed', String(on));
  });
}

function schedulePagesFontReadout() {
  if (pagesFontFrame || !editor.contains(window.getSelection()?.anchorNode)) return;
  pagesFontFrame = requestAnimationFrame(() => {
    pagesFontFrame = null;
    updatePagesFontReadout();
  });
}

/* ---------- navigation pane ---------- */
let pagesNavigationTab = 'headings';

function arrangePagesNavigation() {
  const tabs = $('pages-navigation-tabs');
  tabs.hidden = false;
  tabs.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => showPagesNavigationTab(button.dataset.pagesNavigation));
    button.addEventListener('keydown', event => {
      const names = ['headings', 'pages', 'results'];
      const next = pagesRibbonControls.getNextTabKey(names, button.dataset.pagesNavigation, event.key);
      if (!next) return;
      event.preventDefault();
      showPagesNavigationTab(next);
      tabs.querySelector(`[data-pages-navigation="${next}"]`).focus();
    });
  });
  $('pages-navigation-close').hidden = false;
  $('pages-navigation-close').append(pagesRibbonIcons.createIcon('close', 14));
  $('pages-navigation-close').addEventListener('click', () => setPagesNavigationOpen(false));
  document.querySelector('.pages-find-entry').hidden = true;
  showPagesNavigationTab('headings');
  setPagesNavigationOpen(localStorage.getItem('brightdesk-pages-navigation-pane') !== 'closed');
}

function pagesNavigationIsOpen() {
  return !$('pages-navigation-pane').classList.contains('is-closed');
}

function setPagesNavigationOpen(open) {
  $('pages-navigation-pane').classList.toggle('is-closed', !open);
  localStorage.setItem('brightdesk-pages-navigation-pane', open ? 'open' : 'closed');
  if (state.ribbonTab === 'view' && state.view === 'workspace') renderToolbar();
}

function showPagesNavigationTab(name) {
  pagesNavigationTab = name;
  document.querySelectorAll('[data-pages-navigation]').forEach(button => {
    const on = button.dataset.pagesNavigation === name;
    button.setAttribute('aria-selected', String(on));
    button.tabIndex = on ? 0 : -1;
  });
  document.querySelector('label[for="pages-outline-search"]').hidden = name !== 'headings';
  $('pages-outline-search').hidden = name !== 'headings';
  $('pages-outline').hidden = name !== 'headings';
  $('pages-page-list').hidden = name !== 'pages';
  $('pages-find-panel').hidden = name !== 'results';
  if (name === 'pages') listPagesForNavigation();
  if (name === 'results') refreshPagesFindStatus();
}

function listPagesForNavigation() {
  const list = $('pages-page-list');
  list.replaceChildren(
    ...[...editor.querySelectorAll('.pages-document-page')].map((page, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pages-page-link';
      const name = document.createElement('b');
      name.textContent = `Page ${index + 1}`;
      const start = document.createElement('span');
      start.textContent = page.innerText.trim().replace(/\s+/g, ' ').slice(0, 90) || window.BrightdeskWindowWords.say('Empty page');
      button.append(name, start);
      button.addEventListener('click', () => page.scrollIntoView({ block: 'start' }));
      return button;
    })
  );
}

/* ---------- command search ---------- */
function arrangePagesCommandSearch() {
  const input = $('pages-command-input');
  const list = $('pages-command-results');
  let commands = [];
  let active = -1;
  const results = () => [...list.children].filter(item => item.getAttribute('role') === 'option');
  const highlight = index => {
    const items = results();
    active = items.length ? (index + items.length) % items.length : -1;
    items.forEach((item, position) => item.setAttribute('aria-selected', String(position === active)));
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', items[active].id);
      items[active].scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  };
  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const run = command => {
    input.value = '';
    close();
    command.run();
  };
  const show = () => {
    const query = input.value.trim().toLocaleLowerCase();
    // Commands that start with the words come first.
    const matches = query
      ? commands
          .map(command => {
            // Found by its name in this language and by its English name.
            const places = [window.BrightdeskWindowWords.say(command.caption), command.caption].map(name => name.toLocaleLowerCase().indexOf(query));
            return { command, at: Math.min(...places.filter(at => at >= 0)) };
          })
          .filter(({ at }) => Number.isFinite(at))
          .sort((a, b) => Math.min(a.at, 1) - Math.min(b.at, 1))
          .slice(0, 8)
          .map(({ command }) => command)
      : [];
    list.replaceChildren(
      ...matches.map((command, index) => {
        const item = document.createElement('div');
        item.id = `pages-command-${index}`;
        item.setAttribute('role', 'option');
        const place = document.createElement('small');
        place.textContent = command.place;
        item.append(command.caption, place);
        item.addEventListener('mousedown', event => event.preventDefault());
        item.addEventListener('click', () => run(command));
        return item;
      })
    );
    if (query && !matches.length) {
      const none = document.createElement('p');
      none.textContent = 'No matching command.';
      list.append(none);
    }
    list.hidden = !query;
    input.setAttribute('aria-expanded', String(Boolean(query)));
    highlight(0);
  };
  input.addEventListener('focus', () => {
    commands = collectPagesCommands();
  });
  input.addEventListener('input', show);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      highlight(active + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      results()[active].click();
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      input.value = '';
      close();
      editor.focus();
    }
  });
}

// Reads the real ribbon, so every command found here is one that exists and works.
function collectPagesCommands() {
  if (state.view !== 'workspace') return [];
  const nameOf = window.BrightdeskWindowWords.nameOf;
  const tools = () => [...document.querySelectorAll('#toolbar button:not([aria-disabled])')];
  const openTab = state.ribbonTab;
  const commands = [];
  ribbonTabs.pages.forEach(tab => {
    state.ribbonTab = tab;
    renderToolbar();
    tools().forEach(button => {
      const caption = nameOf(button);
      if (!caption || commands.some(command => command.caption === caption)) return;
      commands.push({
        caption,
        place: t(`ribbon.${tab}`),
        run: () => {
          selectPagesRibbonTab(tab);
          tools()
            .find(tool => nameOf(tool) === caption)
            ?.click();
        }
      });
    });
  });
  state.ribbonTab = openTab;
  renderToolbar();
  document.querySelectorAll('[data-pages-file-action]').forEach(button => {
    commands.push({
      caption: button.textContent,
      place: 'File',
      run: () => void executePagesFileAction(button.dataset.pagesFileAction)
    });
  });
  commands.push({
    caption: 'Turn AutoSave on or off',
    place: 'Title bar',
    run: () => $('pages-autosave').click()
  });
  return commands;
}

/* ---------- status bar ---------- */
function updatePagesStatusBar() {
  const bar = $('pages-status-bar');
  bar.hidden = launchAppId !== 'pages' || state.app !== 'pages';
  if (bar.hidden) return;
  const pages = [...editor.querySelectorAll('.pages-document-page')];
  const column = editor.closest('.pages-editor-column').getBoundingClientRect();
  const middle = column.top + column.height / 2;
  const current = Math.max(1, pages.filter(page => page.getBoundingClientRect().top <= middle).length);
  $('pages-status-page').textContent = `Page ${current} of ${Math.max(1, pages.length)}`;
  const words = pagesRibbonIcons.countWords(readPagesFinalText(() => editor.innerText));
  $('pages-status-words').textContent = words === 1 ? '1 word' : `${words.toLocaleString()} words`;
  $('pages-status-language').textContent = new Intl.DisplayNames([state.displayLanguage], { type: 'language' }).of(state.proofingLanguage);
  $('pages-zoom-reset').textContent = `${state.editorZoom}%`;
  $('pages-zoom-slider').value = String(pagesAccessibility.zoomToSlider(state.editorZoom));
  $('pages-zoom-slider').setAttribute('aria-valuetext', `${state.editorZoom}%`);
  updatePagesStatusTools();
  if (pagesNavigationTab === 'pages') listPagesForNavigation();
  updatePagesSideRuler();
}
