'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { applyDocxTextTransaction } = require('../src/docx-text-transaction');

const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const STRICT_WORD_NS = 'http://purl.oclc.org/ooxml/wordprocessingml/main';
const OFFICE_REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const STRICT_OFFICE_REL_NS = 'http://purl.oclc.org/ooxml/relationships';
const MAIN_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const RELS_CONTENT_TYPE = 'application/vnd.openxmlformats-package.relationships+xml';

function relationshipXml(items) {
  return `<Relationships xmlns="${RELATIONSHIPS_NS}">${items.map(item =>
    `<Relationship Id="${item.id}" Type="${item.type}" Target="${item.target}"/>`
  ).join('')}</Relationships>`;
}

async function makePackage({ documentXml, strict = false, extras = {} }) {
  const zip = new JSZip();
  const officeRelationship = strict ? STRICT_OFFICE_REL_NS : OFFICE_REL_NS;
  const wordNamespace = strict ? STRICT_WORD_NS : WORD_NS;
  zip.file('[Content_Types].xml', `<Types xmlns="${CONTENT_TYPES_NS}">
    <Default Extension="rels" ContentType="${RELS_CONTENT_TYPE}"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Default Extension="bin" ContentType="application/octet-stream"/>
    <Override PartName="/word/document.xml" ContentType="${MAIN_CONTENT_TYPE}"/>
    <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  </Types>`);
  zip.file('_rels/.rels', relationshipXml([
    { id: 'rIdOffice', type: `${officeRelationship}/officeDocument`, target: 'word/document.xml' }
  ]));
  zip.file('word/_rels/document.xml.rels', relationshipXml([
    { id: 'rIdStyles', type: `${officeRelationship}/styles`, target: 'styles.xml' }
  ]));
  zip.file('word/document.xml', documentXml(wordNamespace));
  zip.file('word/styles.xml', `<w:styles xmlns:w="${wordNamespace}"><w:style w:type="paragraph" w:styleId="Normal"/></w:styles>`);
  for (const [name, value] of Object.entries(extras)) zip.file(name, value);
  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  return { bytes, zip: await JSZip.loadAsync(bytes) };
}

const simpleDocument = namespace => `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="${namespace}"><w:body>
  <w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr>
    <w:r><w:rPr><w:b/></w:rPr><w:t>Hello</w:t></w:r>
    <w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve"> world</w:t></w:r>
  </w:p>
  <w:p><w:r><w:t>Second paragraph</w:t></w:r></w:p>
  <w:sectPr/>
</w:body></w:document>`;

async function readPackagePart(bytes, name) {
  const zip = await JSZip.loadAsync(bytes);
  const entry = zip.file(name);
  return entry ? entry.async('nodebuffer') : null;
}

test('DOCX text transaction edits one existing run and preserves every other package part', async () => {
  const { bytes } = await makePackage({
    documentXml: simpleDocument,
    extras: {
      'customXml/item1.xml': '<customXml><opaque>Keep this exactly</opaque></customXml>',
      'word/media/picture.bin': Buffer.from([0, 1, 2, 3, 254, 255]),
      'docProps/custom.xml': '<properties><property name="Local"/></properties>'
    }
  });
  const originalBytes = Buffer.from(bytes);
  const before = await JSZip.loadAsync(bytes);
  const expectedParts = new Map();
  for (const [name, entry] of Object.entries(before.files)) {
    if (!entry.dir && name !== 'word/document.xml') expectedParts.set(name, await entry.async('nodebuffer'));
  }

  const result = await applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Hello', text: 'Updated' }]
  });

  assert.equal(result.changedRunCount, 1);
  assert.equal(result.changedParagraphCount, 1);
  assert.equal(result.preservedPartCount, expectedParts.size);
  const updatedXml = String(await readPackagePart(result.buffer, 'word/document.xml'));
  assert.match(updatedXml, /<w:b\s*\/>/);
  assert.match(updatedXml, /<w:t>Updated<\/w:t>/);
  assert.match(updatedXml, /<w:i\s*\/>/);
  assert.match(updatedXml, /<w:t xml:space="preserve"> world<\/w:t>/);

  for (const [name, originalBytes] of expectedParts) {
    assert.deepEqual(await readPackagePart(result.buffer, name), originalBytes, name);
  }
  assert.deepEqual(bytes, originalBytes);
});

