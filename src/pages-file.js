/* global pagesExtrasOf, storedPagesTitle, $, editor, state, activeDoc, clone, defaults, pageLayout, persist, render, serializePagesDocument, pageHasRecoverableState, ensurePagesWordCraftDocumentId, clearPageRecoverySnapshot, savePagesNow, executePagesQuickCommand, openFile, saveProject, exportPdf, emailPagesDocument, applyPageLayout, renderToolbar, setPagesTheme, setStatus, pagesSaveWord, readPagesFinalText, normalisePagesImportWarnings */
/* exported arrangePagesFileArea, openPagesFileArea, openWaitingPagesFile */
// The File area of Pages: new and recent documents, saving, and the Print page.

const PAGES_PAPER_MARGINS = ['normal', 'narrow', 'moderate', 'wide', 'none'];
let pagesFileArea = null;

const readPagesDocument = () => {
  activeDoc().html = serializePagesDocument();
  activeDoc().title = storedPagesTitle($('doc-title').value);
  return JSON.stringify(state.docs.pages);
};

async function showPagesDocument(next) {
  await clearPageRecoverySnapshot();
  state.docs.pages = next;
  ensurePagesWordCraftDocumentId(state.docs.pages);
  state.ribbonTab = 'home';
  savePagesNow();
  render();
  // A tab gets its width from the fonts, so it waits for them.
  void document.fonts.ready.then(layoutPagesTabs);
}

// Paper, direction and margins belong to the document, so the Print page changes the document itself.
const pagesPaper = {
  // Asked for later, because this file is read before the page sizes are.
  get papers() {
    return Object.keys(pageLayout.PAGE_SIZES);
  },
  margins: PAGES_PAPER_MARGINS,
  read() {
    const { size, orientation, margin } = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
    return {
      paper: size,
      landscape: orientation === 'landscape',
      margins: margin
    };
  },
  write({ paper, landscape, margins }) {
    activeDoc().pageSettings = pageLayout.normalizePageLayout({
      ...activeDoc().pageSettings,
      ...(paper === undefined ? {} : { size: paper }),
      ...(landscape === undefined ? {} : { orientation: landscape ? 'landscape' : 'portrait' }),
      ...(margins === undefined ? {} : { margin: margins })
    });
    applyPageLayout();
    persist();
  }
};

// The finished text in a format other programs read. The Pages document itself stays as it is.
async function exportPagesAs(format) {
  try {
    const changes = editor.querySelector('ins, del, [data-pages-comment]');
    const result = await window.brightdesk.exportFile({
      kind: 'pages',
      format,
      title: $('doc-title').value || 'Document',
      rich: window.BrightdeskPagesRichText.read(editor),
      page: pageLayout.normalizePageLayout(activeDoc().pageSettings || {}),
      running: pagesRunning.runningOf(activeDoc()) || undefined,
      extras: pagesExtrasOf(activeDoc()) || undefined
    });
    if (!result?.canceled) setStatus(changes ? 'Saved with all changes accepted and without comments' : 'Saved');
  } catch (error) {
    alert(window.BrightdeskFileProblems.saving('The file could not be saved', error));
  }
}

function openPagesFileArea(page) {
  readPagesDocument();
  persist();
  pagesFileArea.open(page);
}

// A file opened from the computer, such as by double-clicking it. The open document is put with the recent ones first.
let isOpeningWaitingFile = false;
async function openWaitingPagesFile() {
  const dialog = document.querySelector('dialog[open]');
  if (dialog && !isOpeningWaitingFile) {
    dialog.addEventListener('close', () => void openWaitingPagesFile(), { once: true });
    return;
  }
  if (isOpeningWaitingFile) return;
  isOpeningWaitingFile = true;
  try {
    // Another file can be asked for while one is being opened.
    while (await window.brightdesk.isFileWaiting()) {
      let taken = false;
      await pagesFileArea.openWith(() => {
        taken = true;
        pagesFileArea.close();
        return window.brightdesk.openWaitingFile();
      });
      if (!taken) await window.brightdesk.forgetWaitingFile();
    }
  } finally {
    isOpeningWaitingFile = false;
  }
}

