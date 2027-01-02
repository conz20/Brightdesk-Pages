// Macros in Brightdesk Pages: what the shared macro window has to know about writing in a document.
// Loaded after the shortcuts and before app.js, whose helpers it uses once the window has started.
/* global pagesParts, openPagesNewField, openPagesGuard, pagesGuardMode, state, editor, ribbonTabs, renderToolbar, selectPagesRibbonTab, openPagesDialog, setStatus, putPagesCaretBack, rememberPagesEditorSelection, selectAllPagesText, ribbonGroup, pagesTool */
/* exported startPagesMacros, addPagesMacroTools, addPagesFormTools */

function startPagesMacros() {
  // Everything that watches typing (Track Changes, a font waiting at the cursor, corrections) sees these letters as typed ones.
  const says = (type, data = null) =>
    editor.dispatchEvent(
      new InputEvent('beforeinput', {
        inputType: type,
        data,
        bubbles: true,
        cancelable: true
      })
    );
  const edit = (type, command, data) => !says(type, data) || document.execCommand(command, false, data);
  function typeLetter(letter) {
    if (letter === '\v') return edit('insertLineBreak', 'insertLineBreak');
    if (letter !== '\n') return !says('insertText', letter) || window.BrightdeskPagesTypingWindow.write(letter);
    const isFree = editor.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        bubbles: true,
        cancelable: true
      })
    );
    return !isFree || edit('insertParagraph', 'insertParagraph');
  }
  const here = () => {
    if (editor.contains(window.getSelection()?.anchorNode)) editor.focus();
    else putPagesCaretBack();
  };

  window.BrightdeskMacros.start({
    store: 'brightdesk-pages-macros',
    groups: window.BrightdeskPagesShortcuts.groups,
    work: '#editor',
    writes: true,
    undoButtons: ':is([data-pages-command="undo"], [data-pages-command="redo"])',
    dialog: openPagesDialog,
    say: words => setStatus(words),
    tabs: () => ribbonTabs.pages,
    currentTab: () => state.ribbonTab,
    openTab: id => selectPagesRibbonTab(id),
    redraw: () => renderToolbar(),
    // A button works on what is chosen now, not on what was chosen for the last one.
    before: () => rememberPagesEditorSelection(),
    backToWork: putPagesCaretBack,
    steps: {
      write: ({ text }) => {
        here();
        return [...text].every(letter => typeLetter(letter) !== false);
      },
      erase: ({ by, back, times }) => {
        here();
        const type = `delete${by === 'word' ? 'Word' : 'Content'}${back ? 'Backward' : 'Forward'}`;
        for (let count = 0; count < times; count += 1) {
          if (!says(type)) continue;
          const selection = window.getSelection();
          if (by === 'word' && selection.isCollapsed) selection.modify('extend', back ? 'backward' : 'forward', 'word');
          document.execCommand(back ? 'delete' : 'forwardDelete');
        }
      },
      move: ({ by, back, extend, times }) => {
        here();
        if (by === 'all') selectAllPagesText();
        else for (let count = 0; count < times; count += 1) window.getSelection().modify(extend ? 'extend' : 'move', back ? 'backward' : 'forward', by);
        rememberPagesEditorSelection();
      }
    }
  });
}

// The boxes to fill in, each with a button of its own, and what keeps the rest of a form from being changed.
const PAGES_FORM_ICONS = { text: 'formText', tick: 'formTick', list: 'formList', date: 'calendar' };
function addPagesFormTools(toolbar) {
  const place = ribbonGroup(toolbar, 'Box to fill in');
  Object.entries(pagesParts.FIELDS).forEach(([kind, caption]) => pagesTool(place, { icon: PAGES_FORM_ICONS[kind], caption, size: 'large', action: () => openPagesNewField(kind) }));
  pagesTool(ribbonGroup(toolbar, 'Protect'), {
    icon: 'lock',
    caption: 'Protection',
    hint: 'Choose what may be changed in this document',
    size: 'large',
    pressed: Boolean(pagesGuardMode()),
    action: openPagesGuard
  });
}

function addPagesMacroTools(toolbar) {
  const place = ribbonGroup(toolbar, 'Macros');
  window.BrightdeskMacros.addTools(({ disabled, ...choices }) =>
    pagesTool(place, {
      size: 'large',
      ...choices,
      unavailable: disabled ? choices.caption : ''
    })
  );
}
