// Files with a password, protection against changes, facts about the document, the document check and signature lines.
/* global $, editor, state, activeDoc, launchAppId, escapeHtml, persist, setStatus, renderToolbar, ribbonGroup, pagesTool, pagesToolStack, openPagesDialog, makePagesElement, makePagesField, makePagesChoice, pagesRow, pagesParts, pagesExtrasNow, savePagesExtras, pagesObjects, makePagesObjectPicture, putPagesObject, unwrapPagesMark, settlePagesChanges, setPagesTracking, pagesIsTracking, finishPagesFormattingChange, rememberPagesEditorSelection, readPagesDocument, exportPayload, pagesRunning, savePagesRunning */
/* exported unlockPagesFile, drawPagesFileEquations, fitPagesFilePictures, pagesMayFill, addPagesSafetyTools, arrangePagesSafety, openPagesSignature */

/* ---------- files with a password ---------- */
const makePagesPassword = caption => {
  const field = makePagesField(caption);
  field.input.type = 'password';
  field.input.autocomplete = 'off';
  return field;
};
function askPagesPassword({ title, words, action, check }) {
  return new Promise(resolve => {
    const { label, input } = makePagesPassword('Password');
    let answer = null;
    const dialog = openPagesDialog({
      title,
      content: [makePagesElement('p', { text: words }), label],
      action,
      onAction: () => {
        if (!input.value) return 'Type the password.';
        answer = input.value;
      }
    });
    dialog.addEventListener('close', () => resolve(answer));
    input.focus();
  }).then(answer => (answer === null || !check ? answer : check(answer)));
}
// Asks for the password until it is right, or until the person stops.
async function unlockPagesFile(given) {
  let data = given;
  while (data?.locked) {
    const password = await askPagesPassword({
      title: 'This file has a password',
      words: data.wrong ? `That is not the password of “${data.name}”. Try again. Capital letters count.` : `Type the password of “${data.name}” to open it.`,
      action: 'Open'
    });
    if (password === null) return null;
    data = await window.brightdesk.unlockFile(password);
  }
  return data;
}
function openPagesLockedSave() {
  const kind = makePagesChoice(
    'Kind of file',
    [
      ['docx', 'Word file: opens in Word, LibreOffice and Brightdesk Pages'],
      ['bdesk', 'Brightdesk file: keeps everything, opens in Brightdesk Pages']
    ],
    'docx'
  );
  const first = makePagesPassword('Password');
  const second = makePagesPassword('The same password again');
  const dialog = openPagesDialog({
    title: 'Save a file with a password',
    content: [
      kind.label,
      first.label,
      second.label,
      makePagesElement('p', {
        className: 'pages-dialog-note',
        text: 'Keep the password somewhere safe. Nobody can open the file without it, and Brightdesk cannot find it for you. The document you are working on here stays as it is, without a password.'
      })
    ],
    action: 'Save',
    onAction: () => {
      if (!first.input.value) return 'Type a password.';
      if (first.input.value.length > 255) return 'A password has up to 255 letters.';
      if (first.input.value !== second.input.value) return 'The two passwords are not the same.';
      const [wanted, password] = [kind.select.value, first.input.value];
      return () => void savePagesLocked(wanted, password);
    }
  });
  dialog.classList.add('is-wide');
  first.input.focus();
}
async function savePagesLocked(kind, password) {
  try {
    readPagesDocument();
    const result =
      kind === 'docx'
        ? await window.brightdesk.exportFile(await exportPayload(), password)
        : await window.brightdesk.saveProject({ title: $('doc-title').value, docs: { pages: state.docs.pages } }, password);
    if (!result?.canceled) setStatus('The file is saved with a password');
  } catch (error) {
    setStatus(`The file could not be saved: ${error.message}`);
  }
}

/* ---------- equations of a file that was opened ---------- */
// They come as words with a number in their place, and only the window can draw them.
async function drawPagesFileEquations(data) {
  if (!Array.isArray(data?.equations) || typeof data.html !== 'string') return data;
  const drawn = [];
  for (const words of data.equations.slice(0, 2000)) {
    try {
      const object = pagesObjects.normalize({ kind: 'equation', words });
      const { source, width, height } = await makePagesObjectPicture(object);
      drawn.push(
        `<img class="pages-picture" src="${source}" alt="${escapeHtml(pagesObjects.describe(object))}" width="${width}" height="${height}" data-pages-object="${escapeHtml(JSON.stringify(object))}">`
      );
    } catch {
      drawn.push(escapeHtml(words));
    }
  }
  return {
    ...data,
    html: data.html.replace(/\ue000(\d+)\ue000/g, (_, at) => drawn[at] ?? escapeHtml(data.equations[at] || ''))
  };
}

