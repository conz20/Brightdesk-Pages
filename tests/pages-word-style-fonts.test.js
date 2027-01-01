'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const { openOfficeFile } = require('../src/file-service');
const { withoutSpacing } = require('./without-spacing');
const { createDocxSourceParagraphBindings, buildDocxTextEditsFromProjection } = require('../src/docx-edit-map');
const { wordprocessingModelToHtml } = require('../src/docx-wordprocessing-html');

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

// The way Word lays its files out: defaults that name the theme, and styles that build on each other.
const THEME = `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:fontScheme name="Office">
  <a:majorFont><a:latin typeface="Aptos Display"/><a:ea typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Aptos"/><a:ea typeface=""/></a:minorFont>
</a:fontScheme></a:themeElements></a:theme>`;
const STYLES = `<w:styles ${W}>
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:asciiTheme="majorHAnsi"/><w:sz w:val="40"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:customStyle="1" w:styleId="Letter"><w:name w:val="Letter"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:ascii="Georgia"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:customStyle="1" w:styleId="SmallLetter"><w:name w:val="Small Letter"/><w:basedOn w:val="Letter"/><w:rPr><w:sz w:val="17"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:customStyle="1" w:styleId="LoopA"><w:name w:val="Loop A"/><w:basedOn w:val="LoopB"/></w:style>
  <w:style w:type="paragraph" w:customStyle="1" w:styleId="LoopB"><w:name w:val="Loop B"/><w:basedOn w:val="LoopA"/><w:rPr><w:sz w:val="30"/></w:rPr></w:style>
  <w:style w:type="table" w:customStyle="1" w:styleId="Grid"><w:name w:val="Grid"/><w:rPr><w:rFonts w:ascii="Verdana"/><w:sz w:val="20"/></w:rPr></w:style>
  <w:style w:type="table" w:customStyle="1" w:styleId="Report"><w:name w:val="Report"/><w:basedOn w:val="Grid"/><w:tblStylePr w:type="firstRow"><w:rPr><w:rFonts w:ascii="Georgia"/><w:sz w:val="24"/></w:rPr></w:tblStylePr><w:tblStylePr w:type="lastRow"><w:rPr><w:rFonts w:ascii="Courier New"/></w:rPr></w:tblStylePr></w:style>
  <w:style w:type="table" w:customStyle="1" w:styleId="SmallGrid"><w:name w:val="Small Grid"/><w:basedOn w:val="Grid"/><w:rPr><w:sz w:val="18"/></w:rPr></w:style>
  <w:style w:type="table" w:customStyle="1" w:styleId="Ledger"><w:name w:val="Ledger"/><w:basedOn w:val="Grid"/><w:tblStylePr w:type="firstRow"><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="22"/></w:rPr></w:tblStylePr><w:tblStylePr w:type="firstCol"><w:rPr><w:rFonts w:ascii="Georgia"/></w:rPr></w:tblStylePr><w:tblStylePr w:type="lastCol"><w:rPr><w:rFonts w:ascii="Courier New"/></w:rPr></w:tblStylePr></w:style>
  <w:style w:type="table" w:customStyle="1" w:styleId="Corner"><w:name w:val="Corner"/><w:basedOn w:val="Ledger"/><w:tblStylePr w:type="nwCell"><w:rPr><w:rFonts w:ascii="Abel"/><w:sz w:val="28"/></w:rPr></w:tblStylePr></w:style>
  <w:style w:type="table" w:customStyle="1" w:styleId="Striped"><w:name w:val="Striped"/><w:basedOn w:val="Grid"/><w:tblPr><w:tblStyleRowBandSize w:val="2"/></w:tblPr><w:tblStylePr w:type="firstRow"><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="22"/></w:rPr></w:tblStylePr><w:tblStylePr w:type="band1Horz"><w:rPr><w:rFonts w:ascii="Georgia"/></w:rPr></w:tblStylePr><w:tblStylePr w:type="band2Horz"><w:rPr><w:rFonts w:ascii="Courier New"/></w:rPr></w:tblStylePr></w:style>
  <w:style w:type="table" w:customStyle="1" w:styleId="Columns"><w:name w:val="Columns"/><w:basedOn w:val="Grid"/><w:tblStylePr w:type="firstCol"><w:rPr><w:rFonts w:ascii="Arial"/></w:rPr></w:tblStylePr><w:tblStylePr w:type="band1Vert"><w:rPr><w:rFonts w:ascii="Georgia"/></w:rPr></w:tblStylePr><w:tblStylePr w:type="band2Vert"><w:rPr><w:rFonts w:ascii="Courier New"/></w:rPr></w:tblStylePr></w:style>
  <w:style w:type="character" w:customStyle="1" w:styleId="Code"><w:name w:val="Code"/><w:rPr><w:rFonts w:ascii="Courier New"/></w:rPr></w:style>
</w:styles>`;
const words = (text, rPr = '') => `<w:r>${rPr && `<w:rPr>${rPr}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const para = (style, inside) => `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}${inside}</w:p>`;

