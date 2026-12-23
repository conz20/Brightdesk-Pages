'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const sections = require('../src/pages-sections');
const { writeWord } = require('../src/pages-word-writer');
const { toText, toMarkdown, toRtf, toOdt } = require('../src/pages-formats');

const PICTURE = `data:image/png;base64,${Buffer.from('a small dot').toString('base64')}`;
const line = text => ({ type: 'p', runs: [{ text }] });
const wordXml = async rich => {
  const zip = await JSZip.loadAsync(await writeWord({ rich, page: { size: 'A4' }, title: 'Test' }));
  return zip.file('word/document.xml').async('string');
};

test('a document keeps only the layout marks that Pages makes', () => {
  const ok = sections.isLayoutAttribute;
  assert.ok(ok('HR', 'data-pages-section', 'continuous'));
  assert.ok(ok('HR', 'data-pages-columns', '3'));
  assert.ok(!ok('HR', 'data-pages-columns', '9'));
  assert.ok(ok('DIV', 'class', 'pages-text-box'));
  assert.ok(!ok('DIV', 'class', 'topbar'));
  assert.ok(ok('DIV', 'style', 'width: 40%;'));
  assert.ok(!ok('DIV', 'style', 'width: 400%'));
  assert.ok(!ok('DIV', 'style', 'width: 40%; position: fixed'));
  assert.ok(ok('IMG', 'data-pages-wrap', 'left'));
  assert.ok(!ok('P', 'data-pages-wrap', 'left'));
});

test('pages are filled as far as the real layout allows', () => {
  const items = Array.from({ length: 10 }, () => ({ height: 30 }));
  const fits = (from, to) => (to - from) * 30 <= 100;
  assert.deepEqual(
    sections.fillPages(items, fits).map(page => page.items),
    [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9]]
  );
});

test('headings above columns go to the next page with the text under them', () => {
  const sizes = items => (from, to) => items.slice(from, to).reduce((sum, item) => sum + item.height, 0) <= 100;
  const pages = items => sections.fillPages(items, sizes(items)).map(page => page.items);
  const heading = { height: 10, keepWithNext: true };
  assert.deepEqual(pages([{ height: 85 }, heading, { height: 50 }]), [[0], [1, 2]]);
  assert.deepEqual(pages([{ height: 85 }, heading, { height: 95 }]), [[0, 1], [2]]);
  assert.deepEqual(pages([{ height: 85 }, heading]), [[0, 1]]);
  assert.deepEqual(pages([heading, { height: 95 }]), [[0], [1]]);
});

test('a line that is taller than a page still gets a page', () => {
  assert.equal(sections.fillPages([{}, {}], () => false).length, 2);
});

test('a heading across the page can stand above two columns, but two and three columns need their own pages', () => {
  const of = columns => ({ section: { columns, turn: '' } });
  const pages = sections.fillPages([of(1), of(2), of(2), of(3)], () => true);
  assert.deepEqual(
    pages.map(page => [page.items.length, page.columns]),
    [
      [3, 2],
      [1, 3]
    ]
  );
});

test('a section turned on its side starts a new page', () => {
  const pages = sections.fillPages([{ section: { columns: 1, turn: '' } }, { section: { columns: 1, turn: 'landscape' } }], () => true);
  assert.deepEqual(
    pages.map(page => page.turn),
    ['', 'landscape']
  );
});

test('a Word file gets real sections with columns and a turned page', async () => {
  const xml = await wordXml([
    line('Title'),
    { type: 'section', kind: 'continuous', columns: 2, turn: '' },
    line('Left'),
    { type: 'columnBreak' },
    line('Right'),
    { type: 'section', kind: 'next', columns: 1, turn: 'landscape' },
    line('Wide')
  ]);
  const parts = xml.match(/<w:sectPr.*?<\/w:sectPr>/gs);
  assert.equal(parts.length, 3);
  assert.match(parts[1], /<w:type w:val="continuous"\/>/);
  assert.match(parts[1], /w:num="2"/);
  assert.match(parts[2], /<w:type w:val="nextPage"\/>/);
  assert.match(parts[2], /w:orient="landscape"/);
  assert.match(parts[2], /w:w="168\d\d"/);
  assert.match(parts[0], /w:orient="portrait"/);
  assert.match(xml, /<w:br w:type="column"\/>/);
});

test('columns that start on the first line reach Word without an empty section', async () => {
  const xml = await wordXml([{ type: 'section', kind: 'start', columns: 3, turn: '' }, line('One')]);
  assert.equal(xml.match(/<w:sectPr/g).length, 1);
  assert.match(xml, /w:num="3"/);
});

test('a text box and a wrapped picture stand beside the text in Word', async () => {
  const picture = {
    data: PICTURE,
    alt: 'Dot',
    width: 40,
    height: 40,
    wrap: 'right'
  };
  const xml = await wordXml([
    {
      type: 'box',
      wrap: 'left',
      width: 40,
      fill: 'blue',
      blocks: [line('In the box')]
    },
    { type: 'p', runs: [{ picture }, { text: 'Words beside it' }] }
  ]);
  assert.match(xml, /<w:tblpPr[^>]*w:tblpXSpec="left"/);
  assert.match(xml, /In the box/);
  assert.match(xml, /<wp:anchor/);
  assert.match(xml, /<wp:wrapSquare/);
  assert.match(xml, /<wp:align>right<\/wp:align>/);
});

test('other formats keep every word of sections and text boxes', async () => {
  const rich = [
    line('Before'),
    { type: 'section', kind: 'next', columns: 2, turn: '' },
    {
      type: 'box',
      wrap: 'left',
      width: 40,
      fill: 'none',
      blocks: [line('Boxed')]
    },
    line('After')
  ];
  for (const text of [toText(rich), toMarkdown(rich), toRtf(rich, {})]) {
    assert.match(text, /Before/);
    assert.match(text, /Boxed/);
    assert.match(text, /After/);
  }
  assert.match(toRtf(rich, {}), /\\page/);
  const zip = await JSZip.loadAsync(await toOdt(rich, {}, 'Test'));
  assert.match(await zip.file('content.xml').async('string'), /Boxed/);
});

test('the Print page lets a document with its own pages turn single pages', () => {
  const { DEFAULTS, pdfOptions } = require('../src/vendor/brightdesk-printing/desktop/print-settings');
  assert.equal(pdfOptions({ ...DEFAULTS, ownPages: true }).preferCSSPageSize, true);
  assert.equal(pdfOptions(DEFAULTS).preferCSSPageSize, undefined);
});
