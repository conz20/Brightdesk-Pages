'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const looks = require('../src/pages-looks.js');
const { paginateBlocks } = require('../src/page-pagination.js');
const { writeWord } = require('../src/pages-word-writer.js');
const layout = require('../src/page-layout.js');

test('borders, shading and picture looks are read strictly', () => {
  assert.deepEqual(looks.readBorder('tb 2 s 2563c9'), {
    sides: ['t', 'b'],
    width: 2,
    line: 's',
    colour: '2563c9'
  });
  assert.equal(
    looks.writeBorder({
      sides: ['r', 't'],
      width: 1,
      line: 'o',
      colour: '000000'
    }),
    'tr 1 o 000000'
  );
  for (const wrong of ['', ' 2 s 2563c9', 'tb 9 s 2563c9', 'bt 1 s 000000', 'tb 2 s red', 'tb 2 s 2563c9;x']) assert.equal(looks.readBorder(wrong), null);
  assert.equal(looks.writePicture(looks.PLAIN_PICTURE), '');
  assert.equal(looks.pictureFilter(looks.readPicture('b120 c90 s100 sepia')), 'sepia(.9) brightness(1.2) contrast(0.9)');
  assert.equal(looks.readPicture('b999 c90 s100 sepia'), null);
  assert.equal(looks.isLookAttribute('P', 'data-pages-shade', 'fff3d6'), true);
  assert.equal(looks.isLookAttribute('P', 'data-pages-shade', 'red;}'), false);
  assert.equal(looks.isLookAttribute('DIV', 'data-pages-table', 'bands'), false);
  assert.match(
    looks.styleSheet({
      borders: ['b 2 d a52a2a', '}bad'],
      shades: ['102030'],
      pictures: []
    }),
    /border-bottom:2px dashed #a52a2a/
  );
});

test('joined boxes have their own place, and a chosen part never cuts them', () => {
  // A B B
  // A C D
  const grid = looks.gridOf([
    [{ down: 2 }, { across: 2 }],
    [{}, {}]
  ]);
  assert.equal(grid.columns, 3);
  assert.deepEqual(
    grid.boxes.map(({ row, column }) => [row, column]),
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2]
    ]
  );
  assert.deepEqual(looks.wholeBoxes(grid, { top: 1, left: 1, bottom: 1, right: 1 }), { top: 1, left: 1, bottom: 1, right: 1 });
  assert.deepEqual(looks.wholeBoxes(grid, { top: 0, left: 0, bottom: 0, right: 1 }), { top: 0, left: 0, bottom: 1, right: 2 });
  assert.deepEqual(looks.rowGroups(looks.gridOf([[{ down: 2 }, {}], [{}], [{}, {}]])), [
    [0, 1],
    [2, 2]
  ]);
});

test('sums read the boxes around them', () => {
  const cells = [
    ['Item', 'Price', 'Number', 'Together'],
    ['Tea', '$1,200.50', '2', ''],
    ['Milk', '3', '4', ''],
    ['', '', '', '']
  ];
  const valueAt = (row, column) => looks.readNumber(cells[row][column]);
  const work = (formula, row, column) => looks.work(formula, { at: { row, column }, rows: 4, columns: 4, valueAt });
  assert.equal(work('=SUM(ABOVE)', 3, 1), 1203.5);
  assert.equal(work('=B2*C2', 1, 3), 2401);
  assert.equal(work('=sum(B2:C3)+10%', 3, 3), 1209.6);
  assert.equal(work('=PRODUCT(LEFT)', 2, 3), 12);
  assert.equal(work('=ROUND(AVERAGE(ABOVE),1)', 3, 2), 3);
  assert.equal(work('=-2^2+(3-1)', 3, 3), -2);
  assert.throws(() => work('=D4', 3, 3), /own box/);
  assert.throws(() => work('=Z9', 3, 3), /no box Z9/);
  assert.throws(() => work('=SUM(ABOVE', 3, 3), /bracket/);
  assert.throws(() => work('=1/0', 3, 3), /no answer/);
  assert.throws(() => work('=alert(1)', 3, 3), /ALERT/);
  assert.equal(looks.writeNumber(1234.5, 'two'), '1,234.50');
  assert.deepEqual(['(20)', '12.5%', '−3', 'Tea', '', '1.2.3'].map(looks.readNumber), [-20, 0.125, -3, null, null, null]);
});

