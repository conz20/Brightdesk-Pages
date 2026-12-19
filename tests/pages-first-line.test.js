'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
const body = source.match(/^function startPagesFirstLine\(\) \{[\s\S]*?^\}/m)?.[0];

function write({ app = 'pages', pages = [[]] } = {}) {
  const caret = [];
  const element = name => ({ name, childNodes: [], append(node) { this.childNodes.push(node); } });
  const sheets = pages.map(content => ({ ...element('div'), childNodes: [...content], classList: { contains: name => name === 'pages-document-page' } }));
  const editor = { firstElementChild: sheets[0], childElementCount: sheets.length };
  const window = { getSelection: () => ({ collapse: (node, offset) => caret.push([node.name, offset]) }) };
  new Function('editor', 'state', 'document', 'window', body + '\nstartPagesFirstLine();')(editor, { app }, { createElement: element }, window);
  return { caret, first: sheets[0].childNodes };
}

test('an empty document gets a first line with the caret in it', () => {
  const { caret, first } = write();
  assert.deepEqual(first.map(node => node.name), ['p']);
  assert.deepEqual(first[0].childNodes.map(node => node.name), ['br']);
  assert.deepEqual(caret, [['p', 0]]);
});

test('a document with words in it, more than one page or another product is left alone', () => {
  for (const setup of [{ pages: [[{ name: 'h1' }]] }, { pages: [[], []] }, { app: 'notes' }]) {
    const before = setup.pages?.[0]?.length ?? 0;
    const { caret, first } = write(setup);
    assert.equal(first.length, before);
    assert.deepEqual(caret, []);
  }
});

test('the first line is ready before a click, a key or moving into the document takes effect', () => {
  assert.match(source, /\['focus', 'mousedown', 'keydown'\]\.forEach\(name => editor\.addEventListener\(name, startPagesFirstLine\)\)/);
});
