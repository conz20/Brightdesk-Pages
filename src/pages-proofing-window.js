/* global $, editor, state, launchAppId, activeDoc, safeHtml, setStatus, serializePagesDocument, showPagesDocument, pagesAutosave, pagesRecipients, pagesDocumentRules, makePagesElement, makePagesField, makePagesChoice, openPagesDialog, insertPagesText, replacePagesTracked, pagesIsTracking, rememberPagesEditorSelection, putPagesCaretBack, finishPagesFormattingChange, changePagesReview, makePagesChange, setPagesMarkup, ribbonGroup, pagesTool, pagesSavedEditorRange, openPagesMenu, usePagesClipboard */
/* exported setPagesSpellingLanguage, arrangePagesProofing, addPagesProofingTools, addPagesEnvelopeTools */
// The Review pane for grammar and synonyms, comparing two documents, and envelopes and labels.

const pagesCompare = window.BrightdeskPagesCompare;
const pagesLabels = window.BrightdeskPagesLabels;
const PAGES_GRAMMAR_KEY = 'brightdesk-pages-grammar';
const PAGES_WORD_BLOCKS = 'p, h1, h2, h3, li, blockquote, td, th';
const PAGES_PROOF_STYLES = `
@media screen {
::highlight(pages-grammar) { text-decoration: underline wavy #2f6fd0 1px; }
::highlight(pages-spelling) { text-decoration: underline wavy #d3302f 1px; }
.pages-checks-spelling #editor::spelling-error, .pages-checks-spelling #editor *::spelling-error { text-decoration: none; }
html.pages-window .pages-proof .pages-proof-line { color: var(--pl-muted); overflow-wrap: anywhere; }
html.pages-window .pages-proof .pages-proof-line b { color: var(--pl-ink); text-decoration: underline wavy #2f6fd0 1px; text-underline-offset: 3px; }
html.pages-window .pages-proof h3 { margin: 6px 0 0; color: var(--pl-ink); font-size: 12px; font-weight: 600; }
html.pages-window .pages-proof-words { display: flex; flex-wrap: wrap; gap: 5px; margin: 0; padding: 0; list-style: none; }
html.pages-window .pages-proof input[type="search"] { box-sizing: border-box; width: 100%; height: 30px; min-height: 0; padding: 0 9px; color: var(--pl-ink); background: var(--pl-field); border: 1px solid var(--pl-line); border-radius: 5px; font: inherit; }
html.pages-window .pages-proof label { display: flex; align-items: center; gap: 7px; font-size: 12.5px; }
.editor table[data-pages-labels] td { box-shadow: inset 0 0 0 1px #cdd0da; }
}
html.pages-window .pages-dialog textarea.pages-address { box-sizing: border-box; width: 100%; min-height: 92px; padding: 8px 10px; resize: vertical; color: var(--pl-ink); background: var(--pl-field); border: 1px solid var(--pl-line); border-radius: 5px; font: inherit; }
@media print { .pages-proof { display: none !important; } }`;

let pagesProofPane = null;
let pagesProofMode = '';
let pagesGrammarAwake = false;
let pagesGrammarTimer = null;
let pagesGrammarRun = 0;
let pagesThesaurusRange = null;
const pagesGrammarKnown = new Map();
const pagesGrammarIgnored = new Set();
const pagesGrammarLocale = () => [state.proofingLanguage, navigator.language].find(code => /^en/i.test(code || '')) || 'en-AU';
const pagesGrammarIsOn = () => localStorage.getItem(PAGES_GRAMMAR_KEY) !== 'off';
function setPagesGrammarOn(on) {
  localStorage.setItem(PAGES_GRAMMAR_KEY, on ? 'on' : 'off');
  refreshPagesGrammar(0);
}
const pagesGrammarKey = problem => `${problem.message}|${problem.text.toLowerCase()}`;

/* ---------- the words of each paragraph ---------- */
// Only words that belong to the block itself: no deleted words, and nothing from a list or drawing inside it.
function pagesBlockWords(block) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const parts = [];
  let text = '';
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (parent.closest(PAGES_WORD_BLOCKS) !== block || parent.closest('del, svg, math, [contenteditable="false"]')) continue;
    parts.push({ node, start: text.length });
    text += node.nodeValue;
  }
  return { block, text, parts };
}
const pagesWordBlocks = root =>
  [...root.querySelectorAll(PAGES_WORD_BLOCKS)].map(pagesBlockWords).filter(({ block, text }) => text.trim() || !block.querySelector(PAGES_WORD_BLOCKS));