test('DOCX text transaction can update multiple existing runs while retaining their independent formatting', async () => {
  const { bytes } = await makePackage({ documentXml: simpleDocument });
  const result = await applyDocxTextTransaction(bytes, {
    edits: [
      { paragraphIndex: 0, runIndex: 0, expectedText: 'Hello', text: 'Goodbye' },
      { paragraphIndex: 0, runIndex: 1, expectedText: ' world', text: ' everyone' },
      { paragraphIndex: 1, runIndex: 0, expectedText: 'Second paragraph', text: 'Another paragraph' }
    ]
  });

  const xml = String(await readPackagePart(result.buffer, 'word/document.xml'));
  assert.match(xml, /<w:b\s*\/>/);
  assert.match(xml, /<w:i\s*\/>/);
  assert.match(xml, /<w:t xml:space="preserve"> everyone<\/w:t>/);
  assert.match(xml, /<w:t>Another paragraph<\/w:t>/);
  assert.equal(result.changedRunCount, 3);
  assert.equal(result.changedParagraphCount, 2);
});

test('DOCX text transaction XML-escapes replacement text and adds xml:space preserve for boundary whitespace', async () => {
  const { bytes } = await makePackage({ documentXml: simpleDocument });
  const result = await applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Hello', text: ' New & improved <text> ' }]
  });
  const xml = String(await readPackagePart(result.buffer, 'word/document.xml'));

  assert.match(xml, /<w:t xml:space="preserve"> New &amp; improved &lt;text&gt; <\/w:t>/);
});

test('DOCX text transaction rejects stale expected text rather than overwriting another edit', async () => {
  const { bytes } = await makePackage({ documentXml: simpleDocument });
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Old version', text: 'New version' }]
  }), /changed since the edit transaction was prepared/i);
});

test('DOCX text transaction rejects edits that target hyperlinks, revisions or mixed-content runs', async () => {
  const unsupported = namespace => `<w:document xmlns:w="${namespace}" xmlns:r="${OFFICE_REL_NS}"><w:body>
    <w:p><w:hyperlink r:id="rIdLink"><w:r><w:t>Linked text</w:t></w:r></w:hyperlink></w:p>
    <w:p><w:ins w:id="1"><w:r><w:t>Tracked text</w:t></w:r></w:ins></w:p>
    <w:p><w:r><w:t>Text</w:t><w:tab/></w:r></w:p>
    <w:sectPr/>
  </w:body></w:document>`;
  const { bytes } = await makePackage({ documentXml: unsupported });
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Linked text', text: 'Change' }]
  }), /supported direct paragraph run/i);
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 1, runIndex: 0, expectedText: 'Tracked text', text: 'Change' }]
  }), /supported direct paragraph run/i);
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 2, runIndex: 0, expectedText: 'Text', text: 'Change' }]
  }), /contains unsupported inline elements/i);
});

test('DOCX text transaction supports Strict OOXML and resolves the main document through package relationships', async () => {
  const { bytes } = await makePackage({ strict: true, documentXml: simpleDocument });
  const result = await applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 1, runIndex: 0, expectedText: 'Second paragraph', text: 'Strict edit' }]
  });

  const xml = String(await readPackagePart(result.buffer, 'word/document.xml'));
  assert.match(xml, /<w:t>Strict edit<\/w:t>/);
  assert.equal(result.conformance, 'strict');
});

test('DOCX text transaction rejects malformed operations, duplicate targets and invalid XML characters', async () => {
  const { bytes } = await makePackage({ documentXml: simpleDocument });
  await assert.rejects(applyDocxTextTransaction(bytes, { edits: [] }), /at least one text edit/i);
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [
      { paragraphIndex: 0, runIndex: 0, expectedText: 'Hello', text: 'First' },
      { paragraphIndex: 0, runIndex: 0, expectedText: 'Hello', text: 'Second' }
    ]
  }), /duplicate run edit target/i);
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Hello', text: 'Bad\u0001text' }]
  }), /not valid XML text/i);
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 99, runIndex: 0, expectedText: '', text: 'Out of range' }]
  }), /paragraph index is out of range/i);
});


test('DOCX text transaction can populate an existing empty text node without adding a run', async () => {
  const emptyDocument = namespace => `<w:document xmlns:w="${namespace}"><w:body>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t/></w:r></w:p><w:sectPr/>
  </w:body></w:document>`;
  const { bytes } = await makePackage({ documentXml: emptyDocument });
  const result = await applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: '', text: 'First text' }]
  });
  const xml = String(await readPackagePart(result.buffer, 'word/document.xml'));

  assert.match(xml, /<w:rPr><w:b\s*\/><\/w:rPr><w:t>First text<\/w:t>/);
});