// The large pictures of a Word file come beside its page. Each is made to fit, as an inserted picture is.
async function fitPagesFilePictures(data) {
  if (!Array.isArray(data?.pictures) || typeof data.html !== 'string') return data;
  const { pictures, ...file } = data;
  const holder = document.createElement('template');
  holder.innerHTML = file.html;
  for (const picture of holder.content.querySelectorAll('img[src^="word-picture:"]')) {
    try {
      const { source, width, height } = await fitPagesPicture(pictures[Number(picture.getAttribute('src').slice(13))]);
      picture.setAttribute('src', source);
      if (!picture.hasAttribute('width')) {
        picture.setAttribute('width', width);
        picture.setAttribute('height', height);
      }
    } catch {
      picture.remove();
    }
  }
  return { ...file, html: holder.innerHTML };
}

/* ---------- protection against changes ---------- */
const pagesGuardMode = () => (state.app === 'pages' && pagesExtrasNow().guard?.mode) || '';
const pagesMayFill = () => ['', 'forms', 'changes'].includes(pagesGuardMode());
const PAGES_ALWAYS = [
  'Protection',
  'Save with password',
  'Word count',
  'Read aloud',
  'Stop',
  'Show comments',
  'Find',
  'Copy',
  'Email text',
  'Email as PDF',
  'Share',
  'Save',
  'PDF',
  'Export'
];
const PAGES_GUARD_ALLOWS = {
  read: [],
  forms: [],
  comments: ['New comment', 'Delete', 'Previous', 'Next'],
  changes: null
};
const PAGES_GUARD_STOPS = ['Track changes', 'Accept', 'Reject', 'Inspect', 'Properties'];
const PAGES_GUARD_KEYS = [
  'c',
  'a',
  'f',
  'p',
  's',
  'n',
  'o',
  'w',
  'q',
  'insert',
  'home',
  'end',
  'arrowleft',
  'arrowright',
  'arrowup',
  'arrowdown',
  '0',
  '+',
  '-',
  '=',
  'g',
  '/',
  'f1'
];
const sayPagesGuard = () =>
  setStatus(
    {
      read: 'This document is protected against changes. Choose Review, then Protection, to stop that.',
      forms: 'Only the boxes to fill in can be changed. Choose Review, then Protection, to stop that.',
      comments: 'Only comments can be added. Choose Review, then Protection, to stop that.',
      changes: 'Changes stay tracked while this document is protected.'
    }[pagesGuardMode()]
  );

const toPagesBase64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
async function hashPagesPassword(password, salt) {
  const key = await window.crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bytes = Uint8Array.from(atob(salt), sign => sign.charCodeAt(0));
  return toPagesBase64(await window.crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes, iterations: 200_000 }, key, 256));
}
async function setPagesGuard(mode, password) {
  const guard = { mode };
  if (password) {
    guard.salt = toPagesBase64(window.crypto.getRandomValues(new Uint8Array(16)));
    guard.hash = await hashPagesPassword(password, guard.salt);
  }
  if (mode === 'changes' && !pagesIsTracking()) setPagesTracking(true);
  savePagesExtras({ guard });
  showPagesGuard();
  setStatus(`Protected: ${pagesParts.GUARDS[mode].toLowerCase()}`);
}
async function stopPagesGuard() {
  const { guard } = pagesExtrasNow();
  if (guard?.hash) {
    const isRight = await askPagesPassword({
      title: 'Stop the protection',
      words: 'Type the password of the protection.',
      action: 'Stop',
      check: async password => (await hashPagesPassword(password, guard.salt)) === guard.hash
    });
    if (isRight === null) return;
    if (!isRight) return setStatus('That is not the password. The document stays protected.');
  }
  savePagesExtras({ guard: null });
  showPagesGuard();
  setStatus('The document can be changed again');
}
function openPagesGuard() {
  if (pagesGuardMode()) return void stopPagesGuard();
  const mode = makePagesChoice('What may others change?', Object.entries(pagesParts.GUARDS), 'read');
  const first = makePagesPassword('Password to stop the protection (not needed)');
  const second = makePagesPassword('The same password again');
  openPagesDialog({
    title: 'Protect the document',
    content: [
      mode.label,
      first.label,
      second.label,
      makePagesElement('p', {
        className: 'pages-dialog-note',
        text: 'This stops changes by accident. It does not hide the text: use Save with password for that. A Word file keeps the same protection, but without this password.'
      })
    ],
    action: 'Protect',
    onAction: () => {
      if (first.input.value !== second.input.value) return 'The two passwords are not the same.';
      const [wanted, password] = [mode.select.value, first.input.value];
      return () => void setPagesGuard(wanted, password).catch(error => setStatus(error.message));
    }
  });
}
function showPagesGuard() {
  const mode = pagesGuardMode();
  if (mode) editor.dataset.guard = mode;
  else delete editor.dataset.guard;
}

