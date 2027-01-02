// Own styles, tab stops, lists on several levels, sources and links to other places, in the window. Nothing here runs on load.
/* global $, editor, state, activeDoc, t, launchAppId, pageLayout, persist, renderToolbar, setStatus, ribbonGroup, pagesTool, pagesToolStack, openPagesMenu, openPagesDialog, makePagesElement, makePagesField, makePagesChoice, makePagesColour, pagesRow, selectedPagesBlocks, putPagesCaretBack, rememberPagesEditorSelection, finishPagesFormattingChange, insertPagesInline, changePagesText, collectPagesTocEntries, schedulePagesPagination */
/* exported pagesExtrasOf, applyPagesExtras, addPagesOwnStyles, openPagesLevelsMenu, openPagesTabs, addPagesReferenceTools, refreshPagesExtras, layoutPagesTabs, arrangePagesExtras, pagesOwnStyleId */
const pagesExtras = window.BrightdeskPagesExtras;
const PAGES_CM = 96 / 2.54;

const pagesExtrasOf = doc => pagesExtras.normalizeExtras(doc?.extras);
const pagesExtrasNow = () => pagesExtrasOf(activeDoc()) || { styles: [], sources: [], citing: 'apa' };
const freshPagesId = () => [...window.crypto.getRandomValues(new Uint8Array(5))].map(value => value.toString(16).padStart(2, '0')).join('');

function savePagesExtras(change) {
  const next = pagesExtras.normalizeExtras({ ...pagesExtrasNow(), ...change });
  if (next) activeDoc().extras = next;
  else delete activeDoc().extras;
  applyPagesExtras();
  finishPagesFormattingChange();
  renderToolbar();
}

/* ---------- own styles ---------- */
let pagesOwnSheet = null;
// The styles of this document as rules for the screen and for paper.
function applyPagesExtras() {
  if (launchAppId !== 'pages') return;
  if (!pagesOwnSheet) {
    pagesOwnSheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, pagesOwnSheet];
  }
  const { styles } = pagesExtrasNow();
  pagesOwnSheet.replaceSync(pagesExtras.styleSheet(styles));
  window.BrightdeskPagesOwnStyle = id => styles.find(style => style.id === id);
  showPagesGuard();
}
const pagesOwnStyleId = block => /^pages-own-([a-z0-9]+)$/.exec(block?.className || '')?.[1] || '';

function usePagesOwnStyle(id) {
  const blocks = selectedPagesBlocks();
  if (!blocks.length) return setStatus('Click in some document text first.');
  blocks.forEach(block => {
    if (block.tagName === 'LI') return;
    let paragraph = block;
    if (block.tagName !== 'P') {
      paragraph = document.createElement('p');
      paragraph.append(...block.childNodes);
      block.replaceWith(paragraph);
    }
    paragraph.className = `pages-own-${id}`;
  });
  finishPagesFormattingChange();
  setStatus('Style applied');
}

