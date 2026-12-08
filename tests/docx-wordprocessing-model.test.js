'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { openOfficeFile } = require('../src/file-service');
const {
  readWordprocessingDocument,
  MAX_WORDPROCESSING_DOCUMENT_XML_BYTES,
  assertXmlDepth
} = require('../src/docx-wordprocessing-model');

const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const OFFICE_REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MAIN_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const RELS_CONTENT_TYPE = 'application/vnd.openxmlformats-package.relationships+xml';

function relationships(items) {
  return `<Relationships xmlns="${RELATIONSHIPS_NS}">${items.map(item =>
    `<Relationship Id="${item.id}" Type="${item.type}" Target="${item.target}"${item.external ? ' TargetMode="External"' : ''}/>`
  ).join('')}</Relationships>`;
}

async function makeWordPackage({ documentXml, stylesXml, numberingXml, extraParts = {} }) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    `<Types xmlns="${CONTENT_TYPES_NS}">
      <Default Extension="rels" ContentType="${RELS_CONTENT_TYPE}"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="${MAIN_CONTENT_TYPE}"/>
      ${stylesXml ? '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' : ''}
      ${numberingXml ? '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' : ''}
    </Types>`
  );
  zip.file('_rels/.rels', relationships([
    { id: 'rIdOffice', type: `${OFFICE_REL_NS}/officeDocument`, target: 'word/document.xml' }
  ]));
  const documentRelationships = [];
  if (stylesXml) documentRelationships.push({ id: 'rIdStyles', type: `${OFFICE_REL_NS}/styles`, target: 'styles.xml' });
  if (numberingXml) documentRelationships.push({ id: 'rIdNumbering', type: `${OFFICE_REL_NS}/numbering`, target: 'numbering.xml' });
  documentRelationships.push({ id: 'rIdExternal', type: `${OFFICE_REL_NS}/hyperlink`, target: 'https://example.invalid/reference', external: true });
  zip.file('word/_rels/document.xml.rels', relationships(documentRelationships));
  zip.file('word/document.xml', documentXml);
  if (stylesXml) zip.file('word/styles.xml', stylesXml);
  if (numberingXml) zip.file('word/numbering.xml', numberingXml);
  for (const [name, value] of Object.entries(extraParts)) zip.file(name, value);
  return JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
}

const MINIMAL_DOCUMENT = `<?xml version="1.0"?>
<w:document xmlns:w="${WORD_NS}" xmlns:r="${OFFICE_REL_NS}">
  <w:body><w:p><w:r><w:t>Hello from Pages</w:t></w:r></w:p><w:sectPr/></w:body>
</w:document>`;

test('WordprocessingML reader produces a versioned document model with ordered paragraphs and runs', async () => {
  const zip = await makeWordPackage({ documentXml: MINIMAL_DOCUMENT });
  const model = await readWordprocessingDocument(zip);

  assert.equal(model.schemaVersion, 1);
  assert.equal(model.mainDocumentPart, 'word/document.xml');
  assert.equal(model.body.blocks.length, 1);
  assert.equal(model.body.blocks[0].kind, 'paragraph');
  assert.equal(model.body.blocks[0].runs[0].text, 'Hello from Pages');
  assert.equal(model.body.blocks[0].plainText, 'Hello from Pages');
});

test('WordprocessingML reader maps paragraph and character formatting without flattening the run structure', async () => {
  const documentXml = `<w:document xmlns:w="${WORD_NS}"><w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/><w:jc w:val="center"/><w:ind w:left="720" w:firstLine="360"/><w:spacing w:before="120" w:after="240" w:line="360"/></w:pPr>
      <w:r><w:rPr><w:b/><w:i/><w:color w:val="7030A0"/><w:rFonts w:ascii="Aptos"/><w:sz w:val="28"/></w:rPr><w:t>Title</w:t></w:r>
      <w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t xml:space="preserve"> with space</w:t></w:r>
    </w:p><w:sectPr/>
  </w:body></w:document>`;
  const zip = await makeWordPackage({ documentXml });
  const model = await readWordprocessingDocument(zip);
  const paragraph = model.body.blocks[0];

  assert.equal(paragraph.paragraphProperties.styleId, 'Heading1');
  assert.equal(paragraph.paragraphProperties.alignment, 'center');
  assert.deepEqual(paragraph.paragraphProperties.indentation, { left: 720, firstLine: 360 });
  assert.equal(paragraph.paragraphProperties.spacing.after, 240);
  assert.equal(paragraph.runs.length, 2);
  assert.equal(paragraph.runs[0].properties.bold, true);
  assert.equal(paragraph.runs[0].properties.italic, true);
  assert.equal(paragraph.runs[0].properties.color, '7030A0');
  assert.equal(paragraph.runs[0].properties.fonts.ascii, 'Aptos');
  assert.equal(paragraph.runs[0].properties.fontSizeHalfPoints, 28);
  assert.equal(paragraph.runs[1].properties.underline, 'single');
  assert.equal(paragraph.runs[1].items[0].preserveSpace, true);
});

