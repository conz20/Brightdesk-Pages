'use strict';

// Runs the offline acceptance cases of the Brightdesk offline-first test matrix against the INSTALLED Brightdesk
// Pages, the program a customer gets from the installer. The internet is replaced by a stand-in that refuses every
// request (or, once "connected", lets a secure connection begin and then hangs up) and keeps the first bytes of
// each one, so the check can prove which places were asked for and that no customer words went with them.
//
// Cases (see docs/architecture/OFFLINE_FIRST_TEST_EXECUTION_MATRIX.md in Brightdesk-suite):
//   OF-003 create, edit, format (bold, a bundled font, a size), save, put aside with New, find, reopen from Recent
//   OF-003 close and reopen: the document and its formatting come back after the window is closed
//   OF-004 a Word document opened the way "Open with" does it (the file named when Pages starts), found by Find;
//          the document exported as a Word file through Export and the system's Save window, and read back from disk
//   OF-005 a recovery copy stopped half way (the temporary file its writer leaves) is ignored, and the last
//          complete copy brings back words that AutoSave had not saved before a sudden stop
//   OF-007 the update check and an optional font download fail cleanly while typing carries on and saves
//   OF-008 after reconnecting, the optional action works again and nothing is repeated by itself
//   OF-010 unique marker words in documents, titles, file names and folders never appear in any request
//   OF-011 bundled fonts, language packs, grammar, synonyms and the speech model work offline; a language that is
//          not provided only affects itself; spelling is recorded as it is
//   OF-012 a document kept in the earlier storage format opens offline and is saved in the current one
//
// usage: node scripts/verify-installed-acceptance.js <path to the installed program> [--report=<file>] [--label=<text>]

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { UPDATE_HOSTS, FONT_HOST, Page, until, pause, standInInternet, freePort, start, cutPower, leaveHome } = require('./verify-offline-work.js');

// Looks for any of the words in what the stand-in internet received, in the spellings a request could carry them.
function findWords(carried, words) {
  const found = [];
  for (const { target, bytes } of carried) {
    const texts = [bytes.toString('latin1'), bytes.toString('utf8'), bytes.toString('utf16le')];
    for (const word of words) {
      const spellings = [word, encodeURIComponent(word), word.replace(/ /g, '+')];
      if (texts.some(text => spellings.some(spelling => text.includes(spelling)))) found.push({ target, word });
    }
  }
  return found;
}

// Pages keeps the open document in local storage and the documents put aside with New or Open in the
// "brightdesk-pages-documents" database. This reads what a stored document holds, so a check can see its words and
// formatting without relying on the screen.
function documentFacts(html, word) {
  const text = String(html || '');
  const at = text.indexOf(word);
  // The marks that wrap the word sit just before it, so only that stretch is read.
  const before = at >= 0 ? text.slice(Math.max(0, at - 400), at) : '';
  return {
    has: at >= 0,
    bold: /<(?:b|strong)\b|font-weight:\s*(?:bold|[6-9]00)/i.test(before),
    font: /font-family:[^>]*Source Serif 4/i.test(before),
    size: /font-size:\s*18pt/i.test(before)
  };
}

class Cases {
  constructor() {
    this.results = [];
  }

  record(id, result, observed) {
    this.results.push({ id, result, observed });
    console.log(`${id}: ${result} - ${observed}`);
  }

  async check(id, what, steps) {
    try {
      const observed = await steps();
      // A known product gap is recorded as one, without stopping the rest; it is never counted as a pass.
      if (observed?.gap) this.record(id, 'Gap', observed.gap);
      else if (observed?.notRun) this.record(id, 'Not run', observed.notRun);
      else this.record(id, 'Pass', observed || what);
    } catch (error) {
      this.record(id, 'Fail', `${what}: ${error.message}`);
    }
  }

  failed() {
    return this.results.filter(item => item.result === 'Fail');
  }
}

// Answers the system's Save window inside the program's main process with the files this check chose, in order;
// any other Save window is cancelled. Every window asked for is noted, so the check sees which ones Pages opened.
function answerSaveWindows(electron, chosen) {
  const { dialog } = electron;
  const store = (globalThis.brightdeskTestSave ||= { own: dialog.showSaveDialog });
  store.asked = [];
  const queue = [...(chosen?.save || [])];
  dialog.showSaveDialog = async (...given) => {
    const options = given.length > 1 ? given[given.length - 1] || {} : given[0] || {};
    const file = queue.shift() || null;
    store.asked.push({ suggested: String(options.defaultPath || ''), extensions: (options.filters || []).flatMap(filter => filter.extensions || []), answered: file });
    return file ? { canceled: false, filePath: file } : { canceled: true, filePath: undefined };
  };
  return true;
}

// Puts the program's own Save window back.
function restoreSaveWindows(electron) {
  const store = globalThis.brightdeskTestSave;
  if (!store) return false;
  electron.dialog.showSaveDialog = store.own;
  return true;
}

// Answers the system's Open and Save windows inside the program's main process, as a person would, with the files this
// check chose. It runs there through Node's inspector (--inspect), so nothing in Brightdesk Pages is changed for the
// test. Each chosen file answers one window, in order; any other window is cancelled. Every window asked for is noted,
// so the check sees which windows Pages really opened.
function answerSystemWindows(electron, chosen) {
  const { dialog } = electron;
  const store = (globalThis.brightdeskTestWindows ||= { own: { save: dialog.showSaveDialog, open: dialog.showOpenDialog } });
  store.asked = [];
  const queue = { save: [...(chosen?.save || [])], open: [...(chosen?.open || [])] };
  const reply = kind => async (...given) => {
    const options = given.length > 1 ? given[given.length - 1] || {} : given[0] || {};
    const file = queue[kind].shift() || null;
    store.asked.push({
      kind,
      title: String(options.title || ''),
      defaultPath: String(options.defaultPath || ''),
      extensions: (options.filters || []).flatMap(filter => filter.extensions || []),
      answered: file
    });
    if (!file) return kind === 'save' ? { canceled: true } : { canceled: true, filePaths: [] };
    return kind === 'save' ? { canceled: false, filePath: file } : { canceled: false, filePaths: [file] };
  };
  dialog.showSaveDialog = reply('save');
  dialog.showOpenDialog = reply('open');
  return true;
}