function pagesWordRange({ parts }, start, end) {
  const at = (place, last) => {
    const part = last ? parts.find(one => place <= one.start + one.node.length) : parts.findLast(one => place >= one.start);
    return part && [part.node, Math.min(place - part.start, part.node.length)];
  };
  const [from, to] = [at(start, false), at(end, true)];
  if (!from || !to) return null;
  const range = document.createRange();
  range.setStart(...from);
  range.setEnd(...to);
  return range;
}

function selectPagesRange(range) {
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  range.startContainer.parentElement?.scrollIntoView({ block: 'nearest' });
  rememberPagesEditorSelection();
}

function replacePagesWords(range, words) {
  selectPagesRange(range);
  editor.focus({ preventScroll: true });
  selectPagesRange(range);
  if (words) insertPagesText(words);
  else if (pagesIsTracking()) replacePagesTracked(range, '');
  else {
    document.execCommand('delete');
    finishPagesFormattingChange();
  }
}

/* ---------- spelling ---------- */
// The checker of the computer marks only words that somebody types, and Windows does not tell Pages about them.
// So Pages checks English itself, also in a document that was opened. Other languages are left to the built-in checker.
const PAGES_ADDRESS = /@|:\/\/|www\./;
const PAGES_SPELLED_WORD = /[\p{Script=Latin}\p{M}]+(?:['’][\p{Script=Latin}\p{M}]+)*/gu;
// A word of any alphabet, for the built-in checker of other languages. Persian joins parts with \u200c.
const PAGES_ANY_WORD = /[\p{L}\p{M}\u200c]+(?:['’][\p{L}\p{M}\u200c]+)*/gu;
// The corrections of each wrong word, and null for a word that is right.
const pagesSpellingKnown = new Map();
let pagesSpellingLanguage = null;
let pagesSpellingTimer = null;
let pagesSpellingRun = 0;

// The words of a text that can be checked, and where they start. Addresses, codes such as A4 and words in
// capitals, such as NASA, are left alone.
function pagesWordsToCheck(text, kind = PAGES_SPELLED_WORD) {
  const plain = text.replace(/\S+/g, part => (PAGES_ADDRESS.test(part) ? ' '.repeat(part.length) : part));
  return [...plain.matchAll(kind)]
    .map(found => ({ word: found[0], start: found.index, end: found.index + found[0].length }))
    .filter(({ word, start, end }) => word.length > 1 && word.length < 100 && (word !== word.toUpperCase() || word === word.toLowerCase()) && !/[\d_]/.test(`${plain[start - 1] || ''}${plain[end] || ''}`));
}
const plainPagesWord = word => word.replaceAll('’', "'");

function markPagesSpelling(ranges) {
  if (!window.Highlight || !CSS.highlights) return;
  if (ranges.length) CSS.highlights.set('pages-spelling', new window.Highlight(...ranges));
  else CSS.highlights.delete('pages-spelling');
}
async function readPagesSpelling(run) {
  const blocks = pagesWordBlocks(editor).map(words => ({ words, found: pagesWordsToCheck(words.text) }));
  const unknown = [...new Set(blocks.flatMap(({ found }) => found.map(({ word }) => plainPagesWord(word))))].filter(word => !pagesSpellingKnown.has(word));
  for (let at = 0; at < unknown.length; at += 1000) {
    const words = unknown.slice(at, at + 1000);
    const wrong = new Map((await window.brightdesk.checkWords({ words, locale: pagesSpellingLanguage })).map(({ word, fixes }) => [word, fixes]));
    // The document or the language changed meanwhile, and a new check is on its way.
    if (run !== pagesSpellingRun) return;
    words.forEach(word => pagesSpellingKnown.set(word, wrong.get(word) || null));
  }
  // The word that is still being typed is not marked yet.
  const caret = window.getSelection();
  const typing = range => caret.isCollapsed && caret.anchorNode === range.endContainer && caret.anchorOffset === range.endOffset && document.activeElement === editor;
  markPagesSpelling(
    blocks.flatMap(({ words, found }) =>
      found
        .filter(({ word }) => pagesSpellingKnown.get(plainPagesWord(word)))
        .map(({ start, end }) => pagesWordRange(words, start, end))
        .filter(range => range && !typing(range))
    )
  );
}
function refreshPagesSpelling(wait = 400) {
  clearTimeout(pagesSpellingTimer);
  const run = ++pagesSpellingRun;
  if (state.app !== 'pages' || !editor.spellcheck || !pagesSpellingLanguage) return markPagesSpelling([]);
  pagesSpellingTimer = setTimeout(() => void readPagesSpelling(run).catch(error => console.warn('The spelling could not be checked.', error)), wait);
}
// Called when the language for spelling changes. Without a language, the computer marks the words.
function setPagesSpellingLanguage(language) {
  pagesSpellingLanguage = language || null;
  document.documentElement.classList.toggle('pages-checks-spelling', Boolean(language));
  pagesSpellingKnown.clear();
  refreshPagesSpelling(0);
}

// The word under the pointer, when it is wrong. native is what the checker of the computer says about it.
function findPagesWordAt(x, y, native) {
  const spot = document.caretPositionFromPoint(x, y);
  const block = spot?.offsetNode.parentElement?.closest(PAGES_WORD_BLOCKS);
  if (!block || !editor.contains(block)) return null;
  const words = pagesBlockWords(block);
  const part = words.parts.find(({ node }) => node === spot.offsetNode);
  if (!part) return null;
  const at = part.start + spot.offset;
  const found = pagesWordsToCheck(words.text, pagesSpellingLanguage ? PAGES_SPELLED_WORD : PAGES_ANY_WORD).find(({ start, end }) => start <= at && at <= end);
  if (!found) return null;
  const word = plainPagesWord(found.word);
  const fixes = pagesSpellingLanguage ? pagesSpellingKnown.get(word) : plainPagesWord(native.word) === word && native.fixes;
  return fixes ? { fixes, range: pagesWordRange(words, found.start, found.end) } : null;
}
function openPagesSpellingMenu({ x, y, word, fixes }) {
  if (!editor.contains(document.elementFromPoint(x, y))) return;
  const wrong = editor.spellcheck ? findPagesWordAt(x, y, { word, fixes }) : null;
  // Putting a word right follows Track Changes like typing does.
  const choices = (wrong?.range ? wrong.fixes : []).map(fix => ({
    caption: fix,
    own: true,
    pick: () => replacePagesWords(wrong.range, fix)
  }));
  for (const [caption, action] of [['Cut', 'cut'], ['Copy', 'copy'], ['Paste', 'paste']])
    choices.push({ caption, pick: () => usePagesClipboard(action) });
  // As in Word: a link and a comment for the words, with the same actions as the ribbon and Ctrl+K and Ctrl+Alt+M.
  rememberPagesEditorSelection(true);
  choices.push({ divider: true }, { caption: 'Link', pick: insertPagesLink }, { caption: 'New comment', pick: startPagesComment });
  const menu = openPagesMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, 'Spelling check', choices, 'pages-spelling-menu');
  // The formatting bar shows above the menu, as Word shows it.
  if (typeof pagesMiniToolbar !== 'undefined') pagesMiniToolbar?.showAt({ x, y });
  menu.style.top = `${Math.max(6, Math.min(y + 4, window.innerHeight - menu.offsetHeight - 6))}px`;
}

/* ---------- grammar ---------- */
async function readPagesGrammar() {
  const run = ++pagesGrammarRun;
  const locale = pagesGrammarLocale();
  const blocks = pagesWordBlocks(editor).filter(({ text }) => text.trim());
  const unknown = [...new Set(blocks.map(({ text }) => text).filter(text => !pagesGrammarKnown.has(`${locale}|${text}`)))];
  for (let at = 0; at < unknown.length;) {
    const part = [];
    for (let size = 0; at < unknown.length && part.length < 200 && (!part.length || size + unknown[at].length < 60_000); at += 1) {
      size += unknown[at].length;
      part.push(unknown[at]);
    }
    const found = await window.brightdesk.checkGrammar({
      paragraphs: part,
      locale
    });
    part.forEach((text, block) =>
      pagesGrammarKnown.set(
        `${locale}|${text}`,
        found.filter(problem => problem.block === block)
      )
    );
    // The document was changed or closed while it was being read.
    if (run !== pagesGrammarRun) return null;
  }
  while (pagesGrammarKnown.size > 5000) pagesGrammarKnown.delete(pagesGrammarKnown.keys().next().value);
  return blocks.flatMap(words =>
    (pagesGrammarKnown.get(`${locale}|${words.text}`) || [])
      .filter(problem => !pagesGrammarIgnored.has(pagesGrammarKey(problem)))
      .map(problem => ({ words, problem }))
  );
}

function markPagesGrammar(found) {
  if (!window.Highlight || !CSS.highlights) return;
  const ranges = found.map(({ words, problem }) => pagesWordRange(words, problem.start, problem.end)).filter(Boolean);
  if (ranges.length) CSS.highlights.set('pages-grammar', new window.Highlight(...ranges));
  else CSS.highlights.delete('pages-grammar');
}

function drawPagesProblem({ words, problem }) {
  const card = makePagesElement('section', { className: 'pages-comment-card' });
  const line = makePagesElement('p', { className: 'pages-proof-line' });
  const before = words.text.slice(Math.max(0, problem.start - 32), problem.start);
  const after = words.text.slice(problem.end, problem.end + 32);
  line.append(
    `${problem.start > 32 ? '…' : ''}${before}`,
    makePagesElement('b', { text: problem.text }),
    `${after}${problem.end + 32 < words.text.length ? '…' : ''}`
  );
  const buttons = makePagesElement('div', {
    className: 'pages-comment-buttons'
  });
  const rangeNow = () => {
    const now = words.block.isConnected ? pagesBlockWords(words.block) : null;
    return now?.text === words.text ? pagesWordRange(now, problem.start, problem.end) : null;
  };
  const button = (text, action, className = '') => {
    const made = makePagesElement('button', {
      type: 'button',
      text,
      className
    });
    made.addEventListener('mousedown', event => event.preventDefault());
    made.addEventListener('click', action);
    buttons.append(made);
  };
  problem.fixes.forEach((fix, at) =>
    button(
      fix.trim() || 'Remove',
      () => {
        const range = rangeNow();
        if (!range) return refreshPagesGrammar(0);
        replacePagesWords(range, fix);
        refreshPagesGrammar(0);
      },
      at ? '' : 'is-main'
    )
  );
  button('Ignore', () => {
    pagesGrammarIgnored.add(pagesGrammarKey(problem));
    refreshPagesGrammar(0);
  });
  line.addEventListener('click', () => {
    const range = rangeNow();
    if (range) selectPagesRange(range);
  });
  card.append(line, makePagesElement('p', { text: problem.message }), buttons);
  return card;
}

function drawPagesGrammar(found) {
  const always = makePagesElement('label', { text: 'Underline while I type' });
  const box = makePagesElement('input', {
    type: 'checkbox',
    checked: pagesGrammarIsOn()
  });
  box.addEventListener('change', () => {
    setPagesGrammarOn(box.checked);
  });
  always.prepend(box);
  const said = makePagesElement('p', {
    className: 'is-quiet',
    text: found.length ? `${found.length} ${found.length === 1 ? 'thing' : 'things'} to look at` : 'No grammar problems were found.'
  });
  said.setAttribute('role', 'status');
  fillPagesProof('Grammar', [always, said, ...found.slice(0, 200).map(drawPagesProblem)]);
}

function refreshPagesGrammar(wait = 800) {
  clearTimeout(pagesGrammarTimer);
  const open = pagesProofMode === 'grammar';
  if (state.app !== 'pages' || (!open && (!pagesGrammarAwake || !pagesGrammarIsOn()))) return markPagesGrammar([]);
  pagesGrammarTimer = setTimeout(async () => {
    try {
      const found = await readPagesGrammar();
      if (!found) return refreshPagesGrammar();
      markPagesGrammar(pagesGrammarIsOn() || pagesProofMode === 'grammar' ? found : []);
      if (pagesProofMode === 'grammar') drawPagesGrammar(found);
    } catch (error) {
      console.warn('The grammar could not be checked.', error);
      if (pagesProofMode === 'grammar')
        fillPagesProof('Grammar', [
          makePagesElement('p', {
            text: 'The grammar could not be checked just now. Your document is not changed.'
          })
        ]);
    }
  }, wait);
}

/* ---------- the pane ---------- */
function fillPagesProof(title, content) {
  pagesProofPane.setAttribute('aria-label', title);
  const header = makePagesElement('header', { text: title });
  const close = makePagesElement('button', {
    type: 'button',
    text: '×',
    title: `Close ${title.toLowerCase()}`
  });
  close.setAttribute('aria-label', `Close ${title.toLowerCase()}`);
  close.addEventListener('click', () => showPagesProof(''));
  header.append(close);
  pagesProofPane.replaceChildren(header, ...content);
}

function showPagesProof(mode) {
  pagesProofMode = mode;
  pagesProofPane.hidden = !mode;
  document.querySelectorAll('#toolbar [data-pages-proof]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.pagesProof === mode)));
  if (mode === 'grammar') {
    fillPagesProof('Grammar', [
      makePagesElement('p', {
        className: 'is-quiet',
        text: 'Reading your document…'
      })
    ]);
    pagesGrammarAwake = true;
  }
  refreshPagesGrammar(0);
}

/* ---------- synonyms ---------- */
// The chosen word, or the word the cursor is in.
function pagesWordAtCursor() {
  const selection = window.getSelection();
  const range = selection.rangeCount && editor.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : pagesSavedEditorRange?.cloneRange();
  if (!range) return null;
  if (range.collapsed && range.startContainer.nodeType === Node.TEXT_NODE) {
    const text = range.startContainer.nodeValue;
    const inWord = sign => /[\p{L}\p{N}'’-]/u.test(sign || '');
    let [start, end] = [range.startOffset, range.startOffset];
    while (start > 0 && inWord(text[start - 1])) start -= 1;
    while (end < text.length && inWord(text[end])) end += 1;
    range.setStart(range.startContainer, start);
    range.setEnd(range.startContainer, end);
  }
  const word = range.toString().trim();
  return word && word.length <= 80 ? { word, range } : null;
}

async function drawPagesThesaurus(word, range) {
  pagesThesaurusRange = range;
  const search = makePagesElement('input', { type: 'search', value: word });
  search.setAttribute('aria-label', 'Word to look up');
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void drawPagesThesaurus(search.value, pagesThesaurusRange);
  });
  let groups = [];
  let problem = '';
  try {
    ({ groups } = await window.brightdesk.findSynonyms(word));
  } catch (error) {
    console.warn('The synonyms could not be read.', error);
    problem = 'The synonyms could not be read.';
  }
  if (pagesProofMode !== 'thesaurus') return;
  const list = words => {
    const all = makePagesElement('ul', { className: 'pages-proof-words' });
    words.forEach(other => {
      const button = makePagesElement('button', {
        type: 'button',
        text: other,
        title: range ? `Use “${other}”` : `Look up “${other}”`
      });
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => {
        const now = pagesThesaurusRange;
        if (!now || !editor.contains(now.startContainer) || now.toString().trim() !== word) return void drawPagesThesaurus(other, null);
        const typed = now.toString().trim();
        const cased =
          typed === typed.toUpperCase() && typed.length > 1 ? other.toUpperCase() : /^\p{Lu}/u.test(typed) ? other[0].toUpperCase() + other.slice(1) : other;
        replacePagesWords(now, cased);
        pagesThesaurusRange = null;
        setStatus(`“${typed}” is now “${cased}”`);
      });
      const item = document.createElement('li');
      item.append(button);
      all.append(item);
    });
    return all;
  };
  const cards = groups.map(({ kind, words, opposites }) => {
    const card = makePagesElement('section', {
      className: 'pages-comment-card'
    });
    card.append(makePagesElement('p', { className: 'is-quiet', text: kind }));
    if (words.length) card.append(list(words));
    if (opposites.length) card.append(makePagesElement('h3', { text: 'Opposite' }), list(opposites));
    return card;
  });
  const said =
    problem ||
    (word ? (groups.length ? '' : `No other words were found for “${word}”.`) : 'Choose a word in your document, or write one here and press Enter.');
  fillPagesProof('Thesaurus', [search, ...(said ? [makePagesElement('p', { className: 'is-quiet', text: said })] : []), ...cards]);
}

function openPagesThesaurus() {
  const found = pagesWordAtCursor();
  if (pagesProofMode === 'thesaurus' && (!found || found.word === pagesProofPane.querySelector('input')?.value)) return showPagesProof('');
  showPagesProof('thesaurus');
  if (found) selectPagesRange(found.range);
  void drawPagesThesaurus(found?.word || '', found?.range || null);
}

/* ---------- comparing two documents ---------- */
// Earlier changes count as accepted, so only the differences between the two documents are left.
function readPagesForCompare(html) {
  const root = document.createElement('div');
  root.innerHTML = safeHtml(html);
  root.querySelectorAll('del').forEach(change => change.remove());
  root.querySelectorAll('ins').forEach(change => change.replaceWith(...change.childNodes));
  root.normalize();
  return root;
}

function comparePagesHtml(oldHtml, newHtml) {
  const [before, after] = [readPagesForCompare(oldHtml), readPagesForCompare(newHtml)];
  const entries = root =>
    pagesWordBlocks(root).map(words => ({
      ...words,
      kind: words.block.tagName,
      text: words.text.replace(/\u00a0/g, ' ')
    }));
  const [old, now] = [entries(before), entries(after)];
  let changes = 0;
  let last = null;
  const wrap = (block, tag) => {
    const inside = [...block.childNodes].filter(node => !node.matches?.('ul, ol, table') && !node.querySelector?.(PAGES_WORD_BLOCKS));
    if (!inside.some(node => node.textContent.trim() || node.nodeType === Node.ELEMENT_NODE)) return;
    const change = makePagesChange(tag);
    change.setAttribute('data-block', 'true');
    inside[0].before(change);
    change.append(...inside);
    changes += 1;
  };
  const put = block => {
    let node = block.cloneNode(true);
    node.removeAttribute('id');
    node.querySelectorAll('ul, ol, table').forEach(inner => inner.remove());
    if (node.matches('td, th')) {
      const line = document.createElement('p');
      line.append(...node.childNodes);
      node = line;
    }
    wrap(node, 'del');
    const item = node.tagName === 'LI';
    const list = item && document.createElement(block.parentElement?.tagName === 'OL' ? 'ol' : 'ul');
    let place = last;
    if (place && !(item && place.tagName === 'LI')) while (place.parentElement !== after && place.parentElement) place = place.parentElement;
    if (item && place?.tagName !== 'LI') list.append(node);
    const whole = list && list.hasChildNodes() ? list : node;
    if (place) place.after(whole);
    else after.prepend(whole);
    last = node;
  };
  const change = (from, to) => {
    const pieces = words => pagesCompare.wordsOf(words.text).map(text => ({ text }));
    const [oldWords, newWords] = [pieces(from), pieces(to)];
    const ends = [];
    newWords.reduce((sum, { text }, at) => (ends[at] = sum + text.length), 0);
    // Runs of added words, and deleted words at the place where they were. Put in from the end, so every place stays right.
    const runs = [];
    let at = 0;
    pagesCompare.pairWords(oldWords, newWords).forEach(step => {
      const same = runs.at(-1)?.kind === step.kind && runs.at(-1);
      if (step.kind === 'gone') {
        if (same) same.text += oldWords[step.from].text;
        else runs.push({ kind: 'gone', at, text: oldWords[step.from].text });
        return;
      }
      if (step.kind === 'new' && same) same.end = ends[step.to];
      else runs.push({ kind: step.kind, at, end: ends[step.to] });
      at = ends[step.to];
    });
    runs.reverse().forEach(run => {
      if (run.kind === 'same') return;
      changes += 1;
      if (run.kind === 'gone') {
        const gone = makePagesChange('del');
        gone.textContent = run.text;
        const range = pagesWordRange(to, run.at, run.at);
        if (range) range.insertNode(gone);
        else to.block.prepend(gone);
        return;
      }
      to.parts
        .filter(({ node, start }) => start < run.end && start + node.length > run.at)
        .forEach(({ node, start }) => {
          const tail = node.splitText(Math.max(0, run.at - start));
          tail.splitText(Math.min(tail.length, run.end - Math.max(start, run.at)));
          const fresh = makePagesChange('ins');
          tail.before(fresh);
          fresh.append(tail);
        });
    });
  };
  pagesCompare.pairBlocks(old, now).forEach(step => {
    if (step.kind === 'gone') return put(old[step.from].block);
    last = now[step.to].block;
    if (step.kind === 'new') wrap(last, 'ins');
    if (step.kind === 'changed') change(old[step.from], now[step.to]);
  });
  after.normalize();
  return { html: after.innerHTML, changes };
}

async function comparePagesWithFile(openIsNewer) {
  try {
    const other = await unlockPagesFile(await window.brightdesk.openFile());
    if (!other) return;
    const html = other.docs?.pages?.html || (other.kind === 'pages' && (other.html || `<p>${makePagesElement('p', { text: other.text || '' }).innerHTML}</p>`));
    if (!html) return setStatus('That file is not a document, so it could not be compared.');
    const mine = serializePagesDocument();
    const result = openIsNewer ? comparePagesHtml(html, mine) : comparePagesHtml(mine, html);
    if (!result.changes) return setStatus('The words of both documents are the same');
    changePagesReview('other', () => {
      editor.innerHTML = safeHtml(result.html);
    });
    setPagesMarkup('all');
    setStatus(`${result.changes} ${result.changes === 1 ? 'difference' : 'differences'} found. Accept or reject them in the Review tab`);
  } catch (error) {
    console.warn('The documents could not be compared.', error);
    setStatus(`The documents could not be compared: ${error.message}`);
  }
}

function openPagesCompare() {
  const which = makePagesChoice(
    'The document that is open now is',
    [
      ['newer', 'The newer one'],
      ['older', 'The older one']
    ],
    'newer'
  );
  openPagesDialog({
    title: 'Compare documents',
    content: [
      makePagesElement('p', {
        text: 'Choose the other version of this document. The differences are shown as tracked changes: added words are underlined and deleted words are crossed out. Ctrl+Z takes it back.'
      }),
      which.label
    ],
    action: 'Choose the other file',
    onAction: () => () => void comparePagesWithFile(which.select.value === 'newer')
  });
}

/* ---------- envelopes and labels ---------- */
function makePagesAddress(caption, value) {
  const label = makePagesElement('label', { text: caption });
  const input = makePagesElement('textarea', {
    className: 'pages-address',
    value,
    maxLength: 4000
  });
  label.append(input);
  return { label, input };
}
const pagesAddressFields = () => (pagesRecipients ? pagesRecipients.fields.map(name => `«${name}»`).join('\n') : '');

async function openPagesMailing(title, html, pageSettings) {
  if (pagesAutosave.hasUnsavedChanges() && !confirm('You have changes that are not saved. Start a new document and lose them?')) return;
  await showPagesDocument({ title, html: safeHtml(html), pageSettings });
  setStatus(`${title} ready. Print it from File, Print`);
}

function openPagesEnvelopes() {
  const size = makePagesChoice('Envelope', Object.entries(pagesLabels.ENVELOPES), 'DL');
  const chosen = window.getSelection().toString().trim() || pagesSavedEditorRange?.toString().trim() || '';
  const to = makePagesAddress('To', pagesAddressFields() || (chosen.split('\n').length <= 8 && chosen.length < 400 ? chosen : ''));
  const from = makePagesAddress('From (you can leave this empty)', '');
  openPagesDialog({
    title: 'Envelopes',
    content: [
      size.label,
      to.label,
      from.label,
      makePagesElement('p', {
        className: 'is-quiet',
        text: pagesRecipients
          ? `One envelope is made for each of the ${pagesRecipients.people.length} people on your list.`
          : 'The envelope opens as a new document in its real size.'
      })
    ],
    action: 'Make envelope',
    onAction: () => {
      if (!to.input.value.trim()) return 'Write who the envelope is for.';
      const people = pagesRecipients && /«.+?»/.test(to.input.value) ? pagesRecipients.people : [null];
      const pages = people.map(person =>
        pagesLabels.envelopeHtml(size.select.value, person ? pagesDocumentRules.fillMergeFields(to.input.value, person) : to.input.value, from.input.value)
      );
      return () =>
        void openPagesMailing(pages.length > 1 ? 'Envelopes' : 'Envelope', pages.join('<hr data-pages-page-break="true">'), {
          size: size.select.value,
          orientation: 'landscape',
          margin: 'narrow'
        });
    }
  });
}

function openPagesLabels() {
  const sizes = Object.keys(pagesLabels.SHEETS).map(id => [id, pagesLabels.captionOf(id)]);
  const sheet = makePagesChoice('Labels', sizes, /US$/.test(navigator.language) ? 'letter-30' : 'a4-21');
  const words = makePagesAddress('On each label', pagesAddressFields());
  openPagesDialog({
    title: 'Labels',
    content: [
      sheet.label,
      words.label,
      makePagesElement('p', {
        className: 'is-quiet',
        text: pagesRecipients
          ? `One label is made for each of the ${pagesRecipients.people.length} people on your list.`
          : 'Every label on the page gets these words. For many people, choose Select recipients first.'
      })
    ],
    action: 'Make labels',
    onAction: () => {
      if (!words.input.value.trim()) return 'Write what goes on the labels.';
      const { across, down, paper } = pagesLabels.SHEETS[sheet.select.value];
      const texts =
        pagesRecipients && /«.+?»/.test(words.input.value)
          ? pagesRecipients.people.map(person => pagesDocumentRules.fillMergeFields(words.input.value, person))
          : Array.from({ length: across * down }, () => words.input.value);
      return () => void openPagesMailing('Labels', pagesLabels.labelsHtml(sheet.select.value, texts), { size: paper, orientation: 'portrait', margin: 'none' });
    }
  });
}

/* ---------- the ribbon ---------- */
function addPagesProofingTools(proofing, toolbar) {
  [
    ['grammar', 'Grammar', 'Find grammar problems and put them right, on this computer', () => showPagesProof(pagesProofMode === 'grammar' ? '' : 'grammar')],
    ['thesaurus', 'Thesaurus', 'Other words for the chosen word (Shift+F7)', openPagesThesaurus]
  ].forEach(([icon, caption, hint, action]) => {
    pagesTool(proofing, {
      icon,
      caption,
      hint,
      size: 'large',
      pressed: pagesProofMode === icon,
      action
    }).dataset.pagesProof = icon;
  });
  return () =>
    pagesTool(ribbonGroup(toolbar, 'Compare'), {
      icon: 'compare',
      caption: 'Compare',
      hint: 'Show the differences between this document and another version',
      size: 'large',
      action: openPagesCompare
    });
}

function addPagesEnvelopeTools(toolbar) {
  const create = ribbonGroup(toolbar, 'Create');
  pagesTool(create, {
    icon: 'envelope',
    caption: 'Envelopes',
    hint: 'Make an envelope in its real size',
    size: 'large',
    action: openPagesEnvelopes
  });
  pagesTool(create, {
    icon: 'labels',
    caption: 'Labels',
    hint: 'Make a page of labels',
    size: 'large',
    action: openPagesLabels
  });
}

function arrangePagesProofing() {
  if (launchAppId !== 'pages') return;
  const styles = new CSSStyleSheet();
  styles.replaceSync(`${PAGES_PROOF_STYLES}\n${pagesLabels.styleSheet()}`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
  pagesProofPane = makePagesElement('aside', {
    className: 'pages-comments pages-proof',
    hidden: true
  });
  $('pages-editor-layout').append(pagesProofPane);
  // On Linux and macOS a right click asks for its menu when the button goes down, and letting go would close it.
  let pressed = false;
  let waiting = null;
  document.addEventListener('pointerdown', () => { pressed = true; }, true);
  for (const kind of ['pointerup', 'pointercancel'])
    document.addEventListener(kind, () => {
      pressed = false;
      const place = waiting;
      waiting = null;
      if (place) setTimeout(() => openPagesSpellingMenu(place));
    }, true);
  window.brightdesk.onSpellingMenu?.(place => {
    if (pressed) waiting = place;
    else openPagesSpellingMenu(place);
  });
  // Grammar starts with the first words somebody writes, so opening Pages stays quick.
  editor.addEventListener('input', () => {
    pagesGrammarAwake = true;
  });
  new MutationObserver(() => refreshPagesSpelling()).observe(editor, { childList: true, characterData: true, subtree: true, attributeFilter: ['spellcheck'] });
  // Moving on from a word marks it, even when nothing else is typed.
  document.addEventListener('selectionchange', () => refreshPagesSpelling());
  new MutationObserver(() => refreshPagesGrammar()).observe(editor, {
    childList: true,
    characterData: true,
    subtree: true
  });
}
