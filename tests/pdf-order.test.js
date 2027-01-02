'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { reversedOrder, reversePages } = require('../src/pdf-order.js');

// A small PDF in the form that Electron writes: pages in groups of eight, under one list.
function makePdf(count) {
  const objects = new Map();
  const first = 3;
  const groups = Math.ceil(count / 8);
  const groupAt = index => first + count * 2 + index;
  const root = groupAt(groups);
  for (let page = 0; page < count; page += 1) {
    const words = `BT /F1 24 Tf 72 700 Td (Page ${page + 1}) Tj ET`;
    objects.set(
      first + page * 2,
      `<</Type /Page\n/Resources <</Font <</F1 2 0 R>>>>\n/MediaBox [0 0 595 842]\n/Contents ${first + page * 2 + 1} 0 R\n/Parent ${groupAt(Math.floor(page / 8))} 0 R>>`
    );
    objects.set(first + page * 2 + 1, `<</Length ${words.length}>> stream\n${words}\nendstream`);
  }
  for (let group = 0; group < groups; group += 1) {
    const kids = Array.from({ length: Math.min(8, count - group * 8) }, (_, at) => `${first + (group * 8 + at) * 2} 0 R`);
    objects.set(groupAt(group), `<</Type /Pages\n/Count ${kids.length}\n/Kids [${kids.join(' ')}]\n/Parent ${root} 0 R>>`);
  }
  objects.set(root, `<</Type /Pages\n/Count ${count}\n/Kids [${Array.from({ length: groups }, (_, at) => `${groupAt(at)} 0 R`).join(' ')}]>>`);
  objects.set(1, `<</Type /Catalog\n/Pages ${root} 0 R>>`);
  objects.set(2, '<</Type /Font\n/Subtype /Type1\n/BaseFont /Helvetica>>');
  let text = '%PDF-1.4\n';
  const places = [];
  for (let number = 1; number <= root; number += 1) {
    places.push(text.length);
    text += `${number} 0 obj\n${objects.get(number)}\nendobj\n`;
  }
  const table = text.length;
  text += `xref\n0 ${root + 1}\n0000000000 65535 f \n${places.map(place => `${String(place).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.from(`${text}trailer\n<</Size ${root + 1}\n/Root 1 0 R>>\nstartxref\n${table}\n%%EOF\n`, 'latin1');
}

// Reads the words of every page with the PDF reader that the Print page uses.
async function wordsIn(pdf) {
  const folder = path.join(__dirname, '..', 'src', 'frame', 'pdfjs');
  const tools = await import(pathToFileURL(path.join(folder, 'pdf.min.mjs')).href);
  tools.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(folder, 'pdf.worker.min.mjs')).href;
  const file = await tools.getDocument({
    data: new Uint8Array(pdf),
    isEvalSupported: false,
    verbosity: 0
  }).promise;
  const words = [];
  for (let number = 1; number <= file.numPages; number += 1) {
    const { items } = await (await file.getPage(number)).getTextContent();
    words.push(items.map(item => item.str).join(''));
  }
  await file.loadingTask.destroy();
  return words;
}

test('pages on one piece of paper stay together', () => {
  assert.deepEqual(reversedOrder(3, 1), [2, 1, 0]);
  assert.deepEqual(reversedOrder(1, 1), [0]);
  // Two sides: the last piece has an empty back, and the front of every piece stays the front.
  assert.deepEqual(reversedOrder(5, 2), [4, null, 2, 3, 0, 1]);
  assert.deepEqual(reversedOrder(4, 2), [2, 3, 0, 1]);
  assert.deepEqual(reversedOrder(6, 4), [4, 5, null, null, 0, 1, 2, 3]);
  // One piece of paper needs no blank pages behind it.
  assert.deepEqual(reversedOrder(3, 4), [0, 1, 2]);
});

test('a PDF gets its pages in reverse order, and each page keeps its words', async () => {
  const usual = Array.from({ length: 19 }, (_, at) => `Page ${at + 1}`);
  const pdf = makePdf(19);
  assert.deepEqual(await wordsIn(pdf), usual);
  const turned = reversePages(pdf);
  assert.equal(turned.count, 19);
  assert.deepEqual(await wordsIn(turned.pdf), usual.toReversed());
  assert.ok(turned.pdf.subarray(0, pdf.length).equals(pdf), 'what was in the file is still the same');
});

test('two sides and more pages on a sheet get blank pages where they are needed', async () => {
  const sides = reversePages(makePdf(3), { duplexMode: 'longEdge' });
  assert.equal(sides.count, 4);
  assert.deepEqual(await wordsIn(sides.pdf), ['Page 3', '', 'Page 1', 'Page 2']);
  const many = reversePages(makePdf(3), {
    pagesPerSheet: 2,
    duplexMode: 'simplex'
  });
  assert.deepEqual(await wordsIn(many.pdf), ['Page 3', '', 'Page 1', 'Page 2']);
});

test('a file that cannot be read is never sent in a wrong order', () => {
  for (const pdf of [Buffer.from(''), Buffer.from('%PDF-1.4\n'), makePdf(2).subarray(0, 300)])
    assert.throws(() => reversePages(pdf), /could not be put in reverse order/);
});

test('only the printer gets the reverse order, never a saved PDF or the preview', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.equal(main.match(/reversePages\(/g).length, 1);
  assert.match(main, /sendPaper: \(pdf, count, options\) => \{\s*if \(!printsInReverse\) return printPaper\(pdf, count, options\);/);
});
