'use strict';

const test = require('node:test');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rules = require('../src/pages-document-rules');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('links accept web and email addresses and nothing that could run', () => {
  assert.equal(rules.normalizeLinkAddress('example.com/a'), 'https://example.com/a');
  assert.equal(rules.normalizeLinkAddress('http://example.com'), 'http://example.com/');
  assert.equal(rules.normalizeLinkAddress('sam@example.com'), 'mailto:sam@example.com');
  for (const bad of ['', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'https://me:secret@example.com', 'two words']) {
    assert.equal(rules.normalizeLinkAddress(bad), null, bad);
  }
});

test('pictures must be stored inside the document and stay small', () => {
  assert.equal(rules.isSafePictureSource('data:image/png;base64,AAAA'), true);
  assert.equal(rules.isSafePictureSource('data:image/svg+xml;base64,AAAA'), false);
  assert.equal(rules.isSafePictureSource('https://example.com/a.png'), false);
  assert.equal(rules.isSafePictureSource(`data:image/png;base64,${'A'.repeat(rules.MAX_PICTURE_LENGTH)}`), false);
});

test('an email link only fills in the subject and message', () => {
  const { link, shortened } = rules.buildEmailLink({
    subject: 'Hi & bye?cc=x@y.z\nBcc: a',
    body: 'One\nTwo'
  });
  const url = new URL(link);
  assert.equal(shortened, false);
  assert.equal(url.pathname, '');
  assert.deepEqual([...url.searchParams.keys()], ['subject', 'body']);
  assert.equal(url.searchParams.get('subject'), 'Hi & bye?cc=x@y.z Bcc: a');
  assert.equal(url.searchParams.get('body'), 'One\r\nTwo');
});

test('a long message is shortened and says so, without breaking letters', () => {
  const { link, shortened } = rules.buildEmailLink({
    subject: 'Long',
    body: '😀'.repeat(3000)
  });
  assert.equal(shortened, true);
  assert.ok(link.length <= rules.MAX_EMAIL_LINK_LENGTH);
  assert.ok(decodeURIComponent(link).endsWith('…'));
});

test('a recipient list reads quotes, commas and line breaks inside a cell', () => {
  const list = rules.readRecipients('\uFEFFName,Address\r\n"Lee, Sam","1 Mill Lane\nOld Town"\r\n"The ""Bee""",\r\n\r\n');
  assert.deepEqual(list.fields, ['Name', 'Address']);
  assert.deepEqual(list.people, [
    { Name: 'Lee, Sam', Address: '1 Mill Lane\nOld Town' },
    { Name: 'The "Bee"', Address: '' }
  ]);
});

test('a recipient list that cannot be used explains why', () => {
  assert.throws(() => rules.readRecipients('Name,Name\na,b'), /same name/);
  assert.throws(() => rules.readRecipients('Name,\na,b'), /name for every column/);
  assert.throws(() => rules.readRecipients('Name\n'), /no people/);
  assert.throws(() => rules.readRecipients('Name\n"a'), /quote mark/);
});

test('merge fields fill in once and unknown names stay visible', () => {
  assert.equal(rules.fillMergeFields('Dear «Name», «Other»', { Name: '«Other»' }), 'Dear «Other», «Other»');
  assert.equal(rules.fillMergeFields('«constructor»', { Name: 'x' }), '«constructor»');
});

test('email opens only from the main Pages window, and Dictate does not pretend to work', () => {
  const main = read('main.js');
  const handler = main.slice(main.indexOf("ipcMain.handle('email:compose'"), main.indexOf("ipcMain.handle('app:version'"));
  assert.match(handler, /senderIsMainFrame\(event\)/);
  assert.match(handler, /shell\.openExternal\(link\)/);
  assert.equal(main.match(/openExternal\(/g).length, 1);
  const tabs = read('pages-ribbon-tabs.js');
  assert.match(tabs, /caption: 'Dictate'[\s\S]{0,200}unavailable: /);
});

test('printing lets the window grow, so pages after the first are not cut off', () => {
  const print = read('styles.css').split('Every page must reach the printer.')[1];
  for (const part of ['.main', '.workspace', '#pages-editor-layout', '.pages-editor-column']) assert.ok(print.includes(part), part);
  for (const rule of ['position:static!important', 'height:auto!important', 'overflow:visible!important']) assert.ok(print.includes(rule), rule);
});
// Takes one top-level function out of a window script so it can run on its own.
const takeFunction = (file, name) => read(file).match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`, 'm'))[0];

test('saving while Mailings letters are being made keeps the real document', async () => {
  const page = html => ({ childNodes: [], html });
  const editor = { childNodes: [page('<p>Dear «Name»</p>')] };
  Object.defineProperty(editor, 'innerHTML', {
    get: () => editor.childNodes.map(node => node.html).join(''),
    set: html => {
      editor.childNodes = [page(html)];
    }
  });
  const savedDuring = [];
  const noop = () => {};
  const context = vm.createContext({
    editor,
    console,
    clearTimeout,
    Node: { ELEMENT_NODE: 1 },
    document: {
      createElement: () => ({
        innerHTML: '',
        append(node) {
          this.innerHTML += node.html;
        }
      })
    },
    pagesHeldHtml: null,
    pagesPaginationTimer: null,
    pagesRecipients: { people: [{ Name: 'Sam' }, { Name: 'Kim' }] },
    fillPagesLetter: (html, person) => html.replace('«Name»', person.Name),
    makePagesBreak: () => ({ outerHTML: '<hr>' }),
    pageLayout: {
      normalizePageLayout: () => ({ size: 'A4', orientation: 'portrait' })
    },
    activeDoc: () => ({ title: 'Letter' }),
    paginatePagesDocument: noop,
    refreshPagesOutline: noop,
    updatePagesStatusBar: noop,
    setStatus: noop,
    window: {
      brightdesk: {
        exportPdf: async () => {
          savedDuring.push(editor.innerHTML, context.serializePagesDocument());
          return { canceled: false };
        }
      }
    }
  });
  for (const node of editor.childNodes) node.cloneNode = () => node;
  vm.runInContext(`${takeFunction('app.js', 'serializePagesDocument')}\n${takeFunction('pages-ribbon-tabs.js', 'finishPagesLetters')}`, context);
  const addClone = () => editor.childNodes.forEach(node => (node.cloneNode = () => node));
  context.paginatePagesDocument = addClone;
  await Promise.all([context.finishPagesLetters(), context.finishPagesLetters()]);
  assert.deepEqual(savedDuring, ['<p>Dear Sam</p><hr><p>Dear Kim</p>', '<p>Dear «Name»</p>']);
  assert.equal(context.serializePagesDocument(), '<p>Dear «Name»</p>');
  assert.equal(context.pagesHeldHtml, null);
});
