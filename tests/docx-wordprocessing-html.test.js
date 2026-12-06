'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const {
  readWordprocessingDocument
} = require('../src/docx-wordprocessing-model');
const { wordprocessingModelToHtml } = require('../src/docx-wordprocessing-html');

const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MAIN_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const RELS_CONTENT_TYPE = 'application/vnd.openxmlformats-package.relationships+xml';

async function makePackage(documentXml) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<Types xmlns="${CONTENT_TYPES_NS}">
    <Default Extension="rels" ContentType="${RELS_CONTENT_TYPE}"/>
    <Override PartName="/word/document.xml" ContentType="${MAIN_CONTENT_TYPE}"/>
  </Types>`);
  zip.file('_rels/.rels', `<Relationships xmlns="${RELATIONSHIPS_NS}">
    <Relationship Id="rIdOffice" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  </Relationships>`);
  zip.file('word/document.xml', documentXml);
  return JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
}

test('Word source HTML projection escapes text and maps basic Word typography', async () => {
  const documentXml = `<w:document xmlns:w="${WORD_NS}"><w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/><w:i/><w:u w:val="single"/></w:rPr><w:t>&lt;script&gt;safe &amp; sound&lt;/script&gt;</w:t></w:r></w:p>
  </w:body></w:document>`;
  const zip = await makePackage(documentXml);
  const model = await readWordprocessingDocument(zip);
  const html = wordprocessingModelToHtml(model);

  assert.ok(html.startsWith('<h1><u><em><strong>'));
  assert.ok(html.includes('&lt;script&gt;safe &amp; sound&lt;/script&gt;'));
  assert.ok(!html.toLowerCase().includes('<script>'));
});

test('Word source HTML projection keeps table rows/cells and nested paragraphs', async () => {
  const documentXml = `<w:document xmlns:w="${WORD_NS}"><w:body>
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>First</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>Second</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  </w:body></w:document>`;
  const zip = await makePackage(documentXml);
  const model = await readWordprocessingDocument(zip);
  const html = wordprocessingModelToHtml(model);

  assert.ok(html.includes('<table><tbody><tr><td><p>First</p></td><td><p>Second</p></td></tr></tbody></table>'));
});

test('Word source HTML projection keeps hyperlink text inert and shows explicit placeholders for unknown objects', async () => {
  const documentXml = `<w:document xmlns:w="${WORD_NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>
    <w:p><w:hyperlink r:id="rIdExternal"><w:r><w:t>External target</w:t></w:r></w:hyperlink>
      <w:r><w:drawing/></w:r>
    </w:p>
  </w:body></w:document>`;
  const zip = await makePackage(documentXml);
  const model = await readWordprocessingDocument(zip);
  const html = wordprocessingModelToHtml(model);

  assert.ok(html.includes('External target'));
  assert.ok(html.includes('<span>[Word object]</span>'));
  assert.ok(!html.toLowerCase().includes('href='));
});