const isPagesStopped = () => ['read', 'forms', 'comments'].includes(pagesGuardMode());
function stopPagesEvent(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
  sayPagesGuard();
}
// The lists above are in English, so this is the English name in every language.
const captionOf = tool => window.BrightdeskWindowWords.nameOf(tool);
function guardPagesTools(event) {
  const mode = pagesGuardMode();
  if (!mode || !event.target.closest) return;
  const tool = event.target.closest('button, select, input, label');
  if (!tool) return;
  // Buttons outside the ribbon that change the text: replacing, correcting and fixing.
  const isChanger = /^(?:Replace|Change|Correct|Fix|Accept|Reject)/.test(captionOf(tool)) && !tool.closest('dialog');
  if (!tool.closest('#toolbar') && !isChanger) return;
  if (mode === 'changes') {
    if (PAGES_GUARD_STOPS.includes(captionOf(tool))) stopPagesEvent(event);
    return;
  }
  const isFree = state.ribbonTab === 'view' && !isChanger;
  if (!isFree && ![...PAGES_ALWAYS, ...PAGES_GUARD_ALLOWS[mode]].includes(captionOf(tool))) stopPagesEvent(event);
}
function guardPagesKeys(event) {
  const mode = pagesGuardMode();
  if (!mode || event.target.closest?.('dialog, .pages-comments, .pages-field-editor')) return;
  const key = event.key.toLowerCase();
  const isCommand = event.ctrlKey || event.metaKey;
  if (mode === 'changes') {
    if (isCommand && event.shiftKey && key === 'e') stopPagesEvent(event);
    return;
  }
  const inText = editor.contains(event.target) || event.target === document.body;
  if (isCommand || event.altKey) {
    const isComment = mode === 'comments' && isCommand && event.altKey && event.code === 'KeyM';
    const isTyped = event.getModifierState('AltGraph');
    const isPlain = isCommand && !event.altKey && !event.shiftKey && PAGES_GUARD_KEYS.includes(key);
    // Moving and choosing with Shift is reading, not changing.
    const isMove = isCommand && /^(?:arrow|home|end)/.test(key);
    if (
      !isComment &&
      !isPlain &&
      !isMove &&
      !isTyped &&
      key !== 'alt' &&
      key !== 'control' &&
      key !== 'meta' &&
      key !== 'shift' &&
      (isCommand || key.length === 1 || /^f\d+$/.test(key))
    )
      stopPagesEvent(event);
  } else if (inText && ['tab', 'enter', 'backspace', 'delete', 'f3', 'f7'].includes(key)) stopPagesEvent(event);
}

