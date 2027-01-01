'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const docx = require('docx');
const { openOfficeFile } = require('../src/file-service');
const { pageFromWord } = require('../src/word-page');

const BREAK = '<hr data-pages-page-break="true">';
const A4 = { width: 11906, height: 16838 };
const words = (text, more = {}) => new docx.Paragraph({ children: [new docx.TextRun(text)], ...more });

async function open(sections, more = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-word-page-'));
  try {
    const file = path.join(folder, 'file.docx');
    fs.writeFileSync(file, await docx.Packer.toBuffer(new docx.Document({ sections, ...more })));
    return await openOfficeFile(file);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// The words and the page breaks, in order.
const order = html =>
  html
    .replaceAll(BREAK, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const paper = (size, margin = 1440) => ({ page: { size, margin: { top: margin, bottom: margin, left: margin, right: margin } } });

test('a Word file keeps its paper, direction and margins', async () => {
  const letter = await open([{ properties: paper({ width: 12240, height: 15840 }, 720), children: [words('One')] }]);
  assert.deepEqual(letter.page, { orientation: 'portrait', size: 'Letter', margin: 'narrow' });
  const turned = await open([{ properties: paper({ ...A4, orientation: docx.PageOrientation.LANDSCAPE }), children: [words('One')] }]);
  assert.deepEqual(turned.page, { orientation: 'landscape', size: 'A4', margin: 'normal' });
});

test('paper that Pages does not have keeps its direction, and odd settings are left out', () => {
  const page = section => pageFromWord({ body: { sections: [section] } });
  assert.deepEqual(page({ pageSize: { widthTwips: 23811, heightTwips: 16838 } }), { orientation: 'landscape' });
  assert.equal(page({ pageSize: { widthTwips: null, heightTwips: 0 }, margins: { leftTwips: -5, rightTwips: 10 } }), null);
  assert.equal(pageFromWord(null), null);
  assert.equal(pageFromWord({ body: { sections: [] } }), null);
});

test('page breaks stay where the Word file has them', async () => {
  const pageBreak = () => new docx.PageBreak();
  const { html } = await open([
    {
      children: [
        words('One'),
        new docx.Paragraph({ children: [pageBreak()] }),
        words('Two', { pageBreakBefore: true }),
        new docx.Paragraph({ children: [pageBreak(), new docx.TextRun('Three')] }),
        new docx.Paragraph({ children: [new docx.TextRun('Four'), pageBreak()] }),
        words('Five')
      ]
    }
  ]);
  assert.equal(order(html), 'One | | Two | Three Four | Five');
  assert.doesNotMatch(html, /brightdesk-word-page-break/);
});

test('the first paragraph does not start with an empty page', async () => {
  const { html } = await open([{ children: [words('One', { pageBreakBefore: true }), words('Two')] }]);
  assert.equal(order(html), 'One Two');
});

test('a style can start a new page', async () => {
  const { html } = await open([{ children: [words('One'), words('Two', { style: 'Chapter' })] }], {
    styles: { paragraphStyles: [{ id: 'Chapter', name: 'Chapter', basedOn: 'Normal', paragraph: { pageBreakBefore: true } }] }
  });
  assert.equal(order(html), 'One | Two');
});

test('a new section starts a new page unless it goes on in the same page', async () => {
  const section = (type, text) => ({ properties: { type }, children: [words(text)] });
  const { html } = await open([
    section(docx.SectionType.NEXT_PAGE, 'One'),
    section(docx.SectionType.NEXT_PAGE, 'Two'),
    section(docx.SectionType.CONTINUOUS, 'Three')
  ]);
  assert.equal(order(html), 'One | Two Three');
});

test('words that look like the page break mark stay words', async () => {
  const { html } = await open([{ children: [words('<hr class="brightdesk-word-page-break">')] }]);
  assert.ok(!html.includes(BREAK));
});