// Puts the program's own Open and Save windows back.
function restoreSystemWindows(electron) {
  const store = globalThis.brightdeskTestWindows;
  if (!store) return false;
  electron.dialog.showSaveDialog = store.own.save;
  electron.dialog.showOpenDialog = store.own.open;
  return true;
}

// Runs one of the helpers above in the program's main process, with Electron as the main process sees it.
const inMain = action => `value => (${action})(process.mainModule.require('electron'), value)`;

// The order of the windows asked for, as "save:file, open:file".
const windowOrder = asked => asked.map(item => `${item.kind}:${item.answered && path.basename(item.answered)}`).join(', ');

// File > the page of the left rail, as a person clicks it. Pages' File button is #pages-file-button.
async function openFilePage(page, id) {
  await page.click('#pages-file-button');
  await until(`the File ${id} page`, () =>
    page.run(`id => {
      const rail = document.querySelector('.bd-file-area:not([hidden]) .bd-file-rail button[data-page="' + id + '"]');
      if (!rail) return false;
      rail.click();
      return rail.getAttribute('aria-current') === 'page';
    }`, id)
  );
}

// Clicks a visible button whose words contain the text, inside the given part of the window.
const pressContaining = (page, within, words) =>
  until(`a button with "${words}"`, () =>
    page.run(`(within, words) => {
      const button = [...document.querySelectorAll(within + ' button')].find(item => item.getClientRects().length && !item.disabled && item.textContent.includes(words));
      if (!button) return false;
      button.click();
      return true;
    }`, within, words)
  );


// Accepts the Terms when the program asks for them (Linux packages do on first launch) and opens the work window.
// The main process is opened for inspection too, so the check can answer the system's Save window there.
async function openProduct(program, profile, internet, more = []) {
  const port = await freePort();
  const mainPort = await freePort();
  const child = start(program, profile, port, internet.port, [`--inspect=127.0.0.1:${mainPort}`, ...more]);
  const first = await Page.open(port, /(terms|index)\.html/i);
  if (/terms\.html/i.test(first.url)) {
    await until('the Terms', () =>
      first.run(`() => {
      const agree = document.querySelector('#agree');
      if (!agree) return false;
      agree.checked = true;
      agree.dispatchEvent(new Event('change', { bubbles: true }));
      const accept = document.querySelector('#accept');
      if (accept.disabled) return false;
      setTimeout(() => accept.click(), 50);
      return true;
    }`)
    );
  }
  first.close();
  const page = await Page.open(port, /index\.html/i);
  await until('Brightdesk Pages to finish opening', () => page.run("() => document.readyState === 'complete' && !!document.getElementById('editor') && typeof executePagesQuickCommand === 'function' && !!window.BrightdeskDocumentShelf"), 60);
  await pause(2500);
  await closeHome(page);
  // A question from the window would stop it until a person answered, so they are answered and written down.
  await page.run("() => { window.acceptanceSaid = []; window.alert = message => { window.acceptanceSaid.push(String(message)); }; window.confirm = message => { window.acceptanceSaid.push(String(message)); return true; }; }");
  page.mainPort = mainPort;
  return { child, page, port };
}

// Pages opens on its Home page, like Word's start screen. Esc closes it; if it is still there, its Back button does.
async function closeHome(page) {
  try {
    await leaveHome(page);
  } catch {
    await until('the Back button of the Home page to close it', () =>
      page.run(`() => {
        const home = [...document.querySelectorAll('[data-page="home"][aria-current="page"]')].some(item => item.getClientRects().length > 0);
        if (!home) return true;
        document.querySelector('.bd-file-area:not([hidden]) .is-back')?.click();
        return false;
      }`), 15);
  }
}

// The Save button on the quick access bar, as a customer presses it.
const save = page => page.run(`() => { document.querySelector('#pages-quick-access [data-pages-command="save"]').click(); return true; }`);
const kept = page => page.run("() => localStorage.getItem('brightdesk-docs-v3') || ''");
const keptPages = async page => JSON.parse((await kept(page)) || '{}').pages || {};
const shelf = page => page.run("async () => (await window.BrightdeskDocumentShelf.openStore('brightdesk-pages-documents').all()).map(item => ({ name: item.name, data: item.data }))");
const onScreen = (page, words) => page.run("words => document.getElementById('editor').innerText.includes(words)", words);

// Types into the document at its end, through the keyboard input of the window.
async function typeAtEnd(page, words) {
  await page.run(`() => {
    const editor = document.getElementById('editor');
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }`);
  await page.send('Input.insertText', { text: words });
}

// Selects one word in the document, as a customer does with the mouse, ready for a ribbon button.
const selectWord = (page, word) =>
  page.run(`word => {
    const editor = document.getElementById('editor');
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode()) && !node.data.includes(word));
    if (!node) return false;
    const at = node.data.indexOf(word);
    const range = document.createRange();
    range.setStart(node, at);
    range.setEnd(node, at + word.length);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }`, word);

// The Bold button of the Home ribbon, and the Font and Size menus, used the way their own code uses them.
async function format(page, word) {
  if (!(await selectWord(page, word))) throw new Error(`The word ${word} is not in the document.`);
  await page.run(`() => {
    const button = document.querySelector('[data-pages-format="bold"]');
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    button.click();
    return true;
  }`);
  for (const [id, value] of [['pages-font-family', 'Source Serif 4'], ['pages-font-size', '18pt']]) {
    if (!(await selectWord(page, word))) throw new Error(`The word ${word} went missing while formatting.`);
    const done = await page.run(`(id, value) => {
      const select = document.getElementById(id);
      if (!select) return false;
      select.dispatchEvent(new Event('pointerdown'));
      select.value = value;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }`, id, value);
    if (!done) throw new Error(`The ${id} menu is missing from the Home ribbon.`);
  }
}

// How the word looks on the screen.
const looks = (page, word) =>
  page.run(`word => {
    const editor = document.getElementById('editor');
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode()) && !node.data.includes(word));
    if (!node) return null;
    const style = getComputedStyle(node.parentElement);
    return document.fonts.load('24px "Source Serif 4"', word).then(faces => ({ weight: Number(style.fontWeight), family: style.fontFamily, size: style.fontSize, loaded: faces.length }));
  }`, word);

function looksRight(look) {
  return look && look.weight >= 600 && /Source Serif 4/.test(look.family) && look.size === '24px' && look.loaded > 0;
}