/* ---------- facts about the document ---------- */
function openPagesFacts() {
  const { facts = {} } = pagesExtrasNow();
  const fields = Object.fromEntries(Object.entries(pagesParts.FACTS).map(([name, caption]) => [name, makePagesField(caption, facts[name] || '')]));
  const title = makePagesField('Title', $('doc-title').value);
  const dialog = openPagesDialog({
    title: 'Document properties',
    content: [
      title.label,
      pagesRow(fields.author.label, fields.subject.label),
      pagesRow(fields.keywords.label, fields.category.label),
      pagesRow(fields.company.label, fields.manager.label),
      fields.comments.label
    ],
    action: 'Save',
    onAction: () => {
      const written = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.input.value]));
      const name = title.input.value.trim();
      return () => {
        if (name && name !== $('doc-title').value) {
          $('doc-title').value = name;
          $('doc-title').dispatchEvent(new Event('input', { bubbles: true }));
        }
        savePagesExtras({ facts: written });
        setStatus('Properties saved. They go into Word and LaTeX files too');
      };
    }
  });
  dialog.classList.add('is-wide');
}

/* ---------- what others could see in the document ---------- */
const PAGES_CHECKS = [
  {
    caption: 'Comments',
    count: () => new Set([...editor.querySelectorAll('[data-pages-comment]')].map(mark => mark.getAttribute('data-pages-comment'))).size,
    clean: () => editor.querySelectorAll('[data-pages-comment]').forEach(unwrapPagesMark)
  },
  {
    caption: 'Tracked changes (they are accepted)',
    count: () => editor.querySelectorAll('ins, del').length,
    clean: () => settlePagesChanges(true, true)
  },
  {
    caption: 'Author and other properties',
    count: () => Object.keys(pagesExtrasNow().facts || {}).length,
    clean: () => savePagesExtras({ facts: null })
  },
  {
    caption: 'Header, footer and page numbers',
    count: () => (pagesRunning.runningOf(activeDoc()) ? 1 : 0),
    clean: () => {
      savePagesRunning({});
    }
  },
  {
    caption: 'Marks for the index and bookmarks',
    count: () => editor.querySelectorAll('.pages-index-mark, .pages-bookmark').length,
    clean: () => editor.querySelectorAll('.pages-index-mark, .pages-bookmark').forEach(unwrapPagesMark)
  },
  {
    caption: 'Link to the Word file this came from',
    count: () => (activeDoc().docxSourceId ? 1 : 0),
    clean: () => ['docxSourceId', 'docxSourceFingerprint', 'docxSourceLayoutFingerprint'].forEach(name => delete activeDoc()[name])
  }
];
function openPagesInspector() {
  const rows = PAGES_CHECKS.map(check => {
    const count = check.count();
    const label = makePagesElement('label', { className: 'pages-tick' });
    const box = makePagesElement('input', {
      type: 'checkbox',
      checked: count > 0,
      disabled: !count
    });
    label.append(box, `${check.caption}: ${count ? `${count} found` : 'none'}`);
    return { check, label, box };
  });
  const found = rows.some(({ box }) => !box.disabled);
  openPagesDialog({
    title: 'Inspect the document',
    content: [
      makePagesElement('p', {
        text: found ? 'These things go along when you share the document. Choose what to take out.' : 'There is nothing here that others should not see.'
      }),
      ...rows.map(row => row.label)
    ],
    ...(found
      ? {
          action: 'Take out',
          onAction: () => {
            const chosen = rows.filter(({ box }) => box.checked);
            if (!chosen.length) return 'Choose at least one thing.';
            return () => {
              chosen.forEach(({ check }) => check.clean());
              finishPagesFormattingChange();
              renderToolbar();
              setStatus('Taken out of the document');
            };
          }
        }
      : {})
  });
}

