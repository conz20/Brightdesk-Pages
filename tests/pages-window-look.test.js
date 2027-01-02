'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const theme = require('../src/pages-theme');
const icons = require('../src/pages-ribbon-icons');

test('Use system setting follows the system setting; an explicit choice does not', () => {
  assert.equal(theme.normalizeTheme('system'), 'system');
  assert.equal(theme.resolveTheme('system', true), 'dark');
  assert.equal(theme.resolveTheme('system', false), 'light');
  assert.equal(theme.resolveTheme('dark', false), 'dark');
  assert.equal(theme.resolveTheme('light', true), 'light');
  assert.equal(theme.resolveTheme('unexpected', true), 'light');
});

test('every ribbon icon entry points at a drawing or a text glyph', () => {
  for (const [name, entry] of Object.entries(icons.TOOL_ICONS)) {
    assert.ok(['large', 'compact'].includes(entry.layout), `${name} has an unknown layout`);
    assert.ok(entry.glyph || icons.ICON_PATHS[entry.icon], `${name} has no drawing`);
  }
});

test('ribbon lookup works in the display language and leaves unknown commands as text', () => {
  const translate = key => ({ bold: 'Fett', table: 'Tabelle' })[key] || key;
  const find = icons.createLookup(translate);
  assert.equal(find('Fett').glyph, 'B');
  assert.equal(find('Tabelle').icon, 'table');
  assert.equal(find('Page break').icon, 'pageBreak');
  assert.equal(find('Something new'), null);
});

test('group names without a translation never show their internal key', () => {
  const translate = key => (key === 'paragraph' ? 'Absatz' : `common.${key}`);
  assert.equal(icons.captionFor('paragraph', translate), 'Absatz');
  assert.equal(icons.captionFor('Page setup', translate), 'Page setup');
});

test('zoom enlarges the page and never changes the size of the text in it', () => {
  const zoom = read('app.js').match(/function applyEditorZoom\(\) \{.*\}/)[0];
  assert.match(zoom, /editor\.style\.zoom/);
  assert.doesNotMatch(zoom, /fontSize|Pagination/);
  assert.match(read('styles.css'), /@media print\{[^@]*#editor\{zoom:1!important\}/);
});

test('word counting ignores extra spaces and empty documents', () => {
  assert.equal(icons.countWords('  Two   words \n'), 2);
  assert.equal(icons.countWords(''), 0);
  assert.equal(icons.countWords(null), 0);
});

test('the new look is screen only, loads last and is limited to the Pages window', () => {
  const html = read('index.html');
  const css = read('pages-look.css');
  const app = read('app.js');
  assert.ok(html.includes('<link rel="stylesheet" href="pages-look.css" media="screen" />'));
  assert.ok(html.indexOf('pages-look.css') > html.indexOf('product-window.css'));
  assert.ok(app.includes('arrangePagesWindow();'));
  assert.ok(read('pages-window.js').includes("if (launchAppId !== 'pages') return;"));
  const selectors = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .match(/[^{}]+(?=\{)/g)
    .flatMap(group => group.split(/,(?![^(]*\))/))
    .map(value => value.trim())
    .filter(value => value && !value.startsWith('@'));
  for (const selector of selectors) assert.match(selector, /^html\.pages-window/, selector);
});

test('the status bar is labelled and offers real zoom controls', () => {
  const html = read('index.html');
  const app = read('app.js') + read('pages-window.js');
  assert.match(html, /id="pages-status-bar"[^>]*aria-label="Document status"/);
  for (const id of [
    'pages-status-page',
    'pages-status-words',
    'pages-status-language',
    'pages-zoom-out',
    'pages-zoom-reset',
    'pages-zoom-in'
  ]) {
    assert.ok(html.includes(`id="${id}"`), id);
    assert.ok(app.includes(`$('${id}')`), id);
  }
});

function loadPagesHelpers() {
  const app = read('app.js');
  const pick = (from, to) => app.slice(app.indexOf(from), app.indexOf(to, app.indexOf(from)));
  const palette = read('pages-window.js').split('/* ---------- title bar ---------- */')[0];
  const source = `${palette}
    ${pick('const SAFE_PAGES_FONT_FAMILIES', 'function safeHtml')}
    return { isSafePagesBlockStyle, isSafePagesInlineStyle, PAGES_TEXT_COLOURS, PAGES_HIGHLIGHTS };`;
  return new Function(source)();
}

test('alignment, spacing, indent and colours survive reopening a document', () => {
  const safe = loadPagesHelpers();
  for (const style of ['text-align: center;', 'text-align: justify; line-height: 1.5; margin-left: 36px;', 'margin-left: 360px;', 'line-height: 2;']) {
    assert.equal(safe.isSafePagesBlockStyle(style), true, style);
  }
  for (const [, colour] of safe.PAGES_TEXT_COLOURS) assert.equal(safe.isSafePagesInlineStyle(`color: ${colour};`), true, colour);
  for (const [, colour] of safe.PAGES_HIGHLIGHTS) assert.equal(safe.isSafePagesInlineStyle(`background-color: ${colour};`), true, colour);
});

test('one piece of text keeps its font, size, colour, highlight and letter spacing together', () => {
  const safe = loadPagesHelpers();
  const [, colour] = safe.PAGES_TEXT_COLOURS[1];
  const [, highlight] = safe.PAGES_HIGHLIGHTS[1];
  const all = `font-family: "Roboto"; font-size: 24pt; color: ${colour}; background-color: ${highlight}; letter-spacing: 1pt;`;
  assert.equal(safe.isSafePagesInlineStyle(all), true, all);
  assert.equal(safe.isSafePagesInlineStyle('font-size: 24pt; font-size: 12pt;'), false, 'the same style twice');
  assert.equal(safe.isSafePagesInlineStyle(`${all} position: fixed;`), false, 'a sixth, unapproved style');
});

test('styles that could hide, move or load something are still removed', () => {
  const safe = loadPagesHelpers();
  for (const style of [
    '',
    'position: fixed;',
    'text-align: center; position: fixed;',
    'margin-left: 35px;',
    'margin-left: 396px;',
    'margin-left: -36px;',
    'line-height: 0;',
    'text-align: center; text-align: left;',
    'text-align: url(x);'
  ]) {
    assert.equal(safe.isSafePagesBlockStyle(style), false, style);
  }
  for (const style of ['color: red;', 'color: rgb(1, 2, 3);', 'background-color: url(x);', 'background: rgb(198, 40, 40);']) {
    assert.equal(safe.isSafePagesInlineStyle(style), false, style);
  }
});
