'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { BUILTIN_LANGUAGES, PAGES_TRANSLATION_KEYS, validateWindowWords } = require('../src/language-service');

const src = path.join(__dirname, '..', 'src');
const read = (...parts) => fs.readFileSync(path.join(src, ...parts), 'utf8');
const wordsOf = code => validateWindowWords(JSON.parse(read('window-words', `${code}.json`)));
const translated = BUILTIN_LANGUAGES.filter(language => !language.code.startsWith('en-'));
const blanks = text => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();

function loadWindowWords() {
  const window = {};
  vm.runInNewContext(read('window-words.js'), { window, document: {}, WeakMap });
  return window.BrightdeskWindowWords;
}

test('every language has every word of the window, with the same blanks', () => {
  const expected = Object.keys(wordsOf('fr-FR')).sort();
  assert.ok(expected.length > 200);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(Object.keys(words).sort(), expected, code);
    for (const [english, shown] of Object.entries(words)) assert.deepEqual(blanks(shown), blanks(english), `${code}: ${english}`);
  }
  assert.deepEqual(fs.readdirSync(path.join(src, 'window-words')).filter(file => !file.startsWith('en-')).sort(), translated.map(language => language.file).sort());
});

test('the newer languages have every word of the language page', () => {
  for (const { code, file } of translated) {
    const { translations, direction } = JSON.parse(read('languages', file));
    assert.deepEqual(PAGES_TRANSLATION_KEYS.filter(key => !translations[key]?.trim()), [], code);
    assert.equal(direction, ['ar-SA', 'ur-PK', 'fa-IR', 'he-IL'].includes(code) ? 'rtl' : 'ltr');
  }
});

test('shortcuts, pairs and numbers are kept when a word is translated', () => {
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  assert.equal(say('Bold'), 'Fett');
  assert.equal(say('Bold (Ctrl+B)'), 'Fett (Ctrl+B)');
  assert.equal(say('Keyboard shortcuts (F1)'), 'Tastenkürzel (F1)');
  assert.equal(say('Margins: Normal'), 'Seitenränder: Standard');
  assert.equal(say('Page 2 of 14'), 'Seite 2 von 14');
  assert.equal(say('1,204 words'), '1,204 Wörter');
  assert.equal(say('Apply Heading 1 paragraph style'), 'Absatzformat Überschrift 1 anwenden');
});

test('messages are translated, and names in them stay as they were written', () => {
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  assert.equal(say('Footnote added'), 'Fußnote hinzugefügt');
  assert.equal(say('Table of contents updated with 3 heading(s).'), 'Inhaltsverzeichnis aktualisiert: 3 Überschrift(en).');
  assert.equal(say('Downloading update: 42%'), 'Update wird heruntergeladen: 42 %');
  assert.equal(say('Protected: only comments'), 'Geschützt: nur Kommentare');
  assert.equal(say('Reading aloud with Karen (local voice).'), 'Vorlesen mit Karen (lokale Stimme).');
  // A name that is also a word of the window is still the name somebody chose.
  assert.equal(say('“Bold” is now “Normal”'), '„Bold“ ist jetzt „Normal“');
  assert.equal(say('The file could not be saved: EACCES: permission denied'), 'Die Datei konnte nicht gespeichert werden: EACCES: permission denied');
});

test('the computer’s own small windows ask in the chosen language', () => {
  const asked = [];
  const window = { confirm: message => { asked.push(message); return true; }, alert: message => asked.push(message) };
  const document = { querySelectorAll: () => [], body: {} };
  class MutationObserver { observe() {} disconnect() {} }
  vm.runInNewContext(read('window-words.js'), { window, document, WeakMap, MutationObserver });
  const question = 'Discard this recovery copy? This does not delete any original document file.';
  assert.equal(window.confirm(question), true);
  window.BrightdeskWindowWords.setWords(wordsOf('ja-JP'));
  window.confirm(question);
  window.alert('Could not open file: broken.docx');
  window.BrightdeskWindowWords.setWords({});
  window.confirm(question);
  assert.deepEqual(asked, [question, 'この回復用コピーを破棄しますか? 元の文書ファイルは削除されません。', 'ファイルを開けませんでした: broken.docx', question]);
});

test('words that are not from the window stay as they are', () => {
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  for (const own of ['My holiday', 'Apply Grandma paragraph style', 'Page one of two', 'Bold (my note)', 'constructor', 'toString']) assert.equal(say(own), own);
});