async function open(body, { theme = THEME } = {}) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
    <Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`);
  zip.file('_rels/.rels', `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${OFFICE}/theme" Target="theme/theme1.xml"/></Relationships>`);
  zip.file('word/document.xml', `<w:document ${W}><w:body>${body}</w:body></w:document>`);
  zip.file('word/styles.xml', STYLES);
  zip.file('word/theme/theme1.xml', theme);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-word-styles-'));
  try {
    const file = path.join(folder, 'styles.docx');
    fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));
    let model;
    const result = await openOfficeFile(file, { retainDocxPackage: async () => 'a'.repeat(64), retainDocxModel: async (_, source) => { model = source; } });
    return { html: withoutSpacing(result.html), model };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const span = (font, size, text) => `<span style="font-family: &quot;${font}&quot;; font-size: ${size}pt">${text}</span>`;

test('words use the theme, the styles and what they build on, as in Word', async () => {
  const { html } = await open(para('Heading1', words('Title')) + para('', words('Body')) + para('Letter', words('Dear')) + para('SmallLetter', words('PS')));
  assert.equal(html, `<h1>${span('Aptos Display', 20, 'Title')}</h1><p>${span('Aptos', 12, 'Body')}</p><p>${span('Georgia', 12, 'Dear')}</p><p>${span('Georgia', 8.5, 'PS')}</p>`);
});

test('a character style goes over the paragraph style, and a chosen font goes over both', async () => {
  const { html } = await open(para('Letter', words('a ') + words('b ', '<w:rStyle w:val="Code"/>') + words('c', '<w:rStyle w:val="Code"/><w:rFonts w:ascii="Abel"/><w:sz w:val="36"/>')));
  assert.equal(html, `<p>${span('Georgia', 12, 'a ')}${span('Courier New', 12, 'b ')}${span('Abel', 18, 'c')}</p>`);
});

test('styles that build on each other in a circle, and a damaged theme, still open', async () => {
  const { html } = await open(para('LoopA', words('Round')), { theme: '<a:theme' });
  assert.equal(html, '<p><span style="font-size: 15pt">Round</span></p>');
});

test('a simple Word file can still be edited inside the original, until its font is changed', async () => {
  const { model } = await open(para('Heading1', words('Title')) + para('', words('Body')));
  const shown = (text, fontStyle, at, tagName = 'p') => ({ tagName, text, simpleText: true, fontStyle, sourceParagraphIndex: at });
  const title = shown('Title', 'font-family: "Aptos Display"; font-size: 20pt', 0, 'h1');
  assert.equal(createDocxSourceParagraphBindings(model, [title, shown('Body', 'font-family: "Aptos"; font-size: 12pt', 1)]).supported, true);
  const edited = buildDocxTextEditsFromProjection(model, [title, shown('New body', 'font-family: "Aptos"; font-size: 12pt', 1)]);
  assert.deepEqual([edited.supported, edited.edits.map(edit => edit.text)], [true, ['New body']]);
  assert.equal(buildDocxTextEditsFromProjection(model, [title, shown('Body', 'font-family: "Abel"; font-size: 12pt', 1)]).supported, false);
});