test('DOCX text transaction coalesces multiple text nodes in the same run without changing its properties', async () => {
  const splitDocument = namespace => `<w:document xmlns:w="${namespace}"><w:body>
    <w:p><w:r><w:rPr><w:i/></w:rPr><w:t>Split </w:t><w:t>text</w:t></w:r></w:p>
    <w:sectPr/>
  </w:body></w:document>`;
  const { bytes } = await makePackage({ documentXml: splitDocument });
  const result = await applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Split text', text: 'Combined' }]
  });
  const xml = String(await readPackagePart(result.buffer, 'word/document.xml'));

  assert.match(xml, /<w:rPr><w:i\s*\/><\/w:rPr><w:t>Combined<\/w:t><w:t><\/w:t>/);
});

test('DOCX text transaction rejects tabs and line breaks that require Word structural elements', async () => {
  const { bytes } = await makePackage({ documentXml: simpleDocument });
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Hello', text: 'Line one\nLine two' }]
  }), /tabs and line breaks require structural editing/i);
  await assert.rejects(applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Hello', text: 'First\tSecond' }]
  }), /tabs and line breaks require structural editing/i);
});


test('DOCX text transaction resolves Word namespace aliases and a non-standard main document part', async () => {
  const alternatePath = 'alternate/main.xml';
  const xml = `<?xml version="1.0"?>
  <doc:document xmlns:doc="${WORD_NS}" xmlns:body="${WORD_NS}" xmlns:para="${WORD_NS}" xmlns:run="${WORD_NS}">
    <body:body><para:p><run:r><run:t>Aliased namespace</run:t></run:r></para:p><body:sectPr/></body:body>
  </doc:document>`;
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<Types xmlns="${CONTENT_TYPES_NS}">
    <Default Extension="rels" ContentType="${RELS_CONTENT_TYPE}"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/${alternatePath}" ContentType="${MAIN_CONTENT_TYPE}"/>
  </Types>`);
  zip.file('_rels/.rels', relationshipXml([
    { id: 'rIdOffice', type: `${OFFICE_REL_NS}/officeDocument`, target: alternatePath }
  ]));
  zip.file(alternatePath, xml);
  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  const result = await applyDocxTextTransaction(bytes, {
    edits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Aliased namespace', text: 'Namespace-aware edit' }]
  });
  const output = String(await readPackagePart(result.buffer, alternatePath));

  assert.equal(result.mainDocumentPart, alternatePath);
  assert.match(output, /<run:t>Namespace-aware edit<\/run:t>/);
});


test('DOCX text transaction safely edits text inside a table cell without flattening table structure', async () => {
  const tableDocument = namespace =>
    '<w:document xmlns:w="' + namespace + '"><w:body>' +
    '<w:tbl>' +
      '<w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblLayout w:type="fixed"/></w:tblPr>' +
      '<w:tblGrid><w:gridCol w:w="2400"/><w:gridCol w:w="3600"/></w:tblGrid>' +
      '<w:tr><w:trPr><w:cantSplit/></w:trPr>' +
        '<w:tc>' +
          '<w:tcPr><w:tcW w:w="2400" w:type="dxa"/><w:shd w:fill="FFFF00"/></w:tcPr>' +
          '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Editable cell</w:t></w:r></w:p>' +
        '</w:tc>' +
        '<w:tc>' +
          '<w:tcPr><w:tcW w:w="3600" w:type="dxa"/></w:tcPr>' +
          '<w:p><w:r><w:t>Keep this cell</w:t></w:r></w:p>' +
        '</w:tc>' +
      '</w:tr>' +
    '</w:tbl>' +
    '<w:sectPr/>' +
    '</w:body></w:document>';
  const customPart = '<fixture><opaque>Keep alongside table edits</opaque></fixture>';
  const { bytes } = await makePackage({
    documentXml: tableDocument,
    extras: { 'customXml/item1.xml': customPart }
  });

  const result = await applyDocxTextTransaction(bytes, {
    edits: [{
      paragraphIndex: 0,
      runIndex: 0,
      expectedText: 'Editable cell',
      text: 'Updated & checked'
    }]
  });

  const outputXml = String(await readPackagePart(result.buffer, 'word/document.xml'));
  assert.equal(result.changedRunCount, 1);
  assert.equal(result.changedParagraphCount, 1);
  assert.match(outputXml, /<w:tblStyle w:val="TableGrid"\s*\/>/);
  assert.match(outputXml, /<w:tblLayout w:type="fixed"\s*\/>/);
  assert.match(outputXml, /<w:gridCol w:w="2400"\s*\/>/);
  assert.match(outputXml, /<w:cantSplit\s*\/>/);
  assert.match(outputXml, /<w:shd w:fill="FFFF00"\s*\/>/);
  assert.match(outputXml, /<w:t>Updated &amp; checked<\/w:t>/);
  assert.match(outputXml, /<w:t>Keep this cell<\/w:t>/);
  assert.deepEqual(await readPackagePart(result.buffer, 'customXml/item1.xml'), Buffer.from(customPart));
});