test('menus mark the words that somebody typed, so they are never translated', () => {
  assert.match(read('window-words.js'), /\[data-own-words\]/);
  assert.match(read('pages-window.js'), /if \(own\) choice\.dataset\.ownWords = '';/);
  for (const [file, caption] of [['pages-parts-window.js', 'caption: part\\.name,'], ['pages-ribbon-tabs.js', 'caption: name,'], ['pages-extras-window.js', 'source\\.title\\.slice\\(0, 50\\)\\}`,']])
    assert.match(read(file), new RegExp(`${caption}\\s+own: true,`), file);
});

test('broken window words are refused', () => {
  assert.throws(() => validateWindowWords([]), /JSON object/);
  assert.throws(() => validateWindowWords({}), /missing/);
  assert.throws(() => validateWindowWords({ Bold: ' ' }), /invalid entry/);
});

test('protection and command search use the English name in every language', () => {
  assert.match(read('pages-safety-window.js'), /const captionOf = tool => window\.BrightdeskWindowWords\.nameOf\(tool\);/);
  assert.match(read('pages-window.js'), /const nameOf = window\.BrightdeskWindowWords\.nameOf;/);
});

test('the language files people already have are not changed by an update', () => {
  // Pages refuses an installed language file that differs from its own, so new words go in src/window-words.
  assert.match(read('main.js'), /path\.join\(__dirname, 'window-words'/);
  for (const code of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) assert.equal('windowWords' in JSON.parse(read('languages', `${code}.json`)), false);
});

test('left and right stay the real sides of the page in Arabic', () => {
  assert.match(read('pages-look.css'), /\[dir="rtl"\] \.pages-dialog \.pages-running-row \{ direction: ltr; \}/);
});

test('shortcuts find their buttons and tabs by the English name', () => {
  const shortcuts = read('frame/shortcuts.js');
  assert.match(shortcuts, /const englishOf = part => \(window\.BrightdeskWindowWords \? window\.BrightdeskWindowWords\.nameOf\(part\)/);
  assert.match(shortcuts, /const captionOf = button => englishOf\(/);
  assert.match(read('app.js'), /\^\(\?:common\|ribbon\)/);
});

test('a shortcut works on the words that are selected now', () => {
  const shortcuts = read('frame/shortcuts.js');
  assert.ok(shortcuts.indexOf('own.beforeShortcut?.();') < shortcuts.indexOf('press(entry.press)'));
  assert.match(read('pages-shortcuts.js'), /beforeShortcut: \(\) => rememberPagesEditorSelection\(\)/);
});

test('hover tips are translated, and their keys and version stay the same', () => {
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  assert.equal(say('Comment on the chosen words (Ctrl+Alt+M)'), 'Die ausgewählten Wörter kommentieren (Ctrl+Alt+M)');
  assert.equal(say('Stop reading the document'), 'Das Vorlesen des Dokuments beenden');
  assert.equal(say('Sort the table'), 'Tabelle sortieren');
  assert.equal(say('Version 0.1.0. Free and independent. Your documents stay on this device.'), 'Version 0.1.0. Kostenlos und unabhängig. Ihre Dokumente bleiben auf diesem Gerät.');
});

test('every tip written in the Pages window has a word in every language', () => {
  const tips = new Set();
  for (const file of fs.readdirSync(src).filter(name => name.startsWith('pages-') && name.endsWith('.js'))) {
    for (const match of read(file).matchAll(/\b(?:hint|title|tip):\s*'((?:[^'\\]|\\.)+)'/g)) {
      const text = match[1].replace(/\\'/g, "'").replace(/ \((?:Ctrl|Alt|Shift|F\d)[^)]*\)$/, '');
      if (/[a-z]/.test(text)) tips.add(text);
    }
  }
  assert.ok(tips.size > 60, `only ${tips.size} tips found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual([...tips].filter(tip => !Object.hasOwn(words, tip)), [], code);
  }
});

test('the start page, every template and the status bar are shown in every language', () => {
  const { items } = require('../src/pages-templates');
  const shown = ['Start new', 'Start from nothing', 'Templates', 'More templates', 'Search for templates', 'What is inside'];
  for (const item of items) shown.push(item.name, item.group, item.about, ...(item.inside || []));
  assert.ok(items.length > 5, `only ${items.length} templates`);
  for (const language of translated) {
    const words = wordsOf(language.code);
    for (const english of shown) if (english) assert.ok(words[english], `${language.code}: no word for ${english}`);
  }
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  assert.equal(say('Modern resume'), 'Moderner Lebenslauf');
  assert.equal(say('3 things to fix'), '3 Punkte zu beheben');
  assert.equal(say('Spelling check is off'), 'Rechtschreibprüfung ist aus');
  // The paper size is a name; the orientation is a word of the window.
  assert.equal(say('Horizontal ruler in centimetres for A4 Landscape'), 'Horizontales Lineal in Zentimetern für A4 Querformat');
});

test('the Print page and the File pages are shown in every language', () => {
  const shown = new Set([
    // Wording that is put together while the program runs.
    'Print all pages', 'Print the page in the preview', 'Type the page numbers', 'Only print odd pages', 'Only print even pages',
    '{count} page per sheet', '{count} pages per sheet', 'of {count}', 'Top and bottom {number} cm, sides {number2} cm', 'Show the Home page when {name} starts'
  ]);
  for (const file of [['vendor', 'brightdesk-printing', 'desktop', 'print-page.js'], ['vendor', 'brightdesk-printing', 'desktop', 'print-settings.js'], ['frame', 'file-area.js']]) {
    for (const [, literal] of read(...file).matchAll(/(?:\b(?:caption|note|title|placeholder|label):|\w+: \[|\b(?:say|box|setAttribute\('aria-label',|setAttribute\('title',)\(?)\s*'((?:[^'\\]|\\.)+)'/g)) {
      const words = literal.replace(/\\'/g, "'");
      if (/^[A-Z].*[a-z]{2}/.test(words)) shown.add(words);
    }
  }
  // These papers have the same name everywhere.
  for (const paper of ['Letter', 'Legal', 'Tabloid']) shown.delete(paper);
  assert.ok(shown.size > 60, `only ${shown.size} phrases found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual([...shown].filter(english => !Object.hasOwn(words, english)), [], code);
  }
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  assert.equal(say('1 page per sheet'), '1 Seite pro Blatt');
  assert.equal(say('21 cm x 29.7 cm'), '21 × 29.7 cm');
  assert.equal(say('Pages per sheet: 4 pages per sheet'), 'Seiten pro Blatt: 4 Seiten pro Blatt');
  assert.equal(say('Top and bottom 2.54 cm, sides 1.27 cm'), 'Oben/unten 2.54, Seite 1.27 cm');
  assert.equal(say('Show the Home page when Brightdesk Pages starts'), 'Startseite anzeigen, wenn Brightdesk Pages gestartet wird');
});

test('the recovery message and the windows of the Insert and Review tabs are shown in every language', () => {
  assert.match(read('window-words.js'), /'#recovery-banner'/);
  const banner = /<section id="recovery-banner"[\s\S]*?<\/section>/.exec(read('index.html'))[0];
  const shown = [...banner.matchAll(/>([^<>]*[a-z][^<>]*)</g), ...banner.matchAll(/aria-label="([^"]+)"/g)].map(match => match[1].trim());
  assert.ok(shown.length >= 5, shown.join(' | '));
  for (const [, caption] of read('pages-safety-window.js').matchAll(/caption: '([^']+)'/g)) shown.push(caption);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(shown.filter(english => !Object.hasOwn(words, english)), [], code);
  }
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  // The title is the person's own, so it stays as it was written, even when it is a known word.
  assert.equal(say('Table size · Saved 1/2/2027, 9:00:00 AM. This copy is stored only on this device.'), 'Table size · Gespeichert: 1/2/2027, 9:00:00 AM. Diese Kopie liegt nur auf diesem Gerät.');
  assert.equal(say('Plan · Saved previously. This copy is stored only on this device.'), 'Plan · Früher gespeichert. Diese Kopie liegt nur auf diesem Gerät.');
  assert.equal(say('Tracked changes (they are accepted): 3 found'), 'Nachverfolgte Änderungen (werden angenommen): 3 gefunden');
  assert.equal(say('21 on a page (A4, 63.5 × 38.1 mm)'), '21 pro Seite (A4, 63.5 × 38.1 mm)');
  assert.equal(say('Mark “Dots” everywhere in the document'), '„Dots“ im ganzen Dokument markieren');
});

test('every shape and every kind of icon has a name in every language', () => {
  const library = require('../src/shape-library');
  const shapes = library.GROUPS.flatMap(group => [group, ...library.names(group)]);
  assert.ok(shapes.length > 150);
  for (const { code } of translated) {
    const words = wordsOf(code);
    const say = loadWindowWords().makeTranslator(words);
    assert.deepEqual(shapes.filter(name => !Object.hasOwn(words, name) && !/^Star with \d+ points$/.test(name)), [], code);
    assert.notEqual(say('Star with 12 points'), 'Star with 12 points', code);
    // The search words of the icons are English, so the box says which words to type.
    assert.match(words['Search, such as house, heart or car'], /house.*heart.*car/, code);
  }
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  assert.equal(say('5241 icons. The first 240 are shown, so search for more.'), '5241 Symbole. Die ersten 240 werden angezeigt; suchen Sie nach weiteren.');
  assert.match(read('pages-objects-window.js'), /\[button\.title, button\.dataset\.shape\]/);
});

test('the Fonts window is shown in every language, and names of fonts stay as they are', () => {
  const ui = ['font-menu.mjs', 'font-preview.mjs', 'font-picker.mjs', 'shared.mjs'].map(file => read('vendor', 'brightdesk-type-preview', 'ui', file)).join('\n');
  const shown = new Set(['All fonts', 'Online fonts', 'Installed', 'In all programs on this computer', 'All categories', 'Any language', 'Sans Serif', 'Serif', 'Display', 'Handwriting', 'Monospace', 'Other', 'System Fonts']);
  for (const [, words] of ui.matchAll(/(?:\btext:|placeholder:|'aria-label':|\bbutton\(|\brow\(|title: onDownload \?|label:) '([A-Z][^']+)'/g)) shown.add(words);
  for (const [, words] of ui.matchAll(/(?:\w{4}|MONO|SOFT|WONK): '([A-Z][a-z]+(?: size)?)'/g)) shown.add(words);
  assert.ok(shown.size > 40, `only ${shown.size} phrases found`);
  // The page that shows a font in a document is a sample, so its words are not translated.
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual([...shown].filter(english => !Object.hasOwn(words, english)), [], code);
  }
  const source = read('window-words.js');
  assert.match(source, /OPENED = '[^']*dialog\.bd-type/);
  for (const own of ['.bd-list-name', '.bd-title', '.bd-specimen', '.bd-controls option', '.bd-style-row h3', '.bd-compare-row h3']) assert.ok(source.includes(own), own);
  const say = loadWindowWords().makeTranslator(wordsOf('de-DE'));
  assert.equal(say('Sans Serif · 18 styles'), 'Serifenlos · 18 Schnitte');
  assert.equal(say('Online · Handwriting'), 'Online · Handschrift');
  assert.equal(say('2,153 fonts'), '2,153 Schriftarten');
  assert.equal(say('Sunrise, Online'), 'Sunrise, online');
  assert.equal(say('Downloading Inter Tight… 40%'), 'Inter Tight wird heruntergeladen … 40 %');
  assert.equal(say('Aptos is not on this computer. Carlito is a free font with matching widths.'), 'Aptos ist nicht auf diesem Computer. Carlito ist eine kostenlose Schriftart mit gleichen Breiten.');
});

test('a document without a name is called so in every language, but keeps its English name inside', () => {
  const app = read('app.js');
  const code = /function shownPagesTitle[\s\S]*?\n}\r?\nfunction storedPagesTitle[\s\S]*?\n}/.exec(app)[0];
  for (const { code: locale } of translated) {
    const say = loadWindowWords().makeTranslator(wordsOf(locale));
    const { shown, stored } = new Function('defaults', 'window', `${code}; return { shown: shownPagesTitle, stored: storedPagesTitle };`)(
      { pages: { title: 'Untitled document' } }, { BrightdeskWindowWords: { say } });
    assert.notEqual(shown('Untitled document'), 'Untitled document', locale);
    // An empty document must not look as if somebody had named it, or it would be offered for recovery.
    assert.equal(stored(shown('Untitled document')), 'Untitled document', locale);
    // A name somebody typed is never translated, even when it is a word of the window.
    assert.equal(shown('Print'), 'Print', locale);
    assert.equal(stored('Print'), 'Print', locale);
  }
  for (const file of ['app.js', 'pages-file.js']) assert.doesNotMatch(read(file), /\(\)\.title\s*=\s*\$\('doc-title'\)\.value/, file);
  // In Arabic, words start next to their icon.
  assert.match(read('pages-look.css'), /\[dir="rtl"\] :is\(\.bd-file-row, \.bd-print-box[^}]*text-align: right/);
});

test('menus, panels and short template lines found by the deeper German check are shown in every language', () => {
  const shown = ["Save as Word file", "Find and replace in document", "Show {name} list"];
  for (const language of translated) {
    const words = wordsOf(language.code);
    for (const english of shown) assert.ok(words[english], `${language.code}: no word for ${english}`);
  }
});
