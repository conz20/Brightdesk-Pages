// The bar along the bottom of the standalone Pages window: counts, spelling, language, accessibility, views and zoom.
// Loaded before app.js and shares its helpers. Nothing here runs on load.
/* global $, state, editor, pagesTool, ribbonGroup, pagesRibbonIcons, makePagesElement, makePagesField, openPagesDialog, showPagesWordCount, showPagesNavigationTab, setPagesNavigationOpen, togglePagesSpelling, applyEditorZoom, finishPagesFormattingChange, updatePagesSideRuler, setStatus */
/* exported arrangePagesStatusBar, addPagesViewsGroup, updatePagesStatusTools */

const pagesAccessibility = window.BrightdeskPagesAccessibility;
const PAGES_VIEW_KEY = 'brightdesk-pages-view';
const PAGES_VIEWS = [
  ['print', 'Print layout', 'printLayout', 'See the document as it will print'],
  ['web', 'Web layout', 'webLayout', 'One long page as wide as the window'],
  ['outline', 'Outline', 'outlineView', 'See how headings and text fit together'],
  ['draft', 'Draft', 'draftView', 'Only the words, for quick writing']
];

function currentPagesView() {
  return editor.closest('.pages-editor-column').dataset.view || 'print';
}

function setPagesView(view) {
  const chosen = PAGES_VIEWS.some(([name]) => name === view) ? view : 'print';
  editor.closest('.pages-editor-column').dataset.view = chosen;
  document.querySelectorAll('[data-pages-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.pagesView === chosen)));
  try {
    localStorage.setItem(PAGES_VIEW_KEY, chosen);
  } catch (error) {
    console.warn('The chosen view could not be remembered.', error);
  }
}

function arrangePagesStatusBar() {
  $('pages-status-spelling').append(pagesRibbonIcons.createIcon('proofStatus', 17));
  $('pages-status-accessibility').prepend(pagesRibbonIcons.createIcon('accessibility', 17));
  $('pages-status-page').addEventListener('click', () => {
    setPagesNavigationOpen(true);
    showPagesNavigationTab('pages');
  });
  $('pages-status-words').addEventListener('click', showPagesWordCount);
  $('pages-status-spelling').addEventListener('click', () => {
    togglePagesSpelling();
    updatePagesStatusTools();
  });
  $('pages-status-language').addEventListener('click', () => $('manage-languages').click());
  $('pages-status-accessibility').addEventListener('click', showPagesAccessibility);
  PAGES_VIEWS.forEach(([view, caption, icon, hint]) => {
    const button = makePagesElement('button', {
      type: 'button',
      title: `${caption}: ${hint}`
    });
    button.dataset.pagesView = view;
    button.setAttribute('aria-label', caption);
    button.append(pagesRibbonIcons.createIcon(icon, 17));
    button.addEventListener('click', () => {
      setPagesView(view);
      updatePagesSideRuler();
    });
    $('pages-status-views').append(button);
  });
  $('pages-zoom-slider').addEventListener('input', event => {
    state.editorZoom = pagesAccessibility.sliderToZoom(event.target.value);
    applyEditorZoom();
  });
  setPagesView(localStorage.getItem(PAGES_VIEW_KEY));
  const words = id => () => $(id).textContent.trim();
  window.BrightdeskStatusMenu.attach({
    bar: $('pages-status-bar'),
    key: 'pages',
    locksAfter: $('pages-status-accessibility'),
    items: [
      { id: 'page', caption: 'Page number', parts: [$('pages-status-page')], value: words('pages-status-page') },
      { id: 'words', caption: 'Word count', parts: [$('pages-status-words')], value: words('pages-status-words') },
      {},
      {
        id: 'spelling',
        caption: 'Spelling check',
        parts: [$('pages-status-spelling')],
        value: () => (editor.spellcheck ? 'On' : 'Off')
      },
      { id: 'language', caption: 'Language', parts: [$('pages-status-language')], value: words('pages-status-language') },
      { id: 'accessibility', caption: 'Accessibility check', parts: [$('pages-status-accessibility')] },
      {},
      { id: 'caps', caption: 'Caps Lock', lock: 'CapsLock', off: true },
      { id: 'num', caption: 'Num Lock', lock: 'NumLock', off: true },
      {},
      { id: 'focus', caption: 'Focus', parts: [$('pages-focus-toggle')] },
      { id: 'views', caption: 'View shortcuts', parts: [$('pages-status-views')] },
      { id: 'slider', caption: 'Zoom slider', parts: [$('pages-zoom-out'), $('pages-zoom-slider'), $('pages-zoom-in')] },
      { id: 'zoom', caption: 'Zoom', parts: [$('pages-zoom-reset')], value: words('pages-zoom-reset') }
    ]
  });
}

function addPagesViewsGroup(toolbar) {
  const group = ribbonGroup(toolbar, 'Views');
  PAGES_VIEWS.forEach(([view, caption, icon, hint]) => {
    const button = pagesTool(group, {
      icon,
      caption,
      hint,
      size: 'large',
      pressed: currentPagesView() === view,
      action: () => {
        setPagesView(view);
        updatePagesSideRuler();
      }
    });
    button.dataset.pagesView = view;
  });
}

/* ---------- accessibility ---------- */
function listPagesAccessibilityItems() {
  return [...editor.querySelectorAll('h1,h2,h3,img,table,a[href]')].map(element => {
    if (element.tagName === 'IMG') return { element, kind: 'picture', text: element.alt };
    if (element.tagName === 'TABLE')
      return {
        element,
        kind: 'table',
        hasHeader: Boolean(element.querySelector('th'))
      };
    if (element.tagName === 'A') return { element, kind: 'link', text: element.textContent };
    return { element, kind: 'heading', level: Number(element.tagName[1]) };
  });
}

function updatePagesStatusTools() {
  const spelling = $('pages-status-spelling');
  spelling.setAttribute('aria-pressed', String(editor.spellcheck));
  spelling.title = `Spelling check is ${editor.spellcheck ? 'on' : 'off'}`;
  const count = pagesAccessibility.checkAccessibility(listPagesAccessibilityItems()).length;
  $('pages-status-accessibility-word').textContent = count ? 'Accessibility: Needs a look' : 'Accessibility: Good to go';
  $('pages-status-accessibility').title = count ? `${count} thing${count === 1 ? '' : 's'} to fix` : 'No problems found in pictures, tables, links or headings';
}

function makePagesTableHeader(table) {
  [...table.rows[0].cells].forEach(cell => {
    if (cell.tagName === 'TH') return;
    const header = document.createElement('th');
    [...cell.attributes].forEach(({ name, value }) => header.setAttribute(name, value));
    header.append(...cell.childNodes);
    cell.replaceWith(header);
  });
  finishPagesFormattingChange();
  setStatus('Heading row added');
}

function describePagesPicture(picture) {
  const words = makePagesField('What does the picture show, for people who cannot see it?', picture.alt);
  openPagesDialog({
    title: 'Describe picture',
    content: [words.label],
    action: 'Save',
    onAction: () => {
      const description = words.input.value.trim().slice(0, 200);
      if (!description) return 'Type a few words about the picture.';
      return () => {
        picture.setAttribute('alt', description);
        finishPagesFormattingChange();
        setStatus('Description saved');
      };
    }
  });
  words.input.focus();
}

function showPagesAccessibility() {
  const items = listPagesAccessibilityItems();
  const problems = pagesAccessibility.checkAccessibility(items);
  if (!problems.length) {
    openPagesDialog({
      title: 'Accessibility',
      content: [
        makePagesElement('p', {
          text: 'No problems found in pictures, tables, links or headings.'
        })
      ]
    });
    return;
  }
  const list = makePagesElement('ul', { className: 'pages-problem-list' });
  const dialog = openPagesDialog({ title: 'Accessibility', content: [list] });
  problems.forEach(({ index, kind, message }) => {
    const { element } = items[index];
    const row = makePagesElement('li');
    const button = makePagesElement('button', {
      type: 'button',
      text: { picture: 'Describe', table: 'Add heading row' }[kind] || 'Show'
    });
    button.addEventListener('click', () => {
      dialog.close();
      element.scrollIntoView({ block: 'center' });
      if (kind === 'picture') describePagesPicture(element);
      else if (kind === 'table') makePagesTableHeader(element);
      else window.getSelection().selectAllChildren(element);
    });
    row.append(makePagesElement('span', { text: message }), button);
    list.append(row);
  });
}