/* ---------- signature lines ---------- */
function openPagesSignature(start, old) {
  if (!old) rememberPagesEditorSelection();
  const name = makePagesField('Name under the line', start?.name || '');
  const role = makePagesField('Job or role (not needed)', start?.role || '');
  const signed = makePagesField('Sign by typing your name', start?.signed || '');
  let strokes = start?.strokes || [];
  const { width, line } = pagesObjects.SIGN;
  const pad = makePagesElement('canvas', { className: 'pages-sign-pad' });
  Object.assign(pad, { width: width * 2, height: line * 2 });
  pad.setAttribute('aria-label', 'Draw your signature here');
  const draw = () => {
    const pen = pad.getContext('2d');
    pen.clearRect(0, 0, pad.width, pad.height);
    Object.assign(pen, {
      lineWidth: 5,
      lineCap: 'round',
      lineJoin: 'round',
      strokeStyle: '#1a237e'
    });
    strokes.forEach(({ points }) => {
      pen.beginPath();
      for (let at = 0; at < points.length; at += 2) pen.lineTo(points[at] * 2, points[at + 1] * 2);
      if (points.length === 2) pen.lineTo(points[0] * 2 + 1, points[1] * 2);
      pen.stroke();
    });
  };
  const place = event => {
    const box = pad.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * width, ((event.clientY - box.top) / box.height) * line].map(Math.round);
  };
  pad.addEventListener('pointerdown', event => {
    pad.setPointerCapture(event.pointerId);
    strokes = [...strokes, { colour: '#1a237e', size: 2.5, points: place(event) }];
    draw();
  });
  pad.addEventListener('pointermove', event => {
    if (!pad.hasPointerCapture(event.pointerId)) return;
    strokes.at(-1).points.push(...place(event));
    draw();
  });
  const clear = makePagesElement('button', {
    type: 'button',
    text: 'Clear the drawing'
  });
  clear.addEventListener('click', () => {
    strokes = [];
    draw();
  });
  const label = makePagesElement('div', {
    className: 'pages-sign',
    text: 'Or draw it'
  });
  label.append(pad, clear);
  const dialog = openPagesDialog({
    title: old ? 'Sign or change the signature line' : 'Signature line',
    content: [
      pagesRow(name.label, role.label),
      signed.label,
      label,
      makePagesElement('p', {
        className: 'pages-dialog-note',
        text: 'Leave the last two empty to add a line that somebody signs later. This is a picture of a signature, not a digital certificate.'
      })
    ],
    action: old ? 'Save' : 'Add',
    onAction: () => {
      const isSigned = Boolean(signed.input.value.trim() || strokes.length);
      const made = {
        kind: 'signature',
        name: name.input.value,
        role: role.input.value,
        signed: strokes.length ? '' : signed.input.value,
        date: isSigned ? start?.date || new Date().toLocaleDateString() : '',
        strokes
      };
      return () => void putPagesObject(made, old);
    }
  });
  dialog.classList.add('is-wide');
  draw();
  (old ? signed : name).input.focus();
}

/* ---------- the ribbon ---------- */
function addPagesSafetyTools(toolbar) {
  const group = ribbonGroup(toolbar, 'Protect');
  pagesTool(group, {
    icon: 'lock',
    caption: 'Protection',
    hint: 'Choose what may be changed in this document',
    size: 'large',
    pressed: Boolean(pagesGuardMode()),
    action: openPagesGuard
  });
  const stack = pagesToolStack(group, 'pages-tool-stack');
  pagesTool(stack, {
    icon: 'key',
    caption: 'Save with password',
    hint: 'A Word or Brightdesk file that opens only with a password',
    size: 'small',
    action: openPagesLockedSave
  });
  pagesTool(stack, {
    icon: 'inspect',
    caption: 'Inspect',
    hint: 'Find comments, names and other things before you share the document',
    size: 'small',
    action: openPagesInspector
  });
  pagesTool(stack, {
    icon: 'facts',
    caption: 'Properties',
    hint: 'Author, subject, keywords and other facts',
    size: 'small',
    action: openPagesFacts
  });
}

function arrangePagesSafety() {
  if (launchAppId !== 'pages') return;
  window.addEventListener('keydown', guardPagesKeys, true);
  ['click', 'mousedown', 'change'].forEach(kind => window.addEventListener(kind, guardPagesTools, true));
  ['beforeinput', 'paste', 'cut', 'drop', 'dragstart'].forEach(kind =>
    editor.addEventListener(
      kind,
      event => {
        if (isPagesStopped()) stopPagesEvent(event);
      },
      true
    )
  );
  // Pictures, tables and the ruler have handles of their own, so they are not reached at all.
  ['mousedown', 'click', 'dblclick', 'contextmenu'].forEach(kind =>
    window.addEventListener(
      kind,
      event => {
        if (!isPagesStopped() || !event.target.closest) return;
        const isHandle =
          event.target.closest('#pages-ruler, .pages-running') ||
          (editor.contains(event.target) && (event.target.closest('img, .pages-footnote') || ['dblclick', 'contextmenu'].includes(kind)));
        if (isHandle && !event.target.closest('.pages-field')) stopPagesEvent(event);
      },
      true
    )
  );
  showPagesGuard();
}