test('WordprocessingML reader resolves style definitions and numbering levels through package relationships', async () => {
  const stylesXml = `<w:styles xmlns:w="${WORD_NS}">
    <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/></w:rPr></w:style>
  </w:styles>`;
  const numberingXml = `<w:numbering xmlns:w="${WORD_NS}">
    <w:abstractNum w:abstractNumId="7"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>
    <w:num w:numId="3"><w:abstractNumId w:val="7"/></w:num>
  </w:numbering>`;
  const documentXml = `<w:document xmlns:w="${WORD_NS}"><w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="3"/></w:numPr></w:pPr><w:r><w:t>Item</w:t></w:r></w:p>
  </w:body></w:document>`;
  const zip = await makeWordPackage({ documentXml, stylesXml, numberingXml });
  const model = await readWordprocessingDocument(zip);
  const paragraph = model.body.blocks[0];

  assert.equal(model.styles.length, 1);
  assert.equal(model.styles[0].styleId, 'Heading1');
  assert.equal(model.styles[0].name, 'heading 1');
  assert.equal(paragraph.paragraphProperties.numbering.numId, 3);
  assert.equal(paragraph.paragraphProperties.numbering.level, 0);
  assert.equal(model.numbering.abstractNumbers[0].levels[0].format, 'decimal');
  assert.equal(model.numbering.abstractNumbers[0].levels[0].text, '%1.');
  assert.equal(model.numbering.instances[0].abstractNumId, 7);
});

test('WordprocessingML reader preserves paragraph and table order when element names repeat', async () => {
  const documentXml = '<w:document xmlns:w="' + WORD_NS + '"><w:body>' +
    '<w:p><w:r><w:t>Before table</w:t></w:r></w:p>' +
    '<w:tbl><w:tblGrid><w:gridCol w:w="2400"/></w:tblGrid>' +
      '<w:tr><w:tc><w:p><w:r><w:t>Inside table</w:t></w:r></w:p></w:tc></w:tr>' +
    '</w:tbl>' +
    '<w:p><w:r><w:t>After table</w:t></w:r></w:p>' +
    '<w:sectPr/>' +
    '</w:body></w:document>';
  const zip = await makeWordPackage({ documentXml });
  const model = await readWordprocessingDocument(zip);
  assert.deepEqual(model.body.blocks.map(block => block.kind), ['paragraph', 'table', 'paragraph']);
  assert.deepEqual(model.body.blocks.map(block =>
    block.kind === 'paragraph' ? block.plainText : block.rows[0].cells[0].blocks[0].plainText
  ), ['Before table', 'Inside table', 'After table']);
});

test('WordprocessingML reader builds table row and cell structure and marks unsupported drawings', async () => {
  const documentXml = `<w:document xmlns:w="${WORD_NS}" xmlns:r="${OFFICE_REL_NS}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>
    <w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/></w:tblPr><w:tblGrid><w:gridCol w:w="2400"/><w:gridCol w:w="3600"/></w:tblGrid>
      <w:tr><w:tc><w:p><w:r><w:t>A1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B1</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>A2</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:drawing><wp:inline/></w:drawing></w:r></w:p></w:tc></w:tr>
    </w:tbl>
  </w:body></w:document>`;
  const zip = await makeWordPackage({ documentXml });
  const model = await readWordprocessingDocument(zip);
  const table = model.body.blocks[0];

  assert.equal(table.kind, 'table');
  assert.equal(table.properties.styleId, 'TableGrid');
  assert.equal(table.gridWidths.length, 2);
  assert.equal(table.rows.length, 2);
  assert.deepEqual(table.rows[0].cells.map(cell => cell.blocks[0].plainText), ['A1', 'B1']);
  assert.ok(table.rows[1].cells[1].blocks[0].runs.some(run => run.items.some(item => item.kind === 'unsupported-object' && item.element === 'drawing')));
});

test('WordprocessingML reader records section page settings, columns and header/footer references', async () => {
  const documentXml = `<w:document xmlns:w="${WORD_NS}" xmlns:r="${OFFICE_REL_NS}"><w:body>
    <w:p><w:r><w:t>Body</w:t></w:r></w:p>
    <w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/>
      <w:pgSz w:w="11906" w:h="16838" w:orient="portrait"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
      <w:cols w:num="2" w:space="720"/><w:titlePg/><w:type w:val="nextPage"/>
    </w:sectPr>
  </w:body></w:document>`;
  const zip = await makeWordPackage({ documentXml });
  const model = await readWordprocessingDocument(zip);
  const section = model.body.sections[0];

  assert.equal(section.pageSize.widthTwips, 11906);
  assert.equal(section.pageSize.heightTwips, 16838);
  assert.equal(section.pageSize.orientation, 'portrait');
  assert.equal(section.margins.topTwips, 1440);
  assert.equal(section.columns.count, 2);
  assert.equal(section.titlePage, true);
  assert.equal(section.breakType, 'nextPage');
  assert.equal(section.headers[0].relationshipId, 'rIdHeader');
  assert.equal(section.footers[0].relationshipId, 'rIdFooter');
});

