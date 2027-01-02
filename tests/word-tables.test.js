'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const docx = require('docx');
const JSZip = require('jszip');
const { openOfficeFile, exportOfficeFile } = require('../src/file-service');
const looks = require('../src/pages-looks');

const cell = (...children) => new docx.TableCell({ children: children.map(child => (typeof child === 'string' ? new docx.Paragraph(child) : child)) });
const table = (content, more = {}) => new docx.Table({ rows: [new docx.TableRow({ children: [cell(...content)] })], ...more });

async function withFolder(work) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-word-tables-'));
  try {
    return await work(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const open = (children, change = xml => xml) =>
  withFolder(async folder => {
    const file = path.join(folder, 'file.docx');
    const zip = await JSZip.loadAsync(await docx.Packer.toBuffer(new docx.Document({ sections: [{ children }] })));
    zip.file('word/document.xml', change(await zip.file('word/document.xml').async('string')));
    fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));
    return (await openOfficeFile(file)).html;
  });

const roomsIn = html => [...html.matchAll(/<table data-pages-room="([^"]*)">/g)].map(([, room]) => room);

test('a Word table has the room that Word gives its boxes', async () => {
  assert.deepEqual(roomsIn(await open([table(['One'])])), ['0 7.2 0 7.2']);
});

test('a table can have its own room, and a table inside it another', async () => {
  const margins = { top: 60, bottom: 90, left: 150, right: 30, marginUnitType: docx.WidthType.DXA };
  const html = await open([table([table(['Inside']), 'Outside'], { margins }), table(['Last'])]);
  assert.deepEqual(roomsIn(html), ['4 2 6 10', '0 7.2 0 7.2', '0 7.2 0 7.2']);
});

test('words that look like a table stay words', async () => {
  const html = await open([new docx.Paragraph('<table>'), table(['One'])]);
  assert.match(html, /&lt;table&gt;/);
  assert.equal(roomsIn(html).length, 1);
});

test('only safe room may stay in the text, and it becomes padding', () => {
  const allowed = (value, tag = 'TABLE') => looks.isLookAttribute(tag, 'data-pages-room', value);
  for (const value of ['0 7.2 0 7.2', '0 0 0 0', '200 200 200 200']) assert.equal(allowed(value), true, value);
  for (const value of ['', '1 2 3', '1 2 3 4 5', '201 0 0 0', '-1 0 0 0', '1px 0 0 0', '0 0 0 0"]{}']) assert.equal(allowed(value), false, value);
  assert.equal(allowed('0 0 0 0', 'TD'), false);
  assert.match(looks.styleSheet({ rooms: ['0 7.2 0 7.2', 'bad'] }), /^\.editor table\[data-pages-room="0 7\.2 0 7\.2"\] > tr > :is\(td,th\),\.editor table\[data-pages-room="0 7\.2 0 7\.2"\] > \* > tr > :is\(td,th\)\{padding:0px 7\.2px 0px 7\.2px\}$/);
});

test('the room and the line spacing in a table go back to Word', () =>
  withFolder(async folder => {
    const file = path.join(folder, 'saved.docx');
    const words = { type: 'p', runs: [{ text: 'One' }], spacing: { before: 0, after: 4, line: '1.5' } };
    const save = async block => {
      await exportOfficeFile({ kind: 'pages', title: 'Saved', html: '<p>One</p>', rich: [structuredClone(block)] }, file);
      return (await JSZip.loadAsync(fs.readFileSync(file))).file('word/document.xml').async('string');
    };
    const kept = await save({ type: 'table', rows: [[[words]]], room: [4, 2, 6, 10] });
    for (const [side, width] of Object.entries({ top: 60, left: 150, bottom: 90, right: 30 })) assert.match(kept, new RegExp(`<w:${side} [^>]*w:w="${width}"`), side);
    assert.match(kept, /<w:spacing [^>]*w:line="360"/);
    const own = await save({ type: 'table', rows: [[[words]]] });
    assert.match(own, /<w:left [^>]*w:w="110"/);
  }));