const cell = inside => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr>${inside}</w:tc>`;
const table = (style, ...cells) => `<w:tbl><w:tblPr>${style && `<w:tblStyle w:val="${style}"/>`}</w:tblPr><w:tblGrid>${cells.map(() => '<w:gridCol w:w="2000"/>').join('')}</w:tblGrid><w:tr>${cells.map(cell).join('')}</w:tr></w:tbl>`;
const spansOf = html => [...html.matchAll(/<span style="([^"]*)">([^<]*)<\/span>/g)].map(([, style, text]) => `${text}: ${style.replaceAll('&quot;', '"')}`);

test('words in a table take its style, under the paragraph style, as in Word', async () => {
  const body =
    table('Grid', para('', words('Plain')), para('Letter', words('Dear'))) +
    table('SmallGrid', para('', words('Small'))) +
    table('Grid', table('', para('', words('Inner')))) +
    para('', words('After'));
  const expected = [
    'Plain: font-family: "Verdana"; font-size: 10pt',
    'Dear: font-family: "Georgia"; font-size: 10pt',
    'Small: font-family: "Verdana"; font-size: 9pt',
    'Inner: font-family: "Aptos"; font-size: 12pt',
    'After: font-family: "Aptos"; font-size: 12pt'
  ];
  const { html, model } = await open(body);
  assert.deepEqual(spansOf(html), expected);
  assert.deepEqual(spansOf(wordprocessingModelToHtml(model)), expected);
});

const rows = (style, look, ...rowTexts) =>
  `<w:tbl><w:tblPr><w:tblStyle w:val="${style}"/>${look}</w:tblPr><w:tblGrid><w:gridCol w:w="2000"/></w:tblGrid>${rowTexts.map(text => `<w:tr>${cell(para('', words(text)))}</w:tr>`).join('')}</w:tbl>`;

test('a header row and a total row take what the table style sets for them, when the table uses them, as in Word', async () => {
  const body =
    rows('Report', '<w:tblLook w:firstRow="1" w:lastRow="1" w:val="0060"/>', 'Head', 'Middle', 'Total') +
    rows('Report', '<w:tblLook w:val="0020"/>', 'Old head', 'Old total') +
    rows('Report', '<w:tblLook w:firstRow="0" w:lastRow="0"/>', 'Plain head', 'Plain total') +
    table('Grid', table('Report', para('', words('Inner'))));
  const expected = [
    'Head: font-family: "Georgia"; font-size: 12pt',
    'Middle: font-family: "Verdana"; font-size: 10pt',
    'Total: font-family: "Courier New"; font-size: 10pt',
    'Old head: font-family: "Georgia"; font-size: 12pt',
    'Old total: font-family: "Verdana"; font-size: 10pt',
    'Plain head: font-family: "Verdana"; font-size: 10pt',
    'Plain total: font-family: "Verdana"; font-size: 10pt',
    'Inner: font-family: "Verdana"; font-size: 10pt'
  ];
  const { html, model } = await open(body);
  assert.deepEqual(spansOf(html), expected);
  assert.deepEqual(spansOf(wordprocessingModelToHtml(model)), expected);
});

// A table of several rows and columns; each row is a list of the words in its cells.
const grid = (style, look, ...rowCells) =>
  `<w:tbl><w:tblPr><w:tblStyle w:val="${style}"/>${look}</w:tblPr><w:tblGrid>${rowCells[0].map(() => '<w:gridCol w:w="2000"/>').join('')}</w:tblGrid>${rowCells.map(texts => `<w:tr>${texts.map(text => cell(para('', words(text)))).join('')}</w:tr>`).join('')}</w:tbl>`;
const looks = (body, expected) => async () => {
  const { html, model } = await open(body);
  assert.deepEqual(spansOf(html), expected);
  assert.deepEqual(spansOf(wordprocessingModelToHtml(model)), expected);
};
const verdana = text => `${text}: font-family: "Verdana"; font-size: 10pt`;
const in10 = (font, text) => `${text}: font-family: "${font}"; font-size: 10pt`;
const arial = text => `${text}: font-family: "Arial"; font-size: 11pt`;

test('a first and a last column take what the table style sets for them, in every row, as in Word', looks(
  grid('Ledger', '<w:tblLook w:firstColumn="1" w:lastColumn="1"/>', ['A1', 'B1', 'C1'], ['A2', 'B2', 'C2']) +
  grid('Ledger', '<w:tblLook w:firstColumn="1" w:lastColumn="0"/>', ['Left', 'Right']),
  [in10('Georgia', 'A1'), verdana('B1'), in10('Courier New', 'C1'), in10('Georgia', 'A2'), verdana('B2'), in10('Courier New', 'C2'), in10('Georgia', 'Left'), verdana('Right')]
));

test('an older file that gives the first column as one number still uses it', looks(
  grid('Ledger', '<w:tblLook w:val="0080"/>', ['Old A', 'Old B'], ['Old C', 'Old D']) +
  grid('Ledger', '<w:tblLook w:val="0100"/>', ['Old E', 'Old F']),
  [in10('Georgia', 'Old A'), verdana('Old B'), in10('Georgia', 'Old C'), verdana('Old D'), verdana('Old E'), in10('Courier New', 'Old F')]
));

test('the header row goes over the first column, and the top-left corner goes over both', looks(
  grid('Ledger', '<w:tblLook w:firstRow="1" w:firstColumn="1"/>', ['Head A', 'Head B'], ['Body A', 'Body B']) +
  grid('Corner', '<w:tblLook w:firstRow="1" w:firstColumn="1"/>', ['Top A', 'Top B'], ['Low A', 'Low B']) +
  grid('Corner', '<w:tblLook w:firstRow="1" w:firstColumn="0"/>', ['No corner', 'Top C']),
  [arial('Head A'), arial('Head B'), in10('Georgia', 'Body A'), verdana('Body B'),
    'Top A: font-family: "Abel"; font-size: 14pt', arial('Top B'), in10('Georgia', 'Low A'), verdana('Low B'),
    arial('No corner'), arial('Top C')]
));

test('banded rows alternate after the header row, as many rows to a band as the style says', looks(
  grid('Striped', '<w:tblLook w:firstRow="1" w:noHBand="0"/>', ['Head'], ['R1'], ['R2'], ['R3'], ['R4'], ['R5']) +
  grid('Striped', '<w:tblLook w:firstRow="0" w:noHBand="0"/>', ['S1'], ['S2'], ['S3']),
  [arial('Head'), in10('Georgia', 'R1'), in10('Georgia', 'R2'), in10('Courier New', 'R3'), in10('Courier New', 'R4'), in10('Georgia', 'R5'),
    in10('Georgia', 'S1'), in10('Georgia', 'S2'), in10('Courier New', 'S3')]
));

test('a table that turns banded rows off, or says nothing about them, has no bands', looks(
  grid('Striped', '<w:tblLook w:firstRow="1" w:noHBand="1"/>', ['Head'], ['Off 1'], ['Off 2'], ['Off 3']) +
  grid('Striped', '<w:tblLook w:val="0220"/>', ['Old head'], ['Old 1'], ['Old 2'], ['Old 3']) +
  grid('Striped', '', ['None 1'], ['None 2'], ['None 3']),
  [arial('Head'), verdana('Off 1'), verdana('Off 2'), verdana('Off 3'), arial('Old head'), verdana('Old 1'), verdana('Old 2'), verdana('Old 3'),
    verdana('None 1'), verdana('None 2'), verdana('None 3')]
));

test('banded columns alternate after the first column, unless the table turns them off', looks(
  grid('Columns', '<w:tblLook w:firstColumn="1" w:noVBand="0"/>', ['C0', 'C1', 'C2', 'C3']) +
  grid('Columns', '<w:tblLook w:val="04A0"/>', ['D0', 'D1', 'D2']),
  [in10('Arial', 'C0'), in10('Georgia', 'C1'), in10('Courier New', 'C2'), in10('Georgia', 'C3'), in10('Arial', 'D0'), verdana('D1'), verdana('D2')]
));

test('a table inside a banded table with special columns uses only its own style', looks(
  `<w:tbl><w:tblPr><w:tblStyle w:val="Ledger"/><w:tblLook w:firstColumn="1" w:lastColumn="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/></w:tblGrid><w:tr>${cell(grid('Grid', '', ['Inner']))}</w:tr></w:tbl>`,
  [verdana('Inner')]
));