function arrangePagesFileArea() {
  // The shared File page and bottom bar menu use this name. Pages has its own colours, which follow dark mode.
  document.documentElement.style.setProperty('--bd-ribbon', 'var(--pl-ribbon)');
  pagesFileArea = window.BrightdeskFileArea.forWindow(
    {
      paper: pagesPaper,
      exportCaption: 'Save as Word document…',
      exportAbout: 'Opens in Word and other word processors. Comments and tracked changes are kept.',
      exportItems: [
        ['odt', 'OpenDocument text', 'For LibreOffice and other word processors. Keeps headings, lists, tables, pictures and styles.'],
        ['rtf', 'Rich Text', 'Opens in almost every word processor, old and new.'],
        ['tex', 'LaTeX document', 'For typesetting with LaTeX. Keeps headings, lists, tables, notes and equations. Pictures show their description.'],
        ['md', 'Markdown', 'Plain words with simple marks for headings, lists, links and tables.'],
        ['txt', 'Plain text', 'Only the words.']
      ].map(([format, caption, about]) => ({ caption, about, drawing: 'file', pick: () => void exportPagesAs(format) })),
      ribbon: pagesShownRibbon,
      settings: [
        { ...window.BrightdeskPagesTypingWindow.settings(), group: 'Language', drawing: 'typing' },
        {
          title: 'View',
          group: 'Display',
          drawing: 'view',
          items: [{ caption: 'Navigation pane', current: pagesNavigationIsOpen, pick: () => setPagesNavigationOpen(!pagesNavigationIsOpen()) }]
        },
        {
          title: 'Grammar',
          group: 'Language',
          drawing: 'proofing',
          items: [{ caption: 'Underline while I type', current: pagesGrammarIsOn, pick: () => setPagesGrammarOn(!pagesGrammarIsOn()) }]
        },
        {
          title: 'Track changes',
          group: 'Document',
          drawing: 'review',
          items: [{ caption: 'Name on comments and changes', about: pagesReviewer, pick: askPagesReviewer }]
        },
        {
          title: 'Ribbon and toolbar',
          group: 'Display',
          drawing: 'ribbon',
          items: [
            { caption: 'Show the Developer tab', isInList: true, current: isPagesDeveloperTabShown, pick: () => showPagesDeveloperTab(!isPagesDeveloperTabShown()) },
            { caption: 'Customise the ribbon', about: 'Change the tabs and make your own', pick: () => customisePagesRibbon() }
          ]
        }
      ],
      facts: () => {
        const words = readPagesFinalText(() => editor.innerText).match(/\S+/g) || [];
        return [
          ['Pages', String(editor.querySelectorAll('.pages-document-page').length || 1)],
          ['Words', String(words.length)]
        ];
      },
      compatibility: () => normalisePagesImportWarnings(activeDoc().importWarnings),
      templates: {
        items: window.BrightdeskPagesTemplates.items,
        build: window.BrightdeskPagesTemplates.build,
        alwaysLight: true,
        // Templates someone imported. One opens as a new document, through the same checks as any Word file.
        own: window.brightdesk.templates && {
          list: () => window.brightdesk.templates.list(),
          import: () => window.brightdesk.templates.import(),
          open: id => openFile(() => window.brightdesk.templates.open(id)),
          preview: id => window.brightdesk.templates.preview(id),
          remove: id => window.brightdesk.templates.remove(id),
          findOnline: () => window.brightdesk.templates.findOnline()
        }
      },
      documents: {
        store: 'brightdesk-pages-documents',
        caption: 'Blank document',
        read: readPagesDocument,
        isBlank: text => !pageHasRecoverableState(JSON.parse(text)),
        blank: () => showPagesDocument(clone(defaults.pages)),
        restore: text => showPagesDocument(JSON.parse(text)),
        open: openFile
      }
    },
    {
      name: 'Brightdesk Pages',
      subject: () => $('doc-title').value || 'Document',
      saveWord: () => window.BrightdeskWindowWords.say(pagesSaveWord),
      showMessage: setStatus,
      finishWork: async () => {
        if (pagesSaveWord !== 'Not saved') return true;
        return confirm('This document has changes that are not saved yet. Save them and go on?') && executePagesQuickCommand('save');
      },
      changed: persist,
      save: () => executePagesQuickCommand('save'),
      savePdf: exportPdf,
      email: emailPagesDocument,
      themes: [
        ['light', 'Light'],
        ['dark', 'Dark'],
        ['system', 'Match my computer']
      ].map(([id, caption]) => ({
        caption,
        current: () => state.theme === id,
        pick: () => setPagesTheme(id)
      })),
      behind: () => [$('workspace')],
      // Like Word: the cursor is in the document, so typing can start straight away.
      toWork: () => editor.focus()
    }
  );
}