// Find in the navigation pane, as tests/offline/product-steps.js uses it; answers how many matches it reports.
async function find(page, words) {
  await page.run(`words => {
    const box = document.getElementById('pages-find-query');
    box.value = words;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }`, words);
  return until(`Find to report "${words}"`, () => page.run(`() => {
    const found = (document.getElementById('pages-find-status').textContent || '').match(/(\\d+) match/);
    return found ? Number(found[1]) : 0;
  }`), 20);
}

// File, then a tile or a row of the File area, by the words on it.
async function fileArea(page, words) {
  await page.run("() => { document.getElementById('pages-file-button').click(); return true; }");
  await until(`"${words}" in the File area`, () => page.run(`words => {
    const items = [...document.querySelectorAll('.bd-file-area:not([hidden]) .bd-file-tile, .bd-file-area:not([hidden]) .bd-file-row, .bd-file-area:not([hidden]) .bd-tpl-blank')].filter(item => item.getClientRects().length);
    const item = items.find(each => each.textContent.includes(words));
    if (!item) return false;
    item.click();
    return true;
  }`, words), 20);
}

// Closes the window the way the close button does, and waits for Brightdesk Pages to finish.
async function closeWindow(page, child, port) {
  await page.run('() => { setTimeout(() => window.close(), 50); return true; }');
  page.close();
  await until('the window to close', async () => {
    if (child.exitCode !== null || child.signalCode !== null) return true;
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json().catch(() => []);
    return !targets.some(item => item.type === 'page' && /index\.html/i.test(item.url));
  }, 30);
  const exited = await Promise.race([new Promise(resolve => child.once('exit', () => resolve(true))), pause(10000).then(() => child.exitCode !== null)]);
  // macOS keeps a program running with no window, as it does for every program.
  if (!exited) await cutPower(child);
  return exited;
}

// One second of a quiet tone, made here, so dictation has sound to work on without a microphone.
const DICTATE = `async () => {
  const sound = new Float32Array(16000);
  for (let i = 0; i < sound.length; i += 1) sound[i] = 0.05 * Math.sin((2 * Math.PI * 220 * i) / 16000);
  await window.brightdesk.startSpeech();
  try {
    const words = await window.brightdesk.recogniseSpeech(sound);
    return { started: true, answered: typeof words === 'string', words };
  } finally {
    await window.brightdesk.stopSpeech();
  }
}`;

// A small Word document with a heading, bold words and the marker, made here with the docx library Pages itself uses.
async function writeWordFile(file, words) {
  const docx = require('docx');
  const document = new docx.Document({
    sections: [
      {
        children: [
          new docx.Paragraph({ text: 'Imported letter', heading: docx.HeadingLevel.HEADING_1 }),
          new docx.Paragraph({ children: [new docx.TextRun({ text: 'Important', bold: true }), new docx.TextRun(` ${words}`)] })
        ]
      }
    ]
  });
  fs.writeFileSync(file, await docx.Packer.toBuffer(document));
}