test('WordprocessingML reader retains hyperlink targets as relationship IDs and keeps external targets inert', async () => {
  const documentXml = `<w:document xmlns:w="${WORD_NS}" xmlns:r="${OFFICE_REL_NS}"><w:body>
    <w:p><w:hyperlink r:id="rIdExternal"><w:r><w:t>Visit reference</w:t></w:r></w:hyperlink></w:p>
  </w:body></w:document>`;
  const zip = await makeWordPackage({ documentXml });
  const model = await readWordprocessingDocument(zip);

  assert.equal(model.body.blocks[0].hyperlinks[0].relationshipId, 'rIdExternal');
  assert.equal(model.relationships.find(item => item.id === 'rIdExternal').targetMode, 'External');
  assert.equal(model.relationships.find(item => item.id === 'rIdExternal').targetPart, null);
});

test('WordprocessingML reader preserves mixed run, tab and hyperlink order within a paragraph', async () => {
  const documentXml = '<w:document xmlns:w="' + WORD_NS + '" xmlns:r="' + OFFICE_REL_NS + '"><w:body>' +
    '<w:p>' +
      '<w:r><w:t>Before </w:t><w:tab/><w:t>after</w:t></w:r>' +
      '<w:hyperlink r:id="rIdExternal"><w:r><w:t>link</w:t></w:r></w:hyperlink>' +
      '<w:r><w:t> tail</w:t></w:r>' +
    '</w:p>' +
    '</w:body></w:document>';
  const zip = await makeWordPackage({ documentXml });
  const model = await readWordprocessingDocument(zip);
  const paragraph = model.body.blocks[0];

  assert.deepEqual(paragraph.inlines.map(inline => inline.kind), ['run', 'hyperlink', 'run']);
  assert.deepEqual(paragraph.runs.map(run => run.text), ['Before \\tafter', 'link', ' tail']);
  assert.deepEqual(paragraph.runs[0].items.map(item => item.kind), ['text', 'tab', 'text']);
  assert.equal(paragraph.plainText, 'Before \\tafterlink tail');
});

test('WordprocessingML reader marks revision and field elements instead of silently flattening them', async () => {
  const documentXml = `<w:document xmlns:w="${WORD_NS}"><w:body>
    <w:p><w:ins w:id="1"><w:r><w:t>Added</w:t></w:r></w:ins><w:del w:id="2"><w:r><w:delText>Removed</w:delText></w:r></w:del>
      <w:r><w:fldChar w:fldCharType="begin"/><w:instrText> PAGE </w:instrText><w:fldChar w:fldCharType="end"/></w:r>
    </w:p>
  </w:body></w:document>`;
  const zip = await makeWordPackage({ documentXml });
  const model = await readWordprocessingDocument(zip);
  const paragraph = model.body.blocks[0];
  const items = paragraph.runs.flatMap(run => run.items);

  assert.ok(paragraph.inlines.some(inline => inline.kind === 'revision' && inline.revisionType === 'insert'));
  assert.ok(paragraph.inlines.some(inline => inline.kind === 'revision' && inline.revisionType === 'delete'));
  assert.ok(items.some(item => item.kind === 'field-instruction' && item.text.trim() === 'PAGE'));
  assert.ok(items.some(item => item.kind === 'field-control' && item.fieldType === 'begin'));
});

