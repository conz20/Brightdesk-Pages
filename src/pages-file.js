/* global $, editor, state, activeDoc, clone, defaults, pageLayout, persist, render, serializePagesDocument, pageHasRecoverableState, ensurePagesWordCraftDocumentId, clearPageRecoverySnapshot, savePagesNow, executePagesQuickCommand, openFile, saveProject, exportPdf, emailPagesDocument, applyPageLayout, renderToolbar, setPagesTheme, setStatus, pagesSaveWord, readPagesFinalText */
/* exported arrangePagesFileArea, openPagesFileArea */
// The File area of Pages: new and recent documents, saving, and the Print page.

const PAGES_PAPER_MARGINS = ['normal', 'narrow', 'moderate', 'wide'];
let pagesFileArea = null;

const readPagesDocument = () => {
  activeDoc().html = serializePagesDocument();
  activeDoc().title = $('doc-title').value;
  return JSON.stringify(state.docs.pages);
};

async function showPagesDocument(document) {
  await clearPageRecoverySnapshot();
  state.docs.pages = document;
  ensurePagesWordCraftDocumentId(state.docs.pages);
  state.ribbonTab = 'home';
  savePagesNow();
  render();
}

// Paper, direction and margins belong to the document, so the Print page changes the document itself.
const pagesPaper = {
  papers: ['A4', 'Letter', 'Legal'],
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

function openPagesFileArea(page) {
  readPagesDocument();
  persist();
  pagesFileArea.open(page);
}

function arrangePagesFileArea() {
  // The shared File page and bottom bar menu use this name. Pages has its own colours, which follow dark mode.
  document.documentElement.style.setProperty('--bd-ribbon', 'var(--pl-ribbon)');
  pagesFileArea = window.BrightdeskFileArea.forWindow(
    {
      paper: pagesPaper,
      exportCaption: 'Save as Word document…',
      exportAbout: 'Opens in Word and other word processors. Comments and tracked changes are kept.',
      facts: () => {
        const words = readPagesFinalText(() => editor.innerText).match(/\S+/g) || [];
        return [
          ['Pages', String(editor.querySelectorAll('.pages-document-page').length || 1)],
          ['Words', String(words.length)]
        ];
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
      saveWord: () => pagesSaveWord,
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
      behind: () => [$('workspace')]
    }
  );
}
