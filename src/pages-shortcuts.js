// The keyboard shortcuts of Brightdesk Pages. They follow the keys people already know from similar programs.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.BrightdeskPagesShortcuts = api;
    root.BrightdeskShortcuts.begin({
      name: 'Brightdesk Pages',
      groups: api.groups,
      window: {
        tabs: () => ribbonTabs.pages,
        currentTab: () => state.ribbonTab,
        openTab: id => selectPagesRibbonTab(id),
        hideRibbon: () => togglePagesRibbon(),
        work: '#editor',
        // A shortcut works on what is selected now, not on what was selected for the last button.
        beforeShortcut: () => rememberPagesEditorSelection(),
        say: words => setStatus(words)
      }
    });
  }
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Shift+F3 goes round the three kinds of letters, starting from what is selected.
  function nextCase() {
    const words = String(window.getSelection());
    if (!words.trim()) return setStatus('Select some text first.');
    const letters = words.replace(/[^\p{L}]/gu, '');
    const kind = letters === letters.toUpperCase() ? 'lower' : letters === letters.toLowerCase() ? 'title' : 'upper';
    changePagesCase(kind);
  }
  function spacing(value) {
    styleSelectedPagesBlocks(block => {
      block.style.lineHeight = value;
    });
  }
  const heading = level => changePagesText('formatBlock', `H${level}`);
  function goToPage() {
    const pages = [...editor.querySelectorAll('.pages-document-page')];
    const number = makePagesField('Page number', '1');
    number.input.type = 'number';
    number.input.min = '1';
    number.input.max = String(pages.length);
    openPagesDialog({
      title: 'Go to a page',
      content: [number.label],
      action: 'Go',
      onAction: () => pages[Math.min(pages.length, Math.max(1, Math.round(Number(number.input.value)) || 1)) - 1]?.scrollIntoView({ block: 'start' })
    });
  }

  const groups = [
    {
      name: 'Text',
      entries: [
        { keys: 'Mod+B', does: 'Bold', press: 'Bold' },
        { keys: 'Mod+I', does: 'Italic', press: 'Italic' },
        { keys: 'Mod+U', does: 'Underline', press: 'Underline' },
        { keys: 'Mod+=', does: 'Subscript', press: 'Subscript' },
        { keys: ['Mod+Shift+=', 'Mod++'], does: 'Superscript', press: 'Superscript' },
        { keys: ['Mod+Shift+.', 'Mod+]'], does: 'Larger text', press: 'Larger text' },
        { keys: ['Mod+Shift+,', 'Mod+['], does: 'Smaller text', press: 'Smaller text' },
        { keys: 'Mod+Space', does: 'Clear formatting', press: 'Clear formatting' },
        { keys: 'Shift+F3', does: 'Change between lowercase, UPPERCASE and Capitals', run: nextCase },
        { keys: 'Mod+Shift+A', does: 'All capital letters', run: () => changePagesCase('upper') },
        { keys: 'Mod+Shift+X', does: 'Strikethrough', press: 'Strikethrough' },
        { keys: 'Mod+Alt+C', does: 'Copy how text looks', press: 'Format painter' },
        { keys: 'Mod+Alt+H', does: 'Highlight colour', press: 'Highlight colour' }
      ]
    },
    {
      name: 'Paragraphs',
      entries: [
        { keys: 'Mod+L', does: 'Align left', press: 'Align left' },
        { keys: 'Mod+E', does: 'Centre', press: 'Centre' },
        { keys: 'Mod+R', does: 'Align right', press: 'Align right' },
        { keys: 'Mod+J', does: 'Justify', press: 'Justify' },
        { keys: 'Mod+M', does: 'Increase indent', press: 'Increase indent' },
        { keys: 'Mod+Shift+M', does: 'Decrease indent', press: 'Decrease indent' },
        { keys: 'Mod+Shift+L', does: 'Bullets', press: 'Bullets' },
        { keys: 'Mod+1', does: 'Single line spacing', run: () => spacing('1') },
        { keys: 'Mod+5', does: '1.5 line spacing', run: () => spacing('1.5') },
        { keys: 'Mod+2', does: 'Double line spacing', run: () => spacing('2') },
        { keys: 'Mod+Shift+N', does: 'Normal style', press: 'Apply Normal paragraph style' },
        { keys: 'Mod+Alt+1', does: 'Heading 1', run: () => heading(1) },
        { keys: 'Mod+Alt+2', does: 'Heading 2', run: () => heading(2) },
        { keys: 'Mod+Alt+3', does: 'Heading 3', run: () => heading(3) },
        { keys: 'Mod+Shift+8', does: 'Show paragraph marks', press: 'Show paragraph marks' },
        { keys: 'Tab', does: 'Go to the next tab stop, table box or list level', builtIn: true },
        { keys: 'Shift+Tab', does: 'Back to the table box or list level before', builtIn: true }
      ]
    },
    {
      name: 'Add to the document',
      entries: [
        { keys: 'Mod+Enter', does: 'Page break', builtIn: true },
        { keys: 'Mod+Shift+Enter', does: 'Column break', run: () => insertPagesColumnBreak() },
        { keys: 'Shift+Enter', does: 'New line in the same paragraph', builtIn: true },
        { keys: 'Mod+K', does: 'Link', press: 'Link' },
        { keys: 'Mod+Shift+F5', does: 'Bookmark', run: () => openPagesBookmarks() },
        { keys: 'F3', does: 'Put in the Quick Part whose name is in front of the cursor', run: () => insertPagesPartHere() },
        { keys: 'Alt+F3', does: 'Save the chosen text as a Quick Part', run: () => savePagesPart() },
        { keys: 'Alt+Shift+X', does: 'Mark the chosen words for the index', run: () => markPagesIndexEntry() },
        { keys: 'Alt+=', does: 'Equation', press: 'Equation' },
        { keys: 'Alt+F1', does: 'Chart', press: 'Chart' },
        { keys: 'Mod+Alt+F', does: 'Footnote', run: () => editPagesFootnote() },
        { keys: 'Mod+Alt+D', does: 'Endnote', press: 'Endnote' },
        { keys: 'Alt+Shift+P', does: 'Page number', press: 'Page number' },
        { keys: 'Alt+Shift+D', does: "Today's date", run: () => insertPagesText(new Date().toLocaleDateString()) },
        { keys: 'Alt+Shift+T', does: 'The time now', run: () => insertPagesText(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) },
        { keys: 'Mod+Shift+Space', does: 'Space that does not break', run: () => insertPagesText('\u00a0') },
        { keys: 'Mod+Alt+-', does: 'Long dash', run: () => insertPagesText('\u2014') },
        { keys: 'Mod+Alt+.', does: 'Three dots', run: () => insertPagesText('\u2026') },
        { keys: 'Mod+Alt+R', does: 'Registered sign', run: () => insertPagesText('\u00ae') },
        { keys: 'Mod+Alt+T', does: 'Trade mark sign', run: () => insertPagesText('\u2122') },
        { keys: 'Mod+Alt+G', does: 'Copyright sign', run: () => insertPagesText('\u00a9') }
      ]
    },
    {
      name: 'Find and review',
      entries: [
        { keys: 'Mod+F', does: 'Find', builtIn: true },
        { keys: 'Mod+H', does: 'Replace', run: () => openPagesFindPanel(true) },
        { keys: ['Mod+G', 'F5'], does: 'Go to a page', run: goToPage },
        { keys: 'F7', does: 'Spell check', press: 'Spell check' },
        { keys: 'Alt+F7', does: 'Grammar', press: 'Grammar' },
        { keys: 'Shift+F7', does: 'Thesaurus', press: 'Thesaurus' },
        { keys: 'Mod+Alt+M', does: 'New comment', press: 'New comment' },
        { keys: 'Mod+Shift+E', does: 'Track changes', press: 'Track changes' },
        { keys: 'Mod+Shift+G', does: 'Word count', run: () => showPagesWordCount() },
        { keys: 'Mod+Alt+Space', does: 'Read aloud', press: 'Read aloud' },
        { keys: 'Mod+A', does: 'Select all', builtIn: true }
      ]
    },
    {
      name: 'Letters to many people',
      entries: [
        { keys: 'Alt+Shift+E', does: 'Select recipients', press: 'Select recipients' },
        { keys: 'Alt+Shift+F', does: 'Insert merge field', press: 'Insert merge field' },
        { keys: 'Alt+Shift+K', does: 'Preview letters', press: 'Preview letters' },
        { keys: 'Alt+Shift+N', does: 'Finish and merge', press: 'Finish & merge' }
      ]
    },
    {
      name: 'View',
      entries: [
        { keys: 'Mod+Alt+P', does: 'Print layout', press: 'Print layout' },
        { keys: 'Mod+Alt+O', does: 'Outline', press: 'Outline' },
        { keys: 'Mod+Alt+N', does: 'Draft', press: 'Draft' },
        { keys: 'Mod+Alt+S', does: 'Split the window', run: () => togglePagesSplit() },
        { keys: 'Mod+0', does: 'Zoom to 100%', press: '100%' },
        { keys: 'Alt+F8', does: 'Macros', run: () => window.BrightdeskMacros.showList() },
        { keys: 'Mod+N', does: 'New document', builtIn: true }
      ]
    }
  ];
  return Object.freeze({ groups });
});
