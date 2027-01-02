// What the Options tab of Pages has under Advanced, as Word does: how typing, the Insert key, dragging and pasting work,
// what is shown on the page, the rulers and the scroll bars. Everything is kept on this computer.
// Only the screen and the keyboard change here. The document itself, printing and saved files stay the same.
(() => {
  'use strict';

  const KEY = 'brightdesk-pages-advanced';
  // How each choice is until somebody changes it.
  const DEFAULTS = {
    replaces: true,
    drags: true,
    insertKey: 'nothing',
    overtype: false,
    pasteWithin: 'keep',
    pasteOther: 'keep',
    bookmarks: false,
    boundaries: false,
    cropMarks: false,
    units: 'cm',
    sideRuler: true,
    acrossBar: true,
    downBar: true,
    whitePage: false,
    spelling: true,
    ruler: true,
    marks: false,
    recovery: '10',
    linkKey: true,
    reverse: false
  };
  const CHOICES = {
    insertKey: [
      ['nothing', 'None'],
      ['overtype', 'Use overtype'],
      ['paste', 'Paste']
    ],
    paste: [
      ['keep', 'Keep source formatting'],
      ['merge', 'Merge formatting'],
      ['text', 'Keep text only']
    ],
    recovery: [
      ['10', 'Every 10 seconds'],
      ['60', 'Every minute'],
      ['300', 'Every 5 minutes'],
      ['600', 'Every 10 minutes']
    ],
    units: [
      ['cm', 'Centimetres'],
      ['in', 'Inches']
    ]
  };
  const LISTS = {
    insertKey: CHOICES.insertKey,
    pasteWithin: CHOICES.paste,
    pasteOther: CHOICES.paste,
    units: CHOICES.units,
    recovery: CHOICES.recovery
  };
  // The class of the window while a choice is not what it is at first.
  const CLASSES = {
    bookmarks: 'pages-shows-bookmarks',
    boundaries: 'pages-shows-boundaries',
    cropMarks: 'pages-shows-crop-marks',
    sideRuler: 'pages-no-side-ruler',
    acrossBar: 'pages-no-across-bar',
    downBar: 'pages-no-down-bar',
    whitePage: 'pages-white-page'
  };
  const CORNERS = ['left top', 'right top', 'left bottom', 'right bottom'].flatMap(at => [
    [at, '16px 1px'],
    [at, '1px 16px']
  ]);
  const STYLES = `
@media screen {
  html.pages-shows-bookmarks #editor .pages-bookmark { padding: 0 2px; border-inline: 2px solid #8a8a94; border-radius: 3px; }
  html.pages-shows-boundaries #editor .pages-document-page > * { outline: 1px dotted #8a8a94; outline-offset: 1px; }
  html.pages-shows-crop-marks #editor .pages-document-page { background-image: ${CORNERS.map(() => 'linear-gradient(#8a8a94, #8a8a94)').join(', ')} !important; background-position: ${CORNERS.map(([at]) => at).join(', ')} !important; background-size: ${CORNERS.map(([, size]) => size).join(', ')} !important; background-repeat: no-repeat !important; background-origin: content-box !important; }
  html.pages-no-side-ruler #pages-side-ruler { display: none !important; }
  html.pages-no-across-bar .pages-editor-column { overflow-x: hidden; }
  html.pages-no-down-bar .pages-editor-column { scrollbar-width: auto; scrollbar-color: auto; }
  html.pages-no-down-bar .pages-editor-column::-webkit-scrollbar { width: 0; height: 12px; }
  html.pages-no-down-bar .pages-editor-column::-webkit-scrollbar-thumb { background: #8a8a94; border-radius: 6px; }
}`;

  function read(raw) {
    let saved = null;
    try {
      saved = JSON.parse(raw);
    } catch {
      // What cannot be read is as it is at first.
    }
    return Object.fromEntries(
      Object.entries(DEFAULTS).map(([id, first]) => {
        const kept = saved?.[id];
        const isGood = LISTS[id] ? LISTS[id].some(([name]) => name === kept) : typeof kept === 'boolean';
        return [id, isGood ? kept : first];
      })
    );
  }

  // Bold, lists, tables and links stay. Fonts, sizes, colours and everything that could run or load do not.
  const KEPT = new Set('P BR B STRONG I EM U S SUB SUP UL OL LI H1 H2 H3 TABLE THEAD TBODY TFOOT TR TD TH BLOCKQUOTE DIV A'.split(' '));
  const DROPPED = new Set('SCRIPT STYLE TEMPLATE IFRAME OBJECT EMBED SVG MATH IMG VIDEO AUDIO LINK META TITLE HEAD NOSCRIPT'.split(' '));
  function plainFormatting(html, parser) {
    const made = parser.parseFromString(html, 'text/html');
    for (const part of [...made.body.querySelectorAll('*')].reverse()) {
      const name = part.tagName.toUpperCase();
      if (DROPPED.has(name)) {
        part.remove();
        continue;
      }
      const look = part.getAttribute('style') || '';
      const link = name === 'A' && /^(https?:|mailto:)/i.test(part.getAttribute('href') || '') ? part.getAttribute('href') : '';
      for (const { name: attribute } of [...part.attributes]) if (!['colspan', 'rowspan'].includes(attribute)) part.removeAttribute(attribute);
      if (link) part.setAttribute('href', link);
      // Many programs write bold as a style.
      const inside = [
        [/font-weight:\s*(bold|[6-9]00)/i, 'b'],
        [/font-style:\s*italic/i, 'i'],
        [/text-decoration[^;]*underline/i, 'u']
      ].filter(([test]) => name === 'SPAN' && test.test(look));
      for (const [, tag] of inside) {
        const around = made.createElement(tag);
        around.append(...part.childNodes);
        part.append(around);
      }
      if (!KEPT.has(name) || (name === 'A' && !link)) part.replaceWith(...part.childNodes);
    }
    return made.body.innerHTML.replace(/<!--[\s\S]*?-->/g, '').trim();
  }

  // What to do with something pasted: null leaves it to the window.
  function howToPaste({ choices, html, text, copied }) {
    const isOwn = copied !== null && copied.replace(/\s+/g, ' ').trim() === text.replace(/\s+/g, ' ').trim();
    const way = isOwn ? choices.pasteWithin : choices.pasteOther;
    if (way === 'keep' || (!html && !text)) return null;
    return way === 'merge' && html ? 'merge' : 'text';
  }

  const isTimeToSave = ({ choices, last, now }) => now - last >= Number(choices.recovery) * 1000;

  // `turns` are switches that the ribbon has as well: { spelling, ruler, marks }, each with isOn() and set(on).
  function create({ turns, name, initials, window, editor, isPages, isTracking, printInReverse, paste, setStatus, rulers, theme }) {
    const { document } = window;
    let choices = read(null);
    try {
      choices = read(window.localStorage.getItem(KEY));
    } catch {
      // Everything is as it is at first.
    }
    let copied = null;
    let isWriting = false;
    const show = () => {
      for (const [id, name] of Object.entries(CLASSES)) document.documentElement.classList.toggle(name, choices[id] !== DEFAULTS[id]);
    };
    function set(id, value) {
      choices = read(JSON.stringify({ ...choices, [id]: value }));
      show();
      if (['units', 'sideRuler', 'cropMarks'].includes(id)) rulers();
      if (id === 'whitePage') theme();
      if (id === 'reverse') printInReverse(choices.reverse);
      try {
        window.localStorage.setItem(KEY, JSON.stringify(choices));
      } catch {
        // The choice still holds until the window closes.
      }
    }
    const write = text => {
      isWriting = true;
      document.execCommand('insertText', false, text);
      isWriting = false;
    };

    function onTyping(event) {
      if (isWriting || event.defaultPrevented || event.inputType !== 'insertText' || !event.data || event.isComposing || !isPages()) return;
      const selection = window.getSelection();
      if (!selection.rangeCount) return;
      if (!selection.isCollapsed) {
        if (choices.replaces) return;
        // The words go in front of what is selected, which stays.
        event.preventDefault();
        selection.collapseToStart();
        write(event.data);
      } else if (choices.overtype && !isTracking()) {
        const block = node => (node.nodeType === 1 ? node : node.parentElement)?.closest('p, h1, h2, h3, li, td, th, div');
        const start = selection.getRangeAt(0).cloneRange();
        selection.modify('extend', 'forward', 'character');
        const range = selection.getRangeAt(0);
        // At the end of a line there is nothing to type over.
        if (!range.toString() || /[\r\n]/.test(range.toString()) || block(range.startContainer) !== block(range.endContainer)) {
          selection.removeAllRanges();
          selection.addRange(start);
          return;
        }
        event.preventDefault();
        write(event.data);
      }
    }
    function onInsertKey(event) {
      if (event.key !== 'Insert' || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || choices.insertKey === 'nothing') return;
      event.preventDefault();
      if (choices.insertKey === 'paste') paste();
      else {
        set('overtype', !choices.overtype);
        setStatus(choices.overtype ? 'Overtype is on' : 'Overtype is off');
      }
    }
    function onPaste(event) {
      if (event.defaultPrevented || !isPages()) return;
      const html = event.clipboardData.getData('text/html');
      const text = event.clipboardData.getData('text/plain');
      const way = howToPaste({ choices, html, text, copied });
      if (!way) return;
      event.preventDefault();
      // With Track changes on, words go in as typed words, so that each one is marked.
      if (way === 'text' || isTracking()) document.execCommand('insertText', false, text.replace(/\r\n?/g, '\n'));
      else document.execCommand('insertHTML', false, plainFormatting(html, new window.DOMParser()));
    }

    show();
    if (choices.reverse) printInReverse(true);
    for (const [id, turn] of Object.entries(turns)) if (turn.isOn() !== choices[id]) turn.set(choices[id]);
    const sheet = new window.CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    editor.addEventListener('beforeinput', onTyping);
    editor.addEventListener('keydown', onInsertKey);
    editor.addEventListener('paste', onPaste);
    for (const name of ['copy', 'cut']) editor.addEventListener(name, () => (copied = window.getSelection().toString()));
    editor.addEventListener('dragstart', event => {
      if (!choices.drags && event.target.nodeType === 3) event.preventDefault();
    });

    const tick = (caption, id) => ({
      caption,
      current: () => choices[id],
      pick: () => set(id, !choices[id])
    });
    const shared = (caption, id) => ({
      caption,
      current: turns[id].isOn,
      pick() {
        turns[id].set(!turns[id].isOn());
        set(id, turns[id].isOn());
      }
    });
    const pick = (caption, id) => ({
      caption,
      options: LISTS[id],
      value: () => choices[id],
      set: value => set(id, value)
    });
    const settings = () => [
      { page: 'general', title: 'Your name', items: [{ caption: 'Name on comments and changes', ...name }, { caption: 'Initials', ...initials }] },
      { page: 'display', title: 'View', items: [shared('Show ruler', 'ruler'), shared('Show paragraph marks', 'marks')] },
      { page: 'proofing', title: 'Spelling check', items: [shared('Check spelling while I type', 'spelling')] },
      { page: 'save', title: 'Document', items: [pick('Save a recovery copy', 'recovery')] },
      { page: 'print', title: 'Print', items: [tick('Print pages in reverse order', 'reverse')] },
      {
        page: 'advanced',
        title: 'Editing options',
        items: [
          tick('Typing replaces selected text', 'replaces'),
          tick('Allow text to be dragged and dropped', 'drags'),
          pick('The Insert key', 'insertKey'),
          tick('Use overtype', 'overtype'),
          tick('Hold Ctrl or Command to follow a link', 'linkKey')
        ]
      },
      {
        page: 'advanced',
        title: 'Cut, copy and paste',
        items: [pick('Pasting within Pages', 'pasteWithin'), pick('Pasting from other programs', 'pasteOther')]
      },
      {
        page: 'advanced',
        title: 'Show document content',
        items: [tick('Show bookmarks', 'bookmarks'), tick('Show text boundaries', 'boundaries'), tick('Show crop marks', 'cropMarks')]
      },
      {
        page: 'advanced',
        title: 'Display',
        items: [
          pick('Show measurements in', 'units'),
          tick('Show the vertical ruler', 'sideRuler'),
          tick('Show the horizontal scroll bar', 'acrossBar'),
          tick('Show the vertical scroll bar', 'downBar')
        ]
      },
      {
        page: 'general',
        title: 'Appearance',
        items: [tick('Keep the page white in dark mode', 'whitePage')]
      }
    ];
    return Object.freeze({ settings, is: id => choices[id], isTimeToSave: (last, now) => isTimeToSave({ choices, last, now }) });
  }

  const api = Object.freeze({
    KEY,
    DEFAULTS,
    read,
    plainFormatting,
    howToPaste,
    isTimeToSave,
    create
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskPagesAdvancedOptions = api;
})();
