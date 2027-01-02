// Runs Brightdesk Pages, types a wrong word and right-clicks it, as a person would.
// Started by tests/pages-spelling.e2e.test.js; it writes what it saw to BRIGHTDESK_SPELLING_RESULT.
'use strict';

const { app, dialog, session } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const profile = process.env.BRIGHTDESK_SPELLING_PROFILE;
app.setPath('userData', profile);
app.setAppPath(root);
const terms = fs.readFileSync(path.join(root, 'TERMS_AND_CONDITIONS.txt'), 'utf8');
fs.writeFileSync(
  path.join(profile, 'terms-acceptance.json'),
  JSON.stringify({ accepted: true, termsSha256: crypto.createHash('sha256').update(terms).digest('hex') })
);
dialog.showMessageBox = async () => ({ response: 1 });
const wait = time => new Promise(resolve => setTimeout(resolve, time));

async function work(window) {
  const contents = window.webContents;
  const said = [];
  contents.on('console-message', event => said.push(event.message));
  const run = code =>
    contents.executeJavaScript(code, true).catch(error => {
      throw new Error(`${error.message} Script: ${code.slice(0, 160)} Console: ${said.slice(-2).join(' | ')}`);
    });
  const asked = [];
  session.defaultSession.webRequest.onBeforeRequest((details, answer) => {
    if (/^(https?|wss?):/.test(details.url)) asked.push(new URL(details.url).host);
    answer({});
  });
  contents.debugger.attach('1.3');
  const send = (method, params) => contents.debugger.sendCommand(method, params);
  // A test machine with no screen gives no window the focus, so keys would not reach the page.
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const typeKeys = async text => {
    for (const ch of text) {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: ch, ...(type === 'keyDown' ? { text: ch } : {}) });
      await wait(30);
    }
  };
  const until = async (code, what) => {
    for (let i = 0; i < 100; i += 1) {
      const value = await run(code);
      if (value) return value;
      await wait(100);
    }
    throw new Error(`${what} did not appear`);
  };
  const menu = `document.querySelector('.pages-menu.pages-spelling-menu')`;
  // Right-click the middle of a word and give the choices of the menu.
  const rightClick = async word => {
    const at = await run(`(() => {
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const i = walker.currentNode.data.indexOf(${JSON.stringify(word)});
        if (i < 0) continue;
        const range = document.createRange();
        range.setStart(walker.currentNode, i); range.setEnd(walker.currentNode, i + ${word.length});
        const box = range.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }
      return null;
    })()`);
    if (!at) throw new Error(`"${word}" is not in the page, which has: ${JSON.stringify(await run('editor.innerText'))}`);
    // A person lets go a moment after pressing. The menu must stay open then.
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'right', clickCount: 1 });
    await wait(200);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button: 'right', clickCount: 1 });
    await wait(200);
    await until(`Boolean(${menu})`, `The menu for "${word}"`);
    return run(`[...${menu}.querySelectorAll('button')].map(button => button.textContent)`);
  };

  // The checker marks a word a little after typing stops, so look again until it has, for up to 20 seconds.
  // The menu always has these; a spelling suggestion is any other choice.
  const always = new Set(['Cut', 'Copy', 'Paste', 'Link', 'New comment']);
  const rightClickWrong = async (word, times = 40) => {
    let choices;
    for (let i = 0; i < times; i += 1) {
      choices = await rightClick(word);
      if (choices.some(choice => !always.has(choice))) return choices;
      await run(`${menu}.hidePopover(); 1`);
      await wait(500);
    }
    return choices;
  };

  window.setContentSize(1400, 1000);
  await until(`document.querySelector('.bd-font-menu') ? 1 : 0`, 'The window');
  await run(`window.confirm = () => true;
    ([...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.includes('Blank document')) || { click: () => showPagesDocument(clone(defaults.pages)) }).click(); 1`);
  await wait(1500);
  await run('editor.focus(); 1');
  const result = {};
  await typeKeys('My sentense is here ');
  result.wrong = await rightClickWrong('sentense');
  await run(`[...${menu}.querySelectorAll('button')].find(button => button.textContent === 'sentence')?.click(); 1`);
  await wait(400);
  result.fixed = await run('editor.innerText');
  result.right = await rightClick('here');
  await run(`${menu}.hidePopover(); 1`);
  // Every wrong word of an opened document is marked, and right words, addresses and capitals are not.
  const marked = `[...(CSS.highlights.get('pages-spelling') || [])].map(range => range.toString())`;
  await run(`showPagesDocument({ ...clone(defaults.pages), html: '<p>An opened sentense, from me@exampel.com, NASSA and the A4x page.</p><p>And anuther one far away, isn’t it?</p>' }); 1`);
  await until(`${marked}.length > 1`, 'The marks of an opened document');
  result.opened = await run(marked);
  result.far = await rightClickWrong('anuther');
  await run(`${menu}.hidePopover(); 1`);
  await run('editor.spellcheck = false; 1');
  await wait(800);
  result.off = await run(marked);
  await run('editor.spellcheck = true; 1');
  // After another language was chosen and English again, an open document is marked again.
  await run(`(async () => {
    await window.brightdesk.installLanguagePack('fr-FR');
    const other = await window.brightdesk.setProofingLanguage('fr-FR'); setPagesSpellingLanguage(other.spelling);
    const own = await window.brightdesk.setProofingLanguage('en-AU'); setPagesSpellingLanguage(own.spelling);
  })()`);
  await wait(6000);
  result.reloaded = await run(marked);
  // With Track Changes on, a correction is a tracked change like any other.
  await run(`setPagesTracking(true); editor.focus(); (() => { const p = editor.querySelector('.pages-document-page p'); getSelection().selectAllChildren(p); getSelection().collapseToEnd(); })(); 1`);
  await typeKeys(' recieve it ');
  result.tracked = await rightClickWrong('recieve');
  await run(`[...${menu}.querySelectorAll('button')].find(button => button.textContent === 'receive')?.click(); 1`);
  await wait(400);
  result.trackedHtml = await run('serializePagesDocument()');
  const choose = code => run(`window.brightdesk.installLanguagePack('${code}').then(() => window.brightdesk.setProofingLanguage('${code}')).then(chosen => { setPagesSpellingLanguage(chosen.spelling); return chosen; })`);
  // A wrong word in every other language that has a list. A Mac uses its own lists, which may not be there.
  result.more = [];
  const cases = [
    ['fr-FR', 'bonjuor', 'bonjour'],
    ['it-IT', 'scuolla', 'scuola'],
    ['ru-RU', 'превет', 'привет'],
    ['nl-NL', 'boeck', 'boek'],
    ['sv-SE', 'dokumment', 'dokument'],
    ['fa-IR', 'کتابب', 'کتاب'],
    ['ro-RO', 'documment', 'document'],
    ['de-DE', 'schreibben', 'schreiben'],
    ['es-ES', 'escrivir', 'escribir'],
    ['tr-TR', 'kitapp', 'kitap'],
    ['el-GR', 'βιβλλίο', 'βιβλίο'],
    ['he-IL', 'מחשבבב', 'מחשב'],
    ['da-DK', 'dokumment', 'dokument'],
    ['cs-CZ', 'dokumment', 'dokument'],
    ['id-ID', 'sekolahh', 'sekolah'],
    ['ko-KR', '학꾜', '학교'],
    ['nb-NO', 'dokumment', 'dokument'],
    ['pl-PL', 'dokumment', 'dokument'],
    ['pt-BR', 'escolla', 'escola'],
    ['sk-SK', 'dokumment', 'dokument'],
    ['uk-UA', 'школла', 'школа'],
    ['vi-VN', 'trườngg', 'trường'],
    // Checked by src/own-spelling.js, and then the built-in checker again in the same window.
    ['ar-SA', 'مدرسسة', 'مدرسة'],
    ['hu-HU', 'dokummentum', 'dokumentum'],
    ['fil-PH', 'paaralann', 'paaralan'],
    ['fi-FI', 'asiakirrja', 'asiakirja'],
    ['ms-MY', 'sekolahh', 'sekolah'],
    ['ur-PK', 'کتابب', 'کتاب'],
    ['am-ET', 'መተግበሪያያ', 'መተግበሪያ'],
    ['bn-BD', 'ভাষাা', 'ভাষা'],
    ['gu-IN', 'ભાષાા', 'ભાષા'],
    ['ha-NG', 'takardaa', 'takarda'],
    ['hi-IN', 'भाषाा', 'भाषा'],
    ['ig-NG', 'akwụkwọọ', 'akwụkwọ'],
    ['km-KH', 'ឯកសាារ', 'ឯកសារ'],
    ['kn-IN', 'ಭಾಷಷೆ', 'ಭಾಷೆ'],
    ['ml-IN', 'ഭാഷഷ', 'ഭാഷ'],
    ['mr-IN', 'पुस्तकक', 'पुस्तक'],
    ['my-MM', 'စာရွက််', 'စာရွက်'],
    ['ne-NP', 'भाषाा', 'भाषा'],
    ['pa-IN', 'ਭਾਸ਼ਾਾ', 'ਭਾਸ਼ਾ'],
    ['si-LK', 'භාෂාවව', 'භාෂාව'],
    ['sw-KE', 'kitabuu', 'kitabu'],
    ['ta-IN', 'மொழழி', 'மொழி'],
    ['te-IN', 'భాషష', 'భాష'],
    ['th-TH', 'สาาร', 'สาร'],
    ['yo-NG', 'ìwéé', 'ìwé'],
    ['zu-ZA', 'incwadii', 'incwadi'],
    // No list can check these three, so their English words are checked.
    ['zh-CN', 'sentense', 'sentence'],
    ['zh-TW', 'sentense', 'sentence'],
    ['ja-JP', 'sentense', 'sentence'],
    ['fr-FR', 'documment', 'document']
  ];
  for (const [code, wrong, want] of process.platform === 'darwin' ? [] : cases) {
    const chosen = await choose(code);
    // The built-in checker never looks again at a word typed while its list was still loading, so type it afresh then.
    let choices = [];
    for (let attempt = 0; attempt < 3 && !choices.includes(want); attempt += 1) {
      await run(`${menu}?.hidePopover(); setPagesTracking(false); showPagesDocument(clone(defaults.pages)); editor.focus(); 1`);
      await wait(500);
      await typeKeys(`OK ${wrong} `); // Not first: Pages gives a first word a capital.
      choices = await rightClickWrong(wrong, 8);
    }
    result.more.push({ code, want, supported: chosen.supported, choices });
    await run(`${menu}?.hidePopover(); 1`);
  }
  // Chinese characters themselves are left alone.
  if (process.platform !== 'darwin') {
    await choose('zh-CN');
    await run(`${menu}?.hidePopover(); showPagesDocument(clone(defaults.pages)); editor.focus(); 1`);
    await wait(500);
    await typeKeys('中文文字 sentense 東京 ');
    await rightClickWrong('sentense', 8);
    result.chinese = await run(marked);
  }
  result.asked = asked;
  contents.debugger.detach();
  return result;
}

let started = false;
app.on('browser-window-created', (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once('did-finish-load', () =>
    work(window)
      .catch(error => ({ error: String(error?.stack || error) }))
      .then(result => fs.writeFileSync(process.env.BRIGHTDESK_SPELLING_RESULT, JSON.stringify(result)))
      .finally(() => app.exit(0))
  );
});
require(path.join(root, 'src', 'main.js'));