test('rows are sorted by words, numbers or dates, and empty ones stay last', () => {
  assert.deepEqual(looks.sortOrder(['pear', '', 'Apple', 'fig'], {}), [2, 3, 0, 1]);
  assert.deepEqual(looks.sortOrder(['10', '9', '', '$100'], { kind: 'numbers', down: true }), [3, 0, 1, 2]);
  assert.deepEqual(looks.sortOrder(['3/12/2026', '20/1/2026', '1/12/2025'], { kind: 'dates' }), [2, 1, 0]);
});

test('a long table goes on over the pages, with room for its heading', () => {
  const row = { height: 30 };
  const pages = paginateBlocks([{ height: 40 }, row, row, ...Array.from({ length: 4 }, () => ({ height: 30, againHeight: 20 }))], 100);
  assert.deepEqual(pages, [
    [0, 1, 2],
    [3, 4],
    [5, 6]
  ]);
});

test('line numbers and hyphens belong to the paper, and only when they are on', () => {
  assert.deepEqual(layout.normalizePageLayout({}), {
    size: 'A4',
    orientation: 'portrait',
    margin: 'normal'
  });
  assert.deepEqual(layout.normalizePageLayout({ lineNumbers: 'page', hyphens: true }), {
    size: 'A4',
    orientation: 'portrait',
    margin: 'normal',
    lineNumbers: 'page',
    hyphens: true
  });
  assert.equal('lineNumbers' in layout.normalizePageLayout({ lineNumbers: 'x', hyphens: 'yes' }), false);
});

test('Word files keep joined boxes, the look, repeated headings, borders, spacing and line numbers', async () => {
  const JSZip = require('jszip');
  const words = text => [{ type: 'p', runs: [{ text }] }];
  const rich = [
    {
      type: 'p',
      border: 'tb 2 d a52a2a',
      shade: 'fff3d6',
      runs: [{ text: 'Wide', spread: 2 }]
    },
    {
      type: 'table',
      look: { style: 'bands', parts: ['head', 'bands'], hue: 'green' },
      heads: 1,
      columns: [25, 25, 50],
      rows: [
        [words('A'), [], words('B')],
        [words('C'), words('D'), words('E')],
        [[], words('F'), words('G')]
      ],
      spans: [
        [{ across: 2 }, null, {}],
        [{ down: 2, shade: '102030' }, {}, {}],
        [null, {}, {}]
      ]
    }
  ];
  const zip = await JSZip.loadAsync(await writeWord({ rich, page: { lineNumbers: 'all', hyphens: true } }));
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /<w:pBdr><w:top w:val="dashed" w:color="a52a2a"/i);
  assert.match(xml, /<w:spacing w:val="40"\/>/);
  assert.match(xml, /<w:tblHeader\/>/);
  assert.match(xml, /<w:gridSpan w:val="2"\/>/);
  assert.match(xml, /<w:vMerge w:val="restart"\/>/);
  assert.match(xml, /<w:vMerge w:val="continue"\/>/);
  assert.match(xml, /w:fill="23713c"/);
  assert.match(xml, /w:fill="102030"/);
  assert.match(xml, /<w:lnNumType [^>]*w:restart="continuous"/);
  assert.equal((xml.match(/<w:tr>|<w:tr /g) || []).length, 3);
  assert.match(await zip.file('word/settings.xml').async('string'), /<w:autoHyphenation/);
});