async function main() {
  const program = process.argv[2] && path.resolve(process.argv[2]);
  if (!program || !fs.existsSync(program)) throw new Error('Give the path of the installed program.');
  const reportFile = process.argv.find(item => item.startsWith('--report='))?.slice('--report='.length);
  const label = process.argv.find(item => item.startsWith('--label='))?.slice('--label='.length) || 'installed program';

  const M = `BDP${crypto.randomBytes(5).toString('hex')}`;
  // Every place customer words appear: documents, titles, a file, and the folders on this computer.
  const words = {
    titleA: `Letter ${M}`,
    bodyA: `Body ${M} alpha`,
    formatted: `Formatted${M}`,
    titleB: `Second ${M}`,
    bodyB: `Second body ${M}-b`,
    typedWhileFailing: `Typed while offline ${M}`,
    unsaved: `Not yet saved ${M}-r`,
    imported: `Imported words ${M}-docx`,
    legacy: `Legacy words ${M}-legacy`
  };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `brightdesk-accept-${M}-`));
  const profile = path.join(work, 'customer');
  const legacyProfile = path.join(work, 'earlier-customer');
  const wordFile = path.join(work, `letter ${M}.docx`);

  const cases = new Cases();
  const internet = await standInInternet();
  let child;
  let page;
  let port;
  let fontAskedAt = Infinity;
  const report = { product: 'Brightdesk Pages', label, program, platform: `${os.type()} ${os.release()} ${os.version?.() || ''} (${process.platform} ${process.arch})`, commit: process.env.GITHUB_SHA || null, startedAt: new Date().toISOString() };
  try {
    await writeWordFile(wordFile, words.imported);

    // ---------- First launch: offline from the start ----------
    ({ child, page, port } = await openProduct(program, profile, internet));

    await cases.check('OF-003', 'Create, edit, format and save a document, start a second one with New, find, and reopen the first from Recent', async () => {
      await page.type('#doc-title', words.titleA);
      await page.press('Tab');
      await typeAtEnd(page, `${words.bodyA} ${words.formatted} end.`);
      await until('the typed words in the document', () => onScreen(page, words.formatted), 10);
      await format(page, words.formatted);
      const look = await until('the formatting on screen', async () => {
        const value = await looks(page, words.formatted);
        return looksRight(value) && value;
      }, 15);
      await save(page);
      const stored = await until('the formatted document to be saved on this computer', async () => {
        const doc = await keptPages(page);
        const facts = documentFacts(doc.html, words.formatted);
        return doc.title === words.titleA && facts.has && facts.bold && facts.font && facts.size && facts;
      }, 15);
      // New: the first document is put aside on this computer and a blank one opens.
      await fileArea(page, 'Blank document');
      await until('a blank document', async () => !(await onScreen(page, words.bodyA)) && (await keptPages(page)).title !== words.titleA, 15);
      await page.type('#doc-title', words.titleB);
      await page.press('Tab');
      await typeAtEnd(page, words.bodyB);
      await until('the second document to be saved', async () => (await keptPages(page)).html?.includes(words.bodyB), 15);
      const found = await find(page, `${M}-b`);
      // Open the first one again from Recent; the second is put aside in its turn.
      await fileArea(page, words.titleA);
      const back = await until('the first document back, as it was', async () => {
        const value = await looks(page, words.formatted);
        return (await onScreen(page, words.bodyA)) && looksRight(value) && value;
      }, 20);
      const aside = await until('the second document in Recent', async () => (await shelf(page)).find(item => item.name === words.titleB && item.data.includes(words.bodyB)), 15);
      return `document "${words.titleA}" typed, one word made bold, Source Serif 4 and 18 pt (on screen: weight ${look.weight}, ${look.size}; the bundled font loaded offline, ${look.loaded} face(s)) and saved with that formatting (${JSON.stringify(stored)}); New put it aside and opened a blank document; a second document was typed and saved; Find reported ${found} match(es); the first document reopened from Recent with its formatting (weight ${back.weight}, ${back.family.split(',')[0]}, ${back.size}) and the second was kept in Recent ("${aside.name}")`;
    });

    await cases.check('OF-011', 'Bundled fonts and language packs work offline; a language that is not provided only affects itself', async () => {
      const fonts = await page.run(`async () => {
        const library = await window.brightdeskFonts.call('getLibrary');
        const families = library.value?.families || [];
        const bundled = families.filter(item => item.distribution === 'bundled' && item.status === 'ready');
        const first = bundled.find(item => item.files?.length);
        const face = first && (await window.brightdeskFonts.call('loadFace', first.id, first.files[0].face.id));
        const bytes = face?.value?.byteLength ?? face?.value?.length ?? 0;
        return { bundled: bundled.length, family: first?.family, bytes, error: library.error?.message || face?.error?.message };
      }`);
      if (!fonts.bundled || !fonts.bytes) throw new Error(`Bundled fonts: ${JSON.stringify(fonts)}`);
      const languages = await page.run(`async () => {
        const packs = await window.brightdesk.listLanguagePacks();
        const code = (packs.available || []).map(pack => pack.code).find(item => !/^en/i.test(item));
        const installed = code ? await window.brightdesk.installLanguagePack(code) : null;
        const proofing = code ? await window.brightdesk.setProofingLanguage(code) : null;
        const after = await window.brightdesk.listLanguagePacks();
        let missing;
        try { await window.brightdesk.installLanguagePack('zz-ZZ'); missing = 'accepted'; } catch (error) { missing = error.message; }
        return { offered: (packs.available || []).length, code, installed, listed: (after.installed || []).some(pack => pack.code === code), proofing, missing };
      }`);
      if (!languages.installed?.ok || !languages.listed) throw new Error(`Language pack: ${JSON.stringify(languages)}`);
      if (languages.missing === 'accepted') throw new Error('A language that is not provided was accepted.');
      const words = await page.run(`async () => {
        const grammar = await window.brightdesk.checkGrammar({ paragraphs: ['This are a sentence.'], locale: 'en-AU' });
        const synonyms = await window.brightdesk.findSynonyms('happy');
        return { grammar: grammar.length, first: grammar[0]?.message, synonyms: (synonyms.groups || []).flatMap(group => group.words).slice(0, 5) };
      }`);
      if (!words.grammar || !words.synonyms.length) throw new Error(`Grammar and synonyms: ${JSON.stringify(words)}`);
      return `${fonts.bundled} bundled font families, ${fonts.family} read (${fonts.bytes} bytes); language pack ${languages.code} of ${languages.offered} installed and chosen for proofing (${JSON.stringify(languages.proofing)}); a language that is not provided gave only its own message ("${languages.missing.slice(0, 120)}"); the bundled grammar checker found ${words.grammar} problem(s) in "This are a sentence." and the bundled thesaurus gave ${JSON.stringify(words.synonyms)} for "happy"`;
    });

    await cases.check('OF-011 spelling', 'English spelling works offline with the checker that comes with Pages', async () => {
      const spelling = await page.run(`async () => {
        const { spelling: locale } = await window.brightdesk.setProofingLanguage('en-AU');
        return { locale, wrong: await window.brightdesk.checkWords({ words: ['sentense', 'sentence'], locale }) };
      }`);
      if (spelling.wrong.map(item => item.word).join() !== 'sentense' || !spelling.wrong[0].fixes.includes('sentence')) throw new Error(`Spelling: ${JSON.stringify(spelling)}`);
      return `"sentense" was found wrong and "sentence" was offered (${spelling.locale})`;
    });

    await cases.check('OF-011 dictation', 'Dictation with the bundled speech model and no internet', async () => {
      const asked = internet.asked.length;
      const heard = await page.run(DICTATE);
      if (!heard.started || !heard.answered) throw new Error(JSON.stringify(heard));
      if (internet.asked.length !== asked) throw new Error(`Dictation asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
      const said = heard.words.trim()
        ? `it answered ${JSON.stringify(heard.words)} for the generated tone`
        : 'it produced no words from synthetic sound (expected)';
      return `the bundled speech model started, processed one second of generated sound and stopped without any network request; ${said} - speech recognition itself was not verified. A real microphone was not used: the test computers have none.`;
    });

    // Close, as with the close button. AutoSave has kept everything, so Pages closes without asking.
    const closed = await closeWindow(page, child, port);
    page = null;
    child = null;

    // ---------- Second launch: offline, same customer ----------
    ({ child, page, port } = await openProduct(program, profile, internet));

    await cases.check('OF-003 close and reopen', 'The document and its formatting are there after closing and opening Pages again', async () => {
      const look = await until('the document after reopening', async () => {
        const value = await looks(page, words.formatted);
        return (await onScreen(page, words.bodyA)) && looksRight(value) && value;
      }, 30);
      const aside = (await shelf(page)).some(item => item.name === words.titleB);
      if (!aside) throw new Error('The second document left Recent.');
      return `Pages ${closed ? 'closed by itself' : 'closed its window (macOS keeps the program running, so it was then ended)'}; reopened, the first document showed its bold Source Serif 4 18 pt word (weight ${look.weight}, ${look.size}) and the second document was still in Recent`;
    });

    await cases.check('OF-007', 'The update check and a font download fail cleanly offline while typing goes on and saves', async () => {
      fontAskedAt = Math.min(fontAskedAt, internet.asked.length);
      const outcome = await page.run(`async words => {
        const settle = promise => Promise.race([Promise.resolve(promise).then(value => ({ settled: true, value }), error => ({ settled: true, error: String(error?.message || error) })), new Promise(done => setTimeout(() => done({ settled: false }), 30000))]);
        const library = (await window.brightdeskFonts.call('getLibrary')).value;
        const wanted = library.families.find(item => item.status === 'download-required');
        const download = wanted ? settle(window.brightdeskFonts.call('download', wanted.id)) : Promise.resolve({ settled: true, value: 'none to download' });
        const update = settle(window.brightdesk.checkForUpdates());
        const editor = document.getElementById('editor');
        editor.focus();
        editor.insertAdjacentHTML('beforeend', '<p>' + words + '</p>');
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        const [fontResult, updateResult] = await Promise.all([download, update]);
        const after = wanted && (await window.brightdeskFonts.call('getLibrary')).value.families.find(item => item.id === wanted.id);
        return { font: wanted?.family, fontId: wanted?.id, fontResult, statusAfter: after?.status, updateResult };
      }`, words.typedWhileFailing);
      if (!outcome.fontResult.settled || !outcome.updateResult.settled) throw new Error(`An optional action did not finish: ${JSON.stringify(outcome)}`);
      if (outcome.fontId && (!outcome.fontResult.value?.error || outcome.statusAfter !== 'download-required')) throw new Error(`The font download claimed to work offline or left something behind: ${JSON.stringify(outcome)}`);
      await until('the words typed meanwhile to be kept', async () => (await kept(page)).includes(words.typedWhileFailing), 15);
      if (!(await onScreen(page, words.bodyA))) throw new Error('The document left the screen.');
      return `font "${outcome.font}" download ended with "${String(outcome.fontResult.value?.error?.message || '').slice(0, 120)}" and stayed not downloaded; update check answered ${JSON.stringify(outcome.updateResult.value || outcome.updateResult.error).slice(0, 160)}; typing meanwhile was saved and the document stayed on screen`;
    });

    await cases.check('OF-008', 'After reconnecting, without a restart, the optional action works again and nothing is repeated by itself', async () => {
      internet.connected = true;
      const before = internet.asked.length;
      await pause(10000);
      const unasked = internet.asked.slice(before).filter(target => !UPDATE_HOSTS.test(target));
      if (unasked.length) throw new Error(`Requests nobody asked for after reconnecting: ${JSON.stringify(unasked)}`);
      await page.run("() => window.brightdeskFonts.call('refreshCatalogue')");
      if (!internet.reached.includes(FONT_HOST)) throw new Error('Asking for new fonts did not reach the catalogue after reconnecting.');
      const text = await kept(page);
      if (![words.bodyA, words.formatted, words.typedWhileFailing].every(word => text.includes(word))) throw new Error('The work changed after reconnecting.');
      return 'nothing was asked for in the 10 seconds after reconnecting (the failed font download was not repeated); asking for new fonts reached the catalogue again; the document was unchanged';
    });
    internet.connected = false;

    // A recovery copy of work AutoSave has not saved: the customer turns AutoSave off and types, then the power goes.
    const banner = await page.run("() => !document.getElementById('recovery-banner').hidden");
    if (banner) {
      // A copy left from the first session is offered; the customer discards it, so the next copy is a new one.
      await page.run("() => { document.getElementById('recovery-discard').click(); return true; }");
      await until('the earlier recovery copy to go', () => page.run("() => document.getElementById('recovery-banner').hidden"), 15);
    }
    await page.run("() => { const button = document.getElementById('pages-autosave'); if (button.getAttribute('aria-checked') === 'true') button.click(); return button.getAttribute('aria-checked'); }");
    await typeAtEnd(page, ` ${words.unsaved}`);
    await until('the unsaved words to reach the recovery copy', () => page.run("async words => (await window.brightdesk.readRecovery('pages-active'))?.html?.includes(words)", words.unsaved), 40);
    const savedBeforeStop = (await kept(page)).includes(words.unsaved);
    page.close();
    await cutPower(child);

    // ---------- Interruption at the recovery copy's write boundary, made on purpose while Pages is closed ----------
    // The writer puts the whole copy in a temporary file and only then renames it. Stopped before the rename, this is what is left.
    const recovery = path.join(profile, 'recovery');
    const complete = path.join(recovery, 'pages-active.json');
    if (!fs.existsSync(complete)) throw new Error(`The recovery copy was not where Pages keeps it: ${complete}`);
    const whole = fs.readFileSync(complete);
    const half = path.join(recovery, `pages-active.json.99999.${crypto.randomBytes(8).toString('hex')}.tmp`);
    fs.writeFileSync(half, whole.subarray(0, Math.floor(whole.length / 2)));

    // ---------- Third launch: offline, after the sudden stop ----------
    ({ child, page, port } = await openProduct(program, profile, internet));

    await cases.check('OF-002/OF-003 reopen', 'Everything saved is there after a sudden stop and a restart', async () => {
      const text = await until('the saved work', async () => {
        const value = await kept(page);
        return [words.titleA, words.bodyA, words.formatted, words.typedWhileFailing].every(word => value.includes(word)) && value;
      }, 30);
      const look = await looks(page, words.formatted);
      if (!looksRight(look)) throw new Error(`The formatting changed: ${JSON.stringify(look)}`);
      const aside = (await shelf(page)).some(item => item.name === words.titleB && item.data.includes(words.bodyB));
      if (!aside) throw new Error('The second document left Recent.');
      const found = await find(page, M);
      return `the document, its formatting and the words typed while offline were kept (${text.length} characters stored); the second document is still in Recent; Find reported ${found} match(es)`;
    });

    await cases.check('OF-005', 'A recovery copy stopped half way is ignored; the last complete copy brings back the words AutoSave had not saved', async () => {
      if (savedBeforeStop) throw new Error('The words were saved before the stop although AutoSave was off, so recovery is not being tested.');
      if ((await kept(page)).includes(words.unsaved)) throw new Error('The unsaved words were in the saved document already.');
      const listed = await page.run('() => window.brightdesk.listRecoveries()');
      if (listed.length !== 1 || listed[0].id !== 'pages-active') throw new Error(`Recovery copies offered: ${JSON.stringify(listed)}`);
      await until('the recovery banner', () => page.run("() => !document.getElementById('recovery-banner').hidden"), 20);
      await page.run("() => { document.getElementById('recovery-open').click(); return true; }");
      await until('the recovered words on screen', () => onScreen(page, words.unsaved), 20);
      await save(page);
      await until('the recovered words to be saved', async () => (await kept(page)).includes(words.unsaved), 15);
      await page.run("() => { const button = document.getElementById('pages-autosave'); if (button.getAttribute('aria-checked') !== 'true') button.click(); return true; }");
      if (!fs.existsSync(half)) throw new Error('The half-written copy was removed, so the check cannot say it was ignored.');
      return `with AutoSave off the words were only in the recovery copy when the power went; the half-written temporary copy beside it (${Math.floor(whole.length / 2)} of ${whole.length} bytes) was not offered, only the complete copy was; "Recover copy" brought the words back and Save kept them. Chromium's own local storage journal cannot be stopped at a chosen byte from outside; the sudden stop after saving is covered by the reopen case.`;
    });
    // Chromium writes local storage to disk a few seconds after a change (see README "Saved work after a sudden stop").
    await pause(8000);
    page.close();
    await cutPower(child);

    // ---------- Fourth launch: a Word document opened from the computer, as "Open with" does ----------
    ({ child, page, port } = await openProduct(program, profile, internet, [wordFile]));

    await cases.check('OF-004', 'A Word document named when Pages starts opens offline, keeps its look and is found by Find; the open document is put aside', async () => {
      await until('the Word document to open', () => onScreen(page, words.imported), 30);
      const look = await page.run(`() => {
        const editor = document.getElementById('editor');
        const bold = [...editor.querySelectorAll('*')].some(item => item.children.length === 0 && item.textContent.includes('Important') && Number(getComputedStyle(item).fontWeight) >= 600);
        return { heading: editor.querySelector('h1')?.textContent.trim() || '', bold };
      }`);
      if (look.heading !== 'Imported letter' || !look.bold) throw new Error(`The Word document lost its look: ${JSON.stringify(look)}`);
      const found = await find(page, `${M}-docx`);
      await until('the opened document to be kept', async () => (await kept(page)).includes(words.imported), 15);
      const aside = await until('the earlier document in Recent', async () => {
        const all = await shelf(page);
        return all.find(item => item.data.includes(words.bodyA) && item.data.includes(words.unsaved)) || JSON.stringify(all.map(item => ({ name: item.name, first: item.data.includes(words.bodyA), recovered: item.data.includes(words.unsaved) }))) + ' ' + (await page.run('() => JSON.stringify(window.acceptanceSaid)'));
      }, 15);
      if (typeof aside === 'string') throw new Error(`The document that was open is not in Recent: ${aside}`);
      return `the Word document opened with its heading and bold words, Find reported ${found} match(es), and the document that was open went to Recent ("${aside.name}"). Writing the Word file is checked next, in "OF-004 export file".`;
    });

    await cases.check('OF-004 export file', 'Export the document as a Word file through Export and the system\u2019s Save window, and read the file back from disk', async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save window could not be answered.` };
      }
      const file = path.join(work, `Exported ${M}`, `Letter ${M}.docx`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const asked = internet.asked.length;
      try {
        await main.run(inMain(answerSaveWindows), { save: [file] });
        // Export is the button the File page's Export entry uses.
        await page.run("() => document.getElementById('export-button').click()");
        const windows = await until("the system's Save window", async () => {
          const list = await main.run('() => globalThis.brightdeskTestSave.asked');
          return list.length && list;
        }, 20);
        await until('the Word file on disk', () => fs.existsSync(file) && fs.statSync(file).size > 0, 60);
        await pause(1000);
        const { value: text } = await require('mammoth').extractRawText({ path: file });
        if (windows.length !== 1 || !windows[0].extensions.includes('docx')) throw new Error(`Pages asked for these Save windows: ${JSON.stringify(windows)}`);
        if (!text.includes(words.imported) || !text.includes('Imported letter')) throw new Error(`The Word file lost the words: ${text.slice(0, 200)}`);
        if (internet.asked.length !== asked) throw new Error(`Exporting asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
        return `in the installed program, Export opened the system's Save window (suggested "${windows[0].suggested}", file types: ${windows[0].extensions.join(', ')}); the test answered it with "${path.basename(file)}", and the Word file Pages wrote opens with a Word reader and holds the heading and the imported words (${fs.statSync(file).size} bytes), with nothing asked of the internet. The window was answered inside the program's main process, reached with --inspect, because an unattended test cannot click it.`;
      } finally {
        await main.run(inMain(restoreSaveWindows)).catch(() => {});
        main.close();
      }
    });

    await cases.check('OF-004 OpenDocument file and the Open window', "Save the document as OpenDocument text through File > Export and the system's Save window, then open the Word file from \"OF-004 export file\" again through File > Open > This computer and the system's Open window", async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save and Open windows could not be answered.` };
      }
      const word = path.join(work, `Exported ${M}`, `Letter ${M}.docx`);
      const folder = path.join(work, `Saved ${M}`);
      fs.mkdirSync(folder, { recursive: true });
      const odt = path.join(folder, `Copy ${M}.odt`);
      const asked = internet.asked.length;
      const windows = [];
      try {
        if (!fs.existsSync(word)) throw new Error(`The Word file from "OF-004 export file" is not there (${path.basename(word)}), so there is nothing to open.`);
        // OpenDocument text, written by Pages through File > Export and the Save window. Pages opens no OpenDocument
        // files, so the check unpacks the package and reads its words itself.
        await main.run(inMain(answerSystemWindows), { save: [odt] });
        await openFilePage(page, 'export');
        await pressContaining(page, '.bd-file-area:not([hidden]) .bd-file-export', 'OpenDocument text');
        await until('the Save button', () => page.run(`() => {
          const go = document.querySelector('.bd-file-area:not([hidden]) .bd-file-export .bd-print-go');
          if (!go) return false;
          go.click();
          return true;
        }`), 10);
        await until("the system's Save window", async () => (await main.run('() => globalThis.brightdeskTestWindows.asked.length')) > 0, 20);
        windows.push(...(await main.run('() => globalThis.brightdeskTestWindows.asked')));
        const open = await until('the saved .odt file to be complete', async () => {
          try {
            const zip = await require('jszip').loadAsync(fs.readFileSync(odt));
            const kind = await zip.file('mimetype')?.async('string');
            const content = await zip.file('content.xml')?.async('string');
            return kind === 'application/vnd.oasis.opendocument.text' && content?.includes(words.imported) && { kind };
          } catch {
            return false;
          }
        }, 30);
        const left = fs.readdirSync(folder).filter(name => name !== path.basename(odt));
        if (left.length) throw new Error(`Saving left other files behind: ${left.join(', ')}`);
        // The Word file opened again through File > Open > This computer and the Open window.
        await main.run(inMain(answerSystemWindows), { open: [word] });
        await page.run("() => { document.getElementById('editor').innerHTML = '<p>Before opening</p>'; document.getElementById('editor').dispatchEvent(new Event('input', { bubbles: true })); }");
        await openFilePage(page, 'open');
        await pressContaining(page, '.bd-file-area:not([hidden])', 'This computer');
        await until('the Word file to open', () => onScreen(page, words.imported), 30);
        windows.push(...(await main.run('() => globalThis.brightdeskTestWindows.asked')));
        const found = await find(page, `${M}-docx`);
        if (!found) throw new Error('Find did not locate the words of the opened Word file.');
        if (windowOrder(windows) !== `save:${path.basename(odt)}, open:${path.basename(word)}`) throw new Error(`Pages asked for other windows than expected: ${windowOrder(windows)}`);
        if (!windows[0].extensions.includes('odt') || !windows[1].extensions.includes('docx')) throw new Error(`The windows offered other file types: ${JSON.stringify(windows)}`);
        if (internet.asked.length !== asked) throw new Error(`Saving or opening asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
        return `in the installed program, File > Export > OpenDocument text > Save opened the system's Save window (file types: ${windows[0].extensions.join(', ')}); answered with "${path.basename(odt)}" in a folder of its own, Pages wrote a complete OpenDocument package (${open.kind}, ${fs.statSync(odt).size} bytes) whose content holds the document's words, and left no other file. File > Open > This computer opened the system's Open window (file types include ${windows[1].extensions.slice(0, 5).join(', ')}…); answered with "${path.basename(word)}", Pages showed its words and Find reported ${found} match(es), with nothing asked of the internet. The windows were answered inside the program's main process, reached with --inspect, because an unattended test cannot click them.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
      }
    });

    await cases.check('OF-004 text formats', "Save the document as Rich Text, LaTeX, Markdown and plain text through File > Export and the system's Save window, and read each file back from disk", async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save window could not be answered.` };
      }
      const folder = path.join(work, `Formats ${M}`);
      fs.mkdirSync(folder, { recursive: true });
      const formats = [['Rich Text', 'rtf', text => text.startsWith('{\\rtf')], ['LaTeX document', 'tex', text => text.includes('\\begin{document}')], ['Markdown', 'md', () => true], ['Plain text', 'txt', () => true]];
      const asked = internet.asked.length;
      const written = [];
      try {
        // The document opened from the Word file is on screen; its words go into every file.
        await until('the Word file on screen', () => onScreen(page, words.imported), 15);
        for (const [choice, extension, looksRight] of formats) {
          const file = path.join(folder, `Copy ${M}.${extension}`);
          await main.run(inMain(answerSystemWindows), { save: [file] });
          await openFilePage(page, 'export');
          await pressContaining(page, '.bd-file-area:not([hidden]) .bd-file-export', choice);
          await until('the Save button', () => page.run(`() => {
            const go = document.querySelector('.bd-file-area:not([hidden]) .bd-file-export .bd-print-go');
            if (!go) return false;
            go.click();
            return true;
          }`), 10);
          const windows = await until(`the system's Save window for "${choice}"`, async () => {
            const list = await main.run('() => globalThis.brightdeskTestWindows.asked');
            return list.length && list;
          }, 20);
          if (windows.length !== 1 || windows[0].kind !== 'save' || !windows[0].extensions.includes(extension)) throw new Error(`For "${choice}" Pages asked for these windows: ${JSON.stringify(windows)}`);
          const text = await until(`the ${extension} file with the document's words`, () => fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(words.imported) && fs.readFileSync(file, 'utf8'), 30);
          if (!looksRight(text)) throw new Error(`The ${extension} file does not look like ${choice}: ${text.slice(0, 120)}`);
          written.push(`${choice} "${path.basename(file)}" ${Buffer.byteLength(text)} bytes`);
        }
        const left = fs.readdirSync(folder).filter(name => !formats.some(([, extension]) => name === `Copy ${M}.${extension}`));
        if (left.length) throw new Error(`Saving left other files behind: ${left.join(', ')}`);
        if (internet.asked.length !== asked) throw new Error(`Saving asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
        return `in the installed program, File > Export > each format > Save opened the system's Save window with that format's file type; answered with a file in a folder of its own, Pages wrote ${written.join('; ')}, each holding the document's words and starting the way its format does, left no other file and asked nothing of the internet. The windows were answered inside the program's main process, reached with --inspect, because an unattended test cannot click them.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
      }
    });

    await cases.check('OF-004 PDF', "Save the document as a PDF with the Save as PDF command and the system's Save window, and check the file on disk", async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save window could not be answered.` };
      }
      const folder = path.join(work, `PDF ${M}`);
      fs.mkdirSync(folder, { recursive: true });
      const file = path.join(folder, `Copy ${M}.pdf`);
      const asked = internet.asked.length;
      try {
        await main.run(inMain(answerSystemWindows), { save: [file] });
        // Save as PDF is the command the ribbon's Save as PDF button runs.
        await page.run('() => { exportPdf(); return true; }');
        const windows = await until("the system's Save window", async () => {
          const list = await main.run('() => globalThis.brightdeskTestWindows.asked');
          return list.length && list;
        }, 20);
        const bytes = await until('the PDF to be complete', () => {
          if (!fs.existsSync(file)) return false;
          const read = fs.readFileSync(file);
          return read.length > 1000 && read.subarray(0, 5).toString('latin1') === '%PDF-' && read.subarray(-1024).toString('latin1').includes('%%EOF') && read;
        }, 60);
        await until('Pages to say the PDF was exported', () => page.run("() => document.body.textContent.includes('PDF exported')"), 15);
        if (windows.length !== 1 || windows[0].kind !== 'save' || !windows[0].extensions.includes('pdf')) throw new Error(`Pages asked for these windows: ${JSON.stringify(windows)}`);
        const left = fs.readdirSync(folder).filter(name => name !== path.basename(file));
        if (left.length) throw new Error(`Saving left other files behind: ${left.join(', ')}`);
        if (internet.asked.length !== asked) throw new Error(`Saving asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
        return `in the installed program, Save as PDF opened the system's Save window (file types: ${windows[0].extensions.join(', ')}); answered with "${path.basename(file)}" in a folder of its own, Pages wrote a complete PDF of ${bytes.length} bytes (starts with %PDF-, ends with %%EOF), said "PDF exported", left no other file and asked nothing of the internet. The window was answered inside the program's main process, reached with --inspect, because an unattended test cannot click it.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
      }
    });

    await cases.check('OF-004 project file', "Save the document as a Brightdesk project through the system's Save window, and read the project file back with Pages' own reader", async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save window could not be answered.` };
      }
      const { openOfficeFile } = require('../src/file-service');
      const folder = path.join(work, `Project ${M}`);
      fs.mkdirSync(folder, { recursive: true });
      const file = path.join(folder, `Copy ${M}.bdesk`);
      const asked = internet.asked.length;
      try {
        await main.run(inMain(answerSystemWindows), { save: [file] });
        // Save project is the command Pages' File page and keyboard shortcut run.
        await page.run('() => { saveProject(); return true; }');
        const windows = await until("the system's Save window", async () => {
          const list = await main.run('() => globalThis.brightdeskTestWindows.asked');
          return list.length && list;
        }, 20);
        const back = await until('the project file to be complete', async () => {
          try {
            const opened = await openOfficeFile(file, {});
            return opened && JSON.stringify(opened).includes(words.imported) && opened;
          } catch {
            return false;
          }
        }, 30);
        await until('Pages to say the project was saved', () => page.run("() => document.body.textContent.includes('Project saved')"), 15);
        if (windows.length !== 1 || windows[0].kind !== 'save' || !windows[0].extensions.includes('bdesk')) throw new Error(`Pages asked for these windows: ${JSON.stringify(windows)}`);
        const left = fs.readdirSync(folder).filter(name => name !== path.basename(file));
        if (left.length) throw new Error(`Saving left other files behind: ${left.join(', ')}`);
        if (internet.asked.length !== asked) throw new Error(`Saving asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
        return `in the installed program, Save project opened the system's Save window (file types: ${windows[0].extensions.join(', ')}); answered with "${path.basename(file)}" in a folder of its own, Pages wrote a project file of ${fs.statSync(file).size} bytes that Pages' own reader opened with the document's words (${back.kind || 'project'}), said "Project saved", left no other file and asked nothing of the internet. The window was answered inside the program's main process, reached with --inspect, because an unattended test cannot click it.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
      }
    });
    page.close();
    await cutPower(child);

    // ---------- Earlier storage format: a fresh customer whose document is in the format before the current one ----------
    await cases.check('OF-012', 'A document kept in the earlier storage format opens offline and is saved in the current one', async () => {
      ({ child, page, port } = await openProduct(program, legacyProfile, internet));
      await page.run(`words => {
        localStorage.removeItem('brightdesk-docs-v3');
        localStorage.setItem('brightdesk-docs-v2', JSON.stringify({ pages: { title: 'Legacy letter', html: '<p>' + words + '</p>' } }));
      }`, words.legacy);
      await pause(4000);
      page.close();
      await cutPower(child);
      ({ child, page, port } = await openProduct(program, legacyProfile, internet));
      await until('the earlier document on screen', () => onScreen(page, words.legacy), 30);
      const title = await page.run("() => document.getElementById('doc-title').value");
      await typeAtEnd(page, ' edited');
      await until('the document to be saved in the current format', async () => (await kept(page)).includes(words.legacy), 15);
      page.close();
      await cutPower(child);
      return `the earlier document "${title}" opened with its words and, after an edit, was saved in the current format. A migration stopped half way was not tested: the earlier format is read in memory and written only by the next save.`;
    });
    page = null;
    child = null;

    // ---------- What went out ----------
    await cases.check('OF-010', 'No customer words, file names or folders were sent; only allowed places were asked for', async () => {
      const leaks = findWords(internet.carried, [M, profile, work]);
      if (leaks.length) throw new Error(`Customer words in requests: ${JSON.stringify(leaks)}`);
      const places = [...new Set(internet.asked)];
      const outside = places.filter(target => target !== FONT_HOST && !UPDATE_HOSTS.test(target));
      if (outside.length) throw new Error(`Places outside the allowlist: ${JSON.stringify(outside)}`);
      const earlyFont = internet.asked.slice(0, fontAskedAt).filter(target => target === FONT_HOST);
      if (earlyFont.length) throw new Error('The font catalogue was asked before the customer asked for a font.');
      return `${internet.carried.length} requests were inspected (start lines, headers and the start of each secure connection; the stand-in hangs up there, so nothing more could be sent); none carried the marker ${M}, the document titles, the Word file name or the customer folders. Places asked for: ${places.join(', ') || 'none'}`;
    });

    report.notRun = [
      { id: 'OF-007 language-resource download', reason: 'Brightdesk Pages offers no online language-resource download; its language packs, grammar rules and thesaurus are bundled.' },
      { id: 'OF-011 dictation with a microphone', reason: 'The test computers have no microphone; only generated sound was given to the bundled speech model, so speech recognition itself was not verified.' },
      { id: 'OF-012 interrupted migration', reason: 'The earlier storage format is read in memory and written by the next save; there is no separate migration write to interrupt.' }
    ];
  } catch (error) {
    const view = page ? await page.describe().catch(() => 'window gone') : 'no window';
    cases.record('run', 'Fail', `${error.message}\nWindow: ${view}\nProgram said: ${child?.said.slice(-1500)}`);
  } finally {
    page?.close();
    if (child) await cutPower(child);
    internet.close();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }

  report.finishedAt = new Date().toISOString();
  report.cases = cases.results;
  report.addresses = [...new Set(internet.asked)];
  if (reportFile) {
    fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  }
  const failed = cases.failed();
  if (failed.length) throw new Error(`${failed.length} offline acceptance case(s) failed on ${label}: ${failed.map(item => item.id).join(', ')}`);
  const open = cases.results.filter(item => item.result !== 'Pass').map(item => `${item.id} (${item.result})`);
  console.log(`No offline acceptance case failed on ${label} (${report.platform}).${open.length ? ` Not passed and recorded as such: ${open.join(', ')}.` : ''}`);
}

module.exports = { findWords, documentFacts, openProduct, answerSaveWindows, restoreSaveWindows, answerSystemWindows, restoreSystemWindows };

if (require.main === module)
  main().then(
    () => process.exit(0),
    error => {
      console.error(error.message);
      process.exit(1);
    }
  );