test('WordprocessingML reader accepts the Strict ISO 29500 namespace and records conformance', async () => {
  const strictNamespace = 'http://purl.oclc.org/ooxml/wordprocessingml/main';
  const strictOfficeRel = 'http://purl.oclc.org/ooxml/relationships/officeDocument';
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<Types xmlns="${CONTENT_TYPES_NS}">
    <Default Extension="rels" ContentType="${RELS_CONTENT_TYPE}"/>
    <Override PartName="/custom/main.xml" ContentType="${MAIN_CONTENT_TYPE}"/>
  </Types>`);
  zip.file('_rels/.rels', relationships([
    { id: 'rIdOffice', type: strictOfficeRel, target: 'custom/main.xml' }
  ]));
  zip.file('custom/main.xml', `<w:document xmlns:w="${strictNamespace}"><w:body><w:p><w:r><w:t>Strict document</w:t></w:r></w:p></w:body></w:document>`);
  const loaded = await JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
  const model = await readWordprocessingDocument(loaded);

  assert.equal(model.conformance, 'strict');
  assert.equal(model.mainDocumentPart, 'custom/main.xml');
  assert.equal(model.body.blocks[0].plainText, 'Strict document');
});

test('WordprocessingML XML reader rejects excessive nesting before parser traversal', () => {
  const nested = '<w:customXml>'.repeat(70) + '</w:customXml>'.repeat(70);
  assert.throws(() => assertXmlDepth(nested, 'document'), /safe nesting limit/i);
});

test('WordprocessingML model validation rejects malformed source references and excessive depth', async () => {
  const valid = {
    schemaVersion: 1,
    conformance: 'transitional',
    mainDocumentPart: 'word/document.xml',
    body: { blocks: [], sections: [], finalSection: null, plainText: '' },
    styles: [],
    numbering: { abstractNumbers: [], instances: [] },
    relationships: []
  };
  const { validateWordprocessingModel } = require('../src/docx-wordprocessing-model');
  assert.equal(validateWordprocessingModel(valid), valid);
  assert.throws(() => validateWordprocessingModel({ ...valid, mainDocumentPart: '../outside.xml' }), /unsupported or incomplete structure/i);
  let deeplyNested = { value: true };
  for (let i = 0; i < 70; i++) deeplyNested = { child: deeplyNested };
  assert.throws(() => validateWordprocessingModel({ ...valid, body: { ...valid.body, blocks: [deeplyNested] } }), /nesting or node-count limit/i);
});

test('WordprocessingML reader rejects oversized document XML before parsing', async () => {
  const zip = await makeWordPackage({
    documentXml: `<w:document xmlns:w="${WORD_NS}"><w:body>${'x'.repeat(MAX_WORDPROCESSING_DOCUMENT_XML_BYTES + 1)}</w:body></w:document>`
  });
  await assert.rejects(readWordprocessingDocument(zip), /document XML exceeds the safe inspection limit/i);
});


test('DOCX import sends the structured source model to local retention without returning it to the renderer', async () => {
  const zip = await makeWordPackage({ documentXml: MINIMAL_DOCUMENT });
  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-model-import-'));
  const filePath = path.join(directory, 'source.docx');
  const sourceId = 'a'.repeat(64);
  let savedModel = null;
  try {
    await fs.writeFile(filePath, bytes);
    const imported = await openOfficeFile(filePath, {
      retainDocxPackage: async value => {
        assert.deepEqual(value, bytes);
        return sourceId;
      },
      retainDocxModel: async (id, model) => {
        assert.equal(id, sourceId);
        savedModel = model;
      }
    });

    assert.equal(imported.docxSourceId, sourceId);
    assert.equal(imported.docxSourceModel, undefined);
    assert.equal(savedModel.schemaVersion, 1);
    assert.equal(savedModel.body.blocks[0].plainText, 'Hello from Pages');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


async function makeAlternateMainPartPackage({ strict = false } = {}) {
  const zip = new JSZip();
  const wordNamespace = strict
    ? 'http://purl.oclc.org/ooxml/wordprocessingml/main'
    : WORD_NS;
  const officeDocumentRelationship = strict
    ? 'http://purl.oclc.org/ooxml/relationships/officeDocument'
    : 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument';
  zip.file('[Content_Types].xml', `<Types xmlns="${CONTENT_TYPES_NS}">
    <Default Extension="rels" ContentType="${RELS_CONTENT_TYPE}"/>
    <Override PartName="/custom/main.xml" ContentType="${MAIN_CONTENT_TYPE}"/>
  </Types>`);
  zip.file('_rels/.rels', relationships([
    { id: 'rIdOffice', type: officeDocumentRelationship, target: 'custom/main.xml' }
  ]));
  zip.file('custom/main.xml', `<w:document xmlns:w="${wordNamespace}"><w:body><w:p><w:r><w:t>Alternate main part</w:t></w:r></w:p></w:body></w:document>`);
  return zip;
}

test('DOCX import previews a non-standard main document part without assuming word/document.xml', async () => {
  const zip = await makeAlternateMainPartPackage();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-custom-docx-part-'));
  const filePath = path.join(directory, 'alternate.docx');
  try {
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    const imported = await openOfficeFile(filePath);
    assert.equal(imported.kind, 'pages');
    assert.match(imported.html, /Alternate main part/);
    assert.match(imported.importWarnings.join(' '), /non-standard main document part/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('DOCX import previews Strict OOXML without silently treating it as Transitional', async () => {
  const zip = await makeAlternateMainPartPackage({ strict: true });
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-strict-docx-'));
  const filePath = path.join(directory, 'strict.docx');
  try {
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    const imported = await openOfficeFile(filePath);
    assert.equal(imported.kind, 'pages');
    assert.match(imported.html, /Alternate main part/);
    assert.match(imported.importWarnings.join(' '), /Strict OOXML/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