const pagesHex = colour => {
  const parts = /(\d+),\s*(\d+),\s*(\d+)/.exec(colour);
  return parts
    ? `#${parts
        .slice(1, 4)
        .map(part => Number(part).toString(16).padStart(2, '0'))
        .join('')}`
    : '#1f1f24';
};
// What the paragraph with the cursor looks like, as a start for a new style.
function readPagesParagraphLook() {
  const block = selectedPagesBlocks()[0] || editor.querySelector('p');
  if (!block) return {};
  const words = getComputedStyle(block.querySelector('span, b, strong, i, em') || block);
  const whole = getComputedStyle(block);
  return {
    font: words.fontFamily.split(',')[0].replace(/["']/g, ''),
    size: Math.round(parseFloat(words.fontSize) * 1.5) / 2,
    bold: Number(words.fontWeight) >= 600,
    italic: words.fontStyle === 'italic',
    underline: words.textDecorationLine.includes('underline'),
    colour: pagesHex(words.color),
    align: ['center', 'right', 'justify'].includes(whole.textAlign) ? whole.textAlign : 'left'
  };
}

function openPagesStyle(style) {
  const start = style || readPagesParagraphLook();
  const name = makePagesField('Name', style?.name || '');
  name.input.maxLength = 40;
  const fonts = [...document.querySelectorAll('.pages-font-family-select option')].map(option => option.value).filter(Boolean);
  const font = makePagesChoice(
    'Font',
    [...new Set([start.font, ...fonts].filter(Boolean))].map(one => [one, one]),
    start.font || fonts[0]
  );
  const size = makePagesField('Size', String(start.size || 11));
  Object.assign(size.input, {
    type: 'number',
    min: '1',
    max: '400',
    step: '0.5'
  });
  const colour = makePagesColour('Colour', start.colour || '#1f1f24');
  const align = makePagesChoice(
    'Alignment',
    Object.entries({
      left: 'Left',
      center: 'Centre',
      right: 'Right',
      justify: 'Justify'
    }),
    start.align || 'left'
  );
  const spacing = makePagesChoice(
    'Line spacing',
    [['', 'As the document'], ...[1, 1.15, 1.5, 2].map(value => [String(value), String(value)])],
    String(start.spacing || '')
  );
  const gaps = { before: 'Space before', after: 'Space after' };
  const spaces = Object.entries(gaps).map(([side, caption]) =>
    makePagesChoice(
      caption,
      [['', 'As the document'], ...[0, 6, 12, 24, 48].map(value => [String(value), value ? `${value * 0.75} pt` : 'None'])],
      String(start[side] ?? '')
    )
  );
  const marks = Object.entries({
    bold: 'Bold',
    italic: 'Italic',
    underline: 'Underline'
  }).map(([id, caption]) => {
    const label = makePagesElement('label', { className: 'pages-tick' });
    const box = makePagesElement('input', {
      type: 'checkbox',
      checked: Boolean(start[id])
    });
    label.append(box, caption);
    return { id, label, box };
  });
  const ticks = makePagesElement('div', { className: 'pages-ticks' });
  ticks.append(...marks.map(mark => mark.label));
  const number = select => (select.value === '' ? undefined : Number(select.value));
  const read = () => ({
    id: style?.id || freshPagesId(),
    name: name.input.value,
    font: font.select.value,
    size: Number(size.input.value),
    colour: colour.read(),
    align: align.select.value,
    spacing: number(spacing.select),
    before: number(spaces[0].select),
    after: number(spaces[1].select),
    ...Object.fromEntries(marks.map(mark => [mark.id, mark.box.checked]))
  });
  const sample = makePagesElement('p', {
    className: 'pages-style-try',
    text: 'The quick brown fox jumps over the lazy dog.'
  });
  const show = () => {
    const now = read();
    Object.assign(sample.style, {
      fontFamily: `"${now.font}"`,
      fontSize: `${Math.min(48, now.size || 11)}pt`,
      fontWeight: now.bold ? '700' : '400',
      fontStyle: now.italic ? 'italic' : 'normal',
      textDecoration: now.underline ? 'underline' : 'none',
      color: now.colour,
      textAlign: now.align
    });
  };
  const dialog = openPagesDialog({
    title: style ? `Change “${style.name}”` : 'New style',
    content: [
      name.label,
      sample,
      pagesRow(font.label, size.label, colour.label),
      ticks,
      pagesRow(align.label, spacing.label, spaces[0].label, spaces[1].label)
    ],
    action: 'Save',
    onAction: () => {
      const made = pagesExtras.readStyle(read());
      if (!made) return 'Give the style a name.';
      const others = pagesExtrasNow().styles.filter(one => one.id !== made.id);
      if (others.some(one => one.name.toLocaleLowerCase() === made.name.toLocaleLowerCase())) return 'There is already a style with that name.';
      return () => {
        const { styles } = pagesExtrasNow();
        savePagesExtras({
          styles: style ? styles.map(one => (one.id === made.id ? made : one)) : [...styles, made]
        });
        if (!style) usePagesOwnStyle(made.id);
        setStatus(style ? 'Style changed everywhere it is used' : 'Style saved with this document');
      };
    }
  });
  dialog.classList.add('is-wide');
  dialog.addEventListener('input', show);
  dialog.addEventListener('change', show);
  show();
  name.input.focus();
}

function deletePagesStyle(style) {
  editor.querySelectorAll(`.pages-own-${style.id}`).forEach(block => block.removeAttribute('class'));
  savePagesExtras({
    styles: pagesExtrasNow().styles.filter(one => one.id !== style.id)
  });
  setStatus(`“${style.name}” was deleted. Its text is in the Normal style now.`);
}

// The person's own styles stand behind the ready-made ones in the gallery.
function addPagesOwnStyles(toolbar) {
  const { styles } = pagesExtrasNow();
  const gallery = toolbar.querySelector('.pages-style-options');
  styles.forEach(style => {
    const button = makePagesElement('button', {
      type: 'button',
      className: 'pages-style-preview',
      title: `Apply ${style.name}`
    });
    button.dataset.style = `own-${style.id}`;
    button.setAttribute('aria-label', `Apply ${style.name} paragraph style`);
    const sample = makePagesElement('span', {
      className: 'pages-style-sample',
      text: 'AaBbCcDd'
    });
    Object.assign(sample.style, {
      fontFamily: style.font ? `"${style.font}"` : '',
      fontWeight: style.bold ? '700' : '400',
      fontStyle: style.italic ? 'italic' : 'normal',
      textDecoration: style.underline ? 'underline' : '',
      fontSize: `${Math.max(10, Math.min(17, style.size || 11))}px`
    });
    button.append(
      sample,
      makePagesElement('span', {
        className: 'pages-style-label',
        text: style.name
      })
    );
    button.addEventListener('pointerdown', () => rememberPagesEditorSelection(true));
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => usePagesOwnStyle(style.id));
    gallery.append(button);
  });
  pagesTool(gallery.parentElement.querySelector('.ribbon-command-row'), {
    icon: 'styleSet',
    caption: 'My styles',
    hint: 'Make, change or delete your own styles',
    size: 'large',
    menu: true,
    action: button =>
      openPagesMenu(
        button,
        'My styles',
        [
          {
            caption: 'New style from this paragraph…',
            pick: () => openPagesStyle()
          },
          ...styles.flatMap(style => [
            {
              caption: `Change “${style.name}”…`,
              pick: () => openPagesStyle(style)
            },
            {
              caption: `Delete “${style.name}”`,
              pick: () => deletePagesStyle(style)
            }
          ])
        ],
        'pages-menu-setup'
      )
  });
}

/* ---------- lists on several levels ---------- */
function setPagesLevels(scheme) {
  const listAt = () => {
    const node = window.getSelection().anchorNode;
    let list = (node?.nodeType === Node.TEXT_NODE ? node.parentElement : node)?.closest('ol, ul');
    while (list?.parentElement.closest('ol, ul')) list = list.parentElement.closest('ol, ul');
    return list && editor.contains(list) ? list : null;
  };
  putPagesCaretBack();
  let list = listAt();
  if (!list || list.tagName !== 'OL') {
    changePagesText('insertOrderedList');
    list = listAt();
  }
  if (!list || list.tagName !== 'OL') return setStatus('Click in the lines that should be numbered first.');
  if (scheme) list.setAttribute('data-pages-levels', scheme);
  else list.removeAttribute('data-pages-levels');
  finishPagesFormattingChange();
  setStatus('Press Tab to go a level further in, and Shift+Tab to come back');
}
function openPagesLevelsMenu(button) {
  const now = window.getSelection().anchorNode?.parentElement?.closest('ol[data-pages-levels]')?.dataset.pagesLevels;
  openPagesMenu(
    button,
    'List on several levels',
    Object.entries({
      decimal: '1.  1.1  1.1.1',
      outline: '1.  a.  i.',
      chapters: 'I.  A.  1.'
    }).map(([scheme, caption]) => ({
      caption,
      current: now === scheme,
      pick: () => setPagesLevels(scheme)
    })),
    'pages-menu-setup'
  );
}

/* ---------- tabs ---------- */
const PAGES_TAB = '<span class="pages-tab">\t</span>\u200b';
const pagesTabsOf = block => pagesExtras.readTabs(block?.getAttribute('data-pages-tabs')) || [];

// Gives every tab the width that takes the words after it to their stop.
function layoutPagesTabs() {
  const zoom = state.editorZoom / 100;
  for (const block of new Set([...editor.querySelectorAll('.pages-tab')].map(tab => tab.closest('p,h1,h2,h3,li,blockquote,td,th,div')))) {
    const style = getComputedStyle(block);
    // A stop past the edge counts as the edge, for example after the margins were changed.
    const edge = block.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const stops = pagesTabsOf(block).map(stop => ({ ...stop, at: Math.min(stop.at, edge) }));
    const start = block.getBoundingClientRect().left / zoom + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const tabs = [...block.querySelectorAll('.pages-tab')];
    tabs.forEach((tab, at) => {
      // Words typed right behind a tab belong to the text.
      const typed = tab.textContent.replace('\t', '');
      if (typed) {
        tab.textContent = '\t';
        tab.after(typed);
      }
      tab.style.width = '1px';
      const from = tab.getBoundingClientRect().left / zoom - start;
      const words = document.createRange();
      words.setStartAfter(tab);
      const next = tabs[at + 1];
      if (next) words.setEndBefore(next);
      else words.setEnd(block, block.childNodes.length);
      const first = words.getClientRects()[0];
      const line = [...words.getClientRects()].filter(box => first && Math.abs(box.top - first.top) < 4);
      const after = line.length ? (Math.max(...line.map(box => box.right)) - Math.min(...line.map(box => box.left))) / zoom : 0;
      const text = words.toString();
      const point = text.search(/[.,]\d*\D*$/);
      const { width, leader } = pagesExtras.tabWidth(stops, from, {
        after,
        beforePoint: point < 0 ? after : after * (point / Math.max(1, text.replace(/\u200b/g, '').length))
      });
      tab.style.width = `${Math.round(width * 100) / 100}px`;
      if (leader) tab.setAttribute('data-pages-leader', leader);
      else tab.removeAttribute('data-pages-leader');
    });
  }
}

function setPagesTabs(stops) {
  const written = pagesExtras.writeTabs(stops);
  const blocks = selectedPagesBlocks();
  if (!blocks.length) return setStatus('Click in some document text first.');
  blocks.forEach(block => (written ? block.setAttribute('data-pages-tabs', written) : block.removeAttribute('data-pages-tabs')));
  layoutPagesTabs();
  finishPagesFormattingChange();
  drawPagesTabMarks();
}

function openPagesTabs() {
  const stops = pagesTabsOf(selectedPagesBlocks()[0]).map(stop => ({
    ...stop
  }));
  const list = makePagesElement('div', { className: 'pages-tab-list' });
  const addRow = stop => {
    const at = makePagesField('Place (cm)', (stop.at / PAGES_CM).toFixed(1));
    Object.assign(at.input, {
      type: 'number',
      min: '0.1',
      max: '40',
      step: '0.1'
    });
    const kind = makePagesChoice('Kind', Object.entries(pagesExtras.TAB_KINDS), stop.kind);
    const leader = makePagesChoice('Filled with', Object.entries(pagesExtras.LEADERS), stop.leader || '');
    const remove = makePagesElement('button', {
      type: 'button',
      text: 'Remove'
    });
    const row = pagesRow(at.label, kind.label, leader.label, remove);
    row.classList.add('pages-tab-row');
    row.read = () => ({
      at: Number(at.input.value) * PAGES_CM,
      kind: kind.select.value,
      leader: leader.select.value
    });
    remove.addEventListener('click', () => row.remove());
    list.append(row);
    return at.input;
  };
  stops.forEach(addRow);
  const add = makePagesElement('button', {
    type: 'button',
    text: 'Add a tab stop'
  });
  add.addEventListener('click', () => {
    const last = list.lastElementChild?.read().at || 0;
    addRow({ at: last + PAGES_CM * 4, kind: 'l', leader: '' }).focus();
  });
  if (!stops.length) addRow({ at: PAGES_CM * 4, kind: 'l', leader: '' });
  const dialog = openPagesDialog({
    title: 'Tab stops',
    content: [
      makePagesElement('p', {
        text: 'Where the Tab key takes the words in this paragraph. You can also click on the ruler.'
      }),
      list,
      add
    ],
    action: 'Save',
    onAction: () => {
      const wanted = [...list.children].map(row => row.read());
      if (wanted.some(stop => !(stop.at > 0 && stop.at <= 40 * PAGES_CM))) return 'A tab stop has to be between 0.1 and 40 centimetres.';
      return () => setPagesTabs(wanted);
    }
  });
  dialog.classList.add('is-wide');
}

function drawPagesTabMarks() {
  const ruler = $('pages-ruler');
  if (!ruler || ruler.hidden) return;
  ruler.querySelectorAll('.pages-tab-mark').forEach(mark => mark.remove());
  const node = window.getSelection()?.anchorNode;
  const block = (node?.nodeType === Node.TEXT_NODE ? node.parentElement : node)?.closest?.('[data-pages-tabs]');
  if (!block || !editor.contains(block)) return;
  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  const margin = pageLayout.PAGE_MARGINS[settings.margin];
  const stops = pagesTabsOf(block);
  stops.forEach(stop => {
    const mark = makePagesElement('button', {
      type: 'button',
      className: `pages-tab-mark is-${stop.kind}`,
      title: `${pagesExtras.TAB_KINDS[stop.kind]} tab at ${(stop.at / PAGES_CM).toFixed(1)} cm. Click to remove`
    });
    mark.setAttribute('aria-label', mark.title);
    mark.tabIndex = -1;
    mark.style.left = `${margin + stop.at}px`;
    mark.addEventListener('mousedown', event => event.preventDefault());
    mark.addEventListener('click', event => {
      event.stopPropagation();
      setPagesTabs(stops.filter(one => one !== stop));
    });
    ruler.append(mark);
  });
}

// Tab moves a list line in or out, goes to the next box of a table, and otherwise puts a tab in the text.
function usePagesTabKey(event) {
  if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return;
  const node = window.getSelection().anchorNode;
  const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  if (!element || !editor.contains(element)) return;
  const cell = element.closest('td, th');
  const item = element.closest('li');
  if (!cell && !item && event.shiftKey) return;
  event.preventDefault();
  if (item && editor.contains(item)) {
    document.execCommand(event.shiftKey ? 'outdent' : 'indent');
    finishPagesFormattingChange();
  } else if (cell) {
    const table = cell.closest('table');
    const cells = [...table.querySelectorAll('td, th')];
    let next = cells[cells.indexOf(cell) + (event.shiftKey ? -1 : 1)];
    if (!next && !event.shiftKey) {
      const last = table.rows[table.rows.length - 1];
      const row = last.cloneNode(true);
      [...row.cells].forEach(box => box.replaceChildren(document.createElement('br')));
      last.after(row);
      next = row.cells[0];
      finishPagesFormattingChange();
    }
    if (next) window.getSelection().selectAllChildren(next);
  } else {
    insertPagesInline(PAGES_TAB);
    layoutPagesTabs();
    finishPagesFormattingChange();
  }
}

/* ---------- sources ---------- */
const PAGES_CITING = { apa: 'APA', mla: 'MLA', chicago: 'Chicago' };
const PAGES_SOURCE_KINDS = {
  book: 'Book',
  article: 'Article in a journal',
  web: 'Web page',
  report: 'Report'
};

function openPagesSource(source, then) {
  const kind = makePagesChoice('Kind', Object.entries(PAGES_SOURCE_KINDS), source?.kind || 'book');
  const fields = Object.fromEntries(
    Object.entries({
      authors: 'Authors, with ; between them (Smith, John; Lee, Ann)',
      title: 'Title',
      year: 'Year',
      within: 'Journal or website',
      volume: 'Volume',
      pages: 'Pages',
      publisher: 'Publisher',
      address: 'Web address'
    }).map(([id, caption]) => [id, makePagesField(caption, source?.[id] || '')])
  );
  const show = () => {
    const now = kind.select.value;
    fields.within.label.hidden = !['article', 'web'].includes(now);
    fields.volume.label.hidden = fields.pages.label.hidden = now !== 'article';
    fields.publisher.label.hidden = now === 'article';
  };
  const dialog = openPagesDialog({
    title: source ? 'Change the source' : 'New source',
    content: [
      pagesRow(kind.label, fields.year.label),
      fields.authors.label,
      fields.title.label,
      fields.within.label,
      pagesRow(fields.volume.label, fields.pages.label),
      fields.publisher.label,
      fields.address.label
    ],
    action: 'Save',
    onAction: () => {
      const address = fields.address.input.value.trim();
      const made = pagesExtras.readSource({
        id: source?.id || freshPagesId(),
        kind: kind.select.value,
        ...Object.fromEntries(Object.entries(fields).map(([id, field]) => [id, field.label.hidden ? '' : field.input.value])),
        address: address && !/^https?:\/\//i.test(address) ? `https://${address}` : address
      });
      if (!made) return 'Write the title of the source.';
      return () => {
        const { sources } = pagesExtrasNow();
        savePagesExtras({
          sources: source ? sources.map(one => (one.id === made.id ? made : one)) : [...sources, made]
        });
        then?.(made);
      };
    }
  });
  dialog.classList.add('is-wide');
  kind.select.addEventListener('change', show);
  show();
  fields.authors.input.focus();
}

function citePagesSource(source) {
  putPagesCaretBack();
  const mark = makePagesElement('span', {
    className: 'pages-cite',
    text: pagesExtras.cite(source, pagesExtrasNow().citing)
  });
  mark.setAttribute('data-pages-source', source.id);
  window.getSelection().collapseToEnd();
  insertPagesInline(`${mark.outerHTML}\u200b`, { spaced: true });
  rememberPagesEditorSelection();
  refreshPagesExtras();
  finishPagesFormattingChange();
  setStatus('Citation added');
}

function openPagesCiteMenu(button) {
  openPagesMenu(
    button,
    'Insert citation',
    [
      ...pagesExtras.inOrder(pagesExtrasNow().sources).map(source => ({
        caption: `${pagesExtras.cite(source, 'apa').slice(1, -1)}: ${source.title.slice(0, 50)}`,
        own: true,
        pick: () => citePagesSource(source)
      })),
      {
        caption: 'Add a new source…',
        pick: () => openPagesSource(null, citePagesSource)
      }
    ],
    'pages-menu-fields'
  );
}

function openPagesSources() {
  const list = makePagesElement('div', { className: 'pages-source-list' });
  const { sources, citing } = pagesExtrasNow();
  const dialog = openPagesDialog({ title: 'Sources', content: [list] });
  dialog.classList.add('is-wide');
  const used = id => editor.querySelectorAll(`.pages-cite[data-pages-source="${id}"]`).length;
  pagesExtras.inOrder(sources).forEach(source => {
    const row = makePagesElement('div', { className: 'pages-source' });
    const words = makePagesElement('p', {
      text: pagesExtras
        .reference(source, citing)
        .map(piece => piece.text)
        .join('')
    });
    const change = makePagesElement('button', {
      type: 'button',
      text: 'Change'
    });
    change.addEventListener('click', () => {
      dialog.close();
      openPagesSource(source, openPagesSources);
    });
    const remove = makePagesElement('button', {
      type: 'button',
      text: 'Delete'
    });
    remove.disabled = used(source.id) > 0;
    remove.title = remove.disabled ? 'This source is cited in the text. Take the citation out first.' : '';
    remove.addEventListener('click', () => {
      savePagesExtras({
        sources: pagesExtrasNow().sources.filter(one => one.id !== source.id)
      });
      row.remove();
    });
    row.append(words, change, remove);
    list.append(row);
  });
  if (!sources.length)
    list.append(
      makePagesElement('p', {
        text: 'There are no sources yet. Choose Insert citation, then Add a new source.'
      })
    );
}

function fillPagesBibliography(holder) {
  const { sources, citing } = pagesExtrasNow();
  const cited = new Set([...editor.querySelectorAll('.pages-cite')].map(mark => mark.dataset.pagesSource));
  const entries = pagesExtras.inOrder(sources.filter(source => cited.has(source.id)));
  const lines = entries.map(source => {
    const entry = document.createElement('p');
    pagesExtras.reference(source, citing).forEach(piece => entry.append(piece.italic ? makePagesElement('i', { text: piece.text }) : piece.text));
    return entry;
  });
  const wanted = [
    makePagesElement('h2', {
      text: holder.querySelector('h2')?.textContent || (citing === 'mla' ? 'Works cited' : 'References')
    }),
    ...lines
  ];
  const id = holder.querySelector('h2')?.id;
  if (id) wanted[0].id = id;
  const draft = makePagesElement('div', {});
  draft.append(...wanted);
  if (draft.innerHTML !== holder.innerHTML) holder.replaceChildren(...wanted);
}
function insertPagesBibliography() {
  if (!editor.querySelector('.pages-cite')) return setStatus('Cite a source in the text first.');
  let holder = editor.querySelector('.pages-bibliography');
  if (!holder) {
    holder = makePagesElement('div', { className: 'pages-bibliography' });
    [...editor.querySelectorAll('.pages-document-page')].at(-1).append(holder);
  }
  fillPagesBibliography(holder);
  finishPagesFormattingChange();
  holder.scrollIntoView({ block: 'center' });
  setStatus('The list holds every source that is cited, and keeps itself up to date');
}

/* ---------- links to another place ---------- */
function numberPagesCaptions() {
  const counts = {};
  const captions = [...editor.querySelectorAll('.pages-doc-caption')];
  return captions.map(caption => {
    const first = document.createTreeWalker(caption, NodeFilter.SHOW_TEXT).nextNode();
    const found = /^(\p{L}+) (\d+)/u.exec(first?.data || '');
    if (!found) return { block: caption, label: caption.textContent.slice(0, 40) };
    counts[found[1]] = (counts[found[1]] || 0) + 1;
    const label = `${found[1]} ${counts[found[1]]}`;
    if (found[0] !== label) first.replaceData(0, found[0].length, label);
    return { block: caption, label };
  });
}
const pagesPageOf = block => block.closest('.pages-document-page')?.dataset.pageNumber || '1';

// Numbers, page numbers and names that point at something are written again, so they never go out of date.
function refreshPagesExtras() {
  if (launchAppId !== 'pages') return;
  const captions = numberPagesCaptions();
  editor.querySelectorAll('.pages-ref').forEach(link => {
    const target = editor.querySelector(`[id="${CSS.escape((link.getAttribute('href') || '').slice(1))}"]`);
    const kind = link.dataset.pagesRef;
    let words = 'Missing place';
    if (target)
      words = {
        page: () => pagesPageOf(target),
        number: () => captions.find(one => one.block === target)?.label || target.textContent,
        text: () => target.textContent
      }
        [kind || 'text']()
        .trim();
    if (link.textContent !== words) link.textContent = words || 'Missing place';
  });
  const { sources, citing } = pagesExtrasNow();
  editor.querySelectorAll('.pages-cite').forEach(mark => {
    const source = sources.find(one => one.id === mark.dataset.pagesSource);
    const words = source ? pagesExtras.cite(source, citing, mark.dataset.pagesAt) : '(missing source)';
    if (mark.textContent !== words) mark.textContent = words;
  });
  const holder = editor.querySelector('.pages-bibliography');
  if (holder && !holder.contains(window.getSelection()?.anchorNode)) fillPagesBibliography(holder);
}

function openPagesReference() {
  rememberPagesEditorSelection();
  const places = [
    ...collectPagesTocEntries().map(({ id, level, text }) => ({
      id,
      group: 'Headings',
      label: `${'   '.repeat(level - 1)}${text}`
    })),
    ...numberPagesCaptions().map(({ block, label }) => {
      if (!block.id) block.id = `pages-caption-${freshPagesId()}`;
      return {
        id: block.id,
        group: 'Figures and tables',
        label: block.textContent.slice(0, 80),
        number: label
      };
    })
  ];
  places.push(...pagesBookmarks().map(({ id, name }) => ({ id, group: 'Bookmarks', label: name })));
  if (!places.length) return setStatus('Add a heading, a caption or a bookmark first, so there is something to point at.');
  const list = makePagesElement('select', {
    size: 9,
    className: 'pages-place-list'
  });
  ['Headings', 'Figures and tables', 'Bookmarks'].forEach(group => {
    const part = makePagesElement('optgroup', { label: group });
    part.append(...places.filter(place => place.group === group).map(place => makePagesElement('option', { value: place.id, text: place.label })));
    if (part.children.length) list.append(part);
  });
  list.value = places[0].id;
  const label = makePagesElement('label', { text: 'Point at' });
  label.append(list);
  const kind = makePagesChoice('Show', [], '');
  const show = () => {
    const caption = places.find(place => place.id === list.value)?.number;
    const choices = [...(caption ? [['number', `Its number (${caption})`]] : []), ['text', 'Its words'], ['page', 'The page it is on']];
    kind.select.replaceChildren(...choices.map(([value, text]) => makePagesElement('option', { value, text })));
  };
  list.addEventListener('change', show);
  show();
  openPagesDialog({
    title: 'Cross-reference',
    content: [label, kind.label],
    action: 'Insert',
    onAction: () => {
      const [target, shown] = [list.value, kind.select.value];
      return () => {
        putPagesCaretBack();
        window.getSelection().collapseToEnd();
        const link = makePagesElement('a', {
          className: 'pages-ref',
          text: '1'
        });
        link.setAttribute('href', `#${target}`);
        link.setAttribute('data-pages-ref', shown);
        insertPagesInline(`${link.outerHTML}\u200b`, { spaced: true });
        rememberPagesEditorSelection();
        refreshPagesExtras();
        finishPagesFormattingChange();
        setStatus('Cross-reference added. Hold Ctrl and click it to go there');
      };
    }
  });
}

function addPagesReferenceTools(toolbar) {
  const { citing } = pagesExtrasNow();
  const group = ribbonGroup(toolbar, 'Citations & bibliography');
  pagesTool(group, {
    icon: 'quote',
    caption: 'Insert citation',
    hint: 'Name the book, article or page you used',
    size: 'large',
    menu: true,
    action: openPagesCiteMenu
  });
  const stack = pagesToolStack(group, 'pages-tool-stack');
  pagesTool(stack, {
    icon: 'comments',
    caption: 'Manage sources',
    size: 'small',
    action: openPagesSources
  });
  pagesTool(stack, {
    icon: 'language',
    caption: `Style: ${PAGES_CITING[citing]}`,
    hint: 'How sources are written: APA, MLA or Chicago',
    size: 'small',
    menu: true,
    action: button =>
      openPagesMenu(
        button,
        'Citation style',
        Object.entries(PAGES_CITING).map(([id, caption]) => ({
          caption,
          current: id === citing,
          pick: () => {
            if (!pagesExtrasNow().sources.length) return setStatus('Add a source first.');
            savePagesExtras({ citing: id });
            refreshPagesExtras();
            finishPagesFormattingChange();
          }
        })),
        'pages-menu-setup'
      )
  });
  pagesTool(stack, {
    icon: 'contents',
    caption: 'Bibliography',
    hint: 'List every source you cited',
    size: 'small',
    action: insertPagesBibliography
  });
  pagesTool(ribbonGroup(toolbar, 'Cross-references'), {
    icon: 'link',
    caption: 'Cross-reference',
    hint: 'Point at a heading, figure, table or page. It keeps itself right',
    size: 'large',
    action: openPagesReference
  });
}

function arrangePagesExtras() {
  if (launchAppId !== 'pages') return;
  editor.addEventListener('keydown', usePagesTabKey);
  editor.addEventListener('click', event => {
    const link = event.target.closest?.('a.pages-ref');
    if (!link || !(event.ctrlKey || event.metaKey || (!pagesAdvancedOptions.is('linkKey') && window.getSelection().isCollapsed))) return;
    event.preventDefault();
    editor.querySelector(`[id="${CSS.escape(link.getAttribute('href').slice(1))}"]`)?.scrollIntoView({ block: 'center' });
  });
  document.addEventListener('selectionchange', () => requestAnimationFrame(drawPagesTabMarks));
  const ruler = $('pages-ruler');
  ruler.addEventListener('mousedown', event => event.preventDefault());
  ruler.addEventListener('click', event => {
    const block = selectedPagesBlocks()[0];
    if (!block) return setStatus('Click in a paragraph first, then on the ruler.');
    const zoom = state.editorZoom / 100;
    const margin = pageLayout.PAGE_MARGINS[pageLayout.normalizePageLayout(activeDoc().pageSettings || {}).margin];
    const at = Math.round((event.clientX - ruler.getBoundingClientRect().left) / zoom - margin);
    if (at < 4) return;
    setPagesTabs([...pagesTabsOf(block), { at, kind: 'l', leader: '' }]);
    setStatus('Tab stop added. Press Tab in the text to use it');
  });
}
