'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { inspectDocxPackage, MAX_INSPECTED_DOCUMENT_XML_BYTES } = require('../src/docx-package-inspection');

const MINIMAL_DOCUMENT = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body><w:p><w:r><w:t>Hello Pages</w:t></w:r></w:p><w:sectPr/></w:body>
</w:document>`;

async function makePackage({ documentXml = MINIMAL_DOCUMENT, parts = {}, relationships = {} } = {}) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file('word/document.xml', documentXml);
  for (const [name, content] of Object.entries(parts)) zip.file(name, content);
  for (const [name, content] of Object.entries(relationships)) zip.file(name, content);
  return JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
}

function warningCodes(report) {
  return report.warnings.map(item => item.code);
}

test('simple DOCX packages produce an empty loss warning list', async () => {
  const report = await inspectDocxPackage(await makePackage());
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.partCount, 2);
  assert.deepEqual(report.warnings, []);
});

test('inspection identifies tracked changes and comment markup', async () => {
  const documentXml = MINIMAL_DOCUMENT.replace(
    '<w:p><w:r><w:t>Hello Pages</w:t></w:r></w:p>',
    '<w:p><w:commentRangeStart w:id="0"/><w:ins w:id="1" w:author="Reviewer"><w:r><w:t>Changed</w:t></w:r></w:ins><w:del w:id="2"><w:r><w:delText>old</w:delText></w:r></w:del><w:commentRangeEnd w:id="0"/></w:p>'
  );
  const report = await inspectDocxPackage(await makePackage({
    documentXml,
    parts: { 'word/comments.xml': '<w:comments xmlns:w="urn:w"><w:comment w:id="0"/></w:comments>' }
  }));
  assert.ok(warningCodes(report).includes('tracked-changes'));
  assert.ok(warningCodes(report).includes('comments'));
});

test('inspection identifies notes, headers, footers and field instructions', async () => {
  const documentXml = MINIMAL_DOCUMENT.replace(
    '<w:p><w:r><w:t>Hello Pages</w:t></w:r></w:p>',
    '<w:p><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple><w:r><w:instrText> REF heading </w:instrText></w:r></w:p>'
  );
  const report = await inspectDocxPackage(await makePackage({
    documentXml,
    parts: {
      'word/footnotes.xml': '<w:footnotes xmlns:w="urn:w"><w:footnote w:id="1"><w:p/></w:footnote></w:footnotes>',
      'word/endnotes.xml': '<w:endnotes xmlns:w="urn:w"><w:endnote w:id="1"><w:p/></w:endnote></w:endnotes>',
      'word/header1.xml': '<w:hdr xmlns:w="urn:w"><w:p/></w:hdr>',
      'word/footer1.xml': '<w:ftr xmlns:w="urn:w"><w:p/></w:ftr>'
    }
  }));
  for (const code of ['footnotes', 'endnotes', 'headers-footers', 'fields']) {
    assert.ok(warningCodes(report).includes(code), code);
  }
});

test('inspection identifies Word tables, list numbering, hyperlinks and page layout', async () => {
  const documentXml = MINIMAL_DOCUMENT.replace(
    '<w:p><w:r><w:t>Hello Pages</w:t></w:r></w:p>',
    '<w:p><w:hyperlink r:id="rId7"><w:r><w:t>Link</w:t></w:r></w:hyperlink><w:bookmarkStart w:id="1" w:name="target"/></w:p><w:tbl><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl><w:sectPr><w:pgSz w:orient="landscape"/></w:sectPr>'
  );
  const report = await inspectDocxPackage(await makePackage({
    documentXml,
    parts: {
      'word/numbering.xml': '<w:numbering xmlns:w="urn:w"><w:num w:numId="1"/></w:numbering>',
      'word/fonts/font1.odttf': Buffer.from([1, 2, 3])
    }
  }));
  for (const code of ['tables', 'numbering', 'links-bookmarks', 'page-layout', 'embedded-fonts']) {
    assert.ok(warningCodes(report).includes(code), code);
  }
});

test('inspection identifies media, drawings, charts, diagrams and embedded objects', async () => {
  const documentXml = MINIMAL_DOCUMENT.replace(
    '<w:p><w:r><w:t>Hello Pages</w:t></w:r></w:p>',
    '<w:p><w:r><w:drawing><wp:inline/></w:drawing></w:r><w:pict/></w:p>'
  );
  const report = await inspectDocxPackage(await makePackage({
    documentXml,
    parts: {
      'word/media/image1.png': Buffer.from([137, 80, 78, 71]),
      'word/charts/chart1.xml': '<c:chartSpace/>',
      'word/diagrams/data1.xml': '<dgm:dataModel/>',
      'word/embeddings/oleObject1.bin': Buffer.from([1, 2, 3])
    }
  }));
  for (const code of ['pictures', 'charts', 'diagrams', 'embedded-objects']) {
    assert.ok(warningCodes(report).includes(code), code);
  }
});

test('inspection identifies macros, ActiveX and digital signatures without executing them', async () => {
  const report = await inspectDocxPackage(await makePackage({
    parts: {
      'word/vbaProject.bin': Buffer.from([0, 1, 2]),
      'word/activeX/activeX1.bin': Buffer.from([3, 4, 5]),
      '_xmlsignatures/sig1.xml': '<Signature/>'
    }
  }));
  for (const code of ['macros', 'activex', 'digital-signatures']) {
    assert.ok(warningCodes(report).includes(code), code);
  }
});

test('external relationships are reported without exposing or fetching their target', async () => {
  const externalTarget = 'https://example.invalid/private-document-image.png';
  const report = await inspectDocxPackage(await makePackage({
    relationships: {
      'word/_rels/document.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="image" Target="${externalTarget}" TargetMode="External"/></Relationships>`
    }
  }));
  assert.ok(warningCodes(report).includes('external-relationships'));
  assert.equal(JSON.stringify(report).includes(externalTarget), false);
});

test('document XML with unknown size metadata is not loaded for feature inspection', async () => {
  const zip = await makePackage();
  zip.files['word/document.xml']._data.uncompressedSize = undefined;
  const report = await inspectDocxPackage(zip);
  assert.ok(warningCodes(report).includes('document-xml-not-inspected'));
});

test('comments are still reported when the main document XML is too large to inspect', async () => {
  const zip = await makePackage({
    documentXml: `<w:document>${'x'.repeat(MAX_INSPECTED_DOCUMENT_XML_BYTES + 1)}</w:document>`,
    parts: { 'word/comments.xml': '<w:comments xmlns:w="urn:w"><w:comment w:id="0"/></w:comments>' }
  });
  const report = await inspectDocxPackage(zip);
  assert.ok(warningCodes(report).includes('document-xml-not-inspected'));
  assert.ok(warningCodes(report).includes('comments'));
});

test('oversized document XML is not loaded for feature inspection', async () => {
  const zip = await makePackage({ documentXml: `<w:document>${'x'.repeat(MAX_INSPECTED_DOCUMENT_XML_BYTES + 1)}</w:document>` });
  const report = await inspectDocxPackage(zip);
  assert.ok(warningCodes(report).includes('document-xml-not-inspected'));
  assert.ok(report.lossReport.findings.some(item => item.code === 'document-xml-not-inspected'));
  assert.equal(report.warnings.some(item => /incomplete/i.test(item.message)), true);
});


test('DOCX import exposes clear warnings for features outside current conversion fidelity', async () => {
  const { openOfficeFile, exportOfficeFile } = require('../src/file-service');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-warning-'));
  const filePath = path.join(directory, 'with-header.docx');
  try {
    await exportOfficeFile({
      kind: 'pages',
      title: 'Header warning',
      blocks: [{ type: 'paragraph', text: 'Main document text' }]
    }, filePath);
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    archive.file('word/header1.xml', '<w:hdr xmlns:w="urn:w"><w:p><w:r><w:t>Header</w:t></w:r></w:p></w:hdr>');
    await fs.writeFile(filePath, await archive.generateAsync({ type: 'nodebuffer' }));
    const imported = await openOfficeFile(filePath);
    assert.equal(imported.kind, 'pages');
    assert.ok(Array.isArray(imported.importWarnings));
    assert.ok(imported.importWarnings.some(message => /headers or footers/i.test(message)));
    assert.match(imported.html, /Main document text/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('package-level relationships are included in external-link inspection', async () => {
  const report = await inspectDocxPackage(await makePackage({
    relationships: {
      '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="external" Target="https://example.invalid/resource" TargetMode="External"/></Relationships>'
    }
  }));
  assert.ok(warningCodes(report).includes('external-relationships'));
});


test('inspection returns a structured loss report with stable finding fields and affected package parts', async () => {
  const documentXml = MINIMAL_DOCUMENT.replace(
    '<w:p><w:r><w:t>Hello Pages</w:t></w:r></w:p>',
    '<w:p><w:ins w:id="1"><w:r><w:t>Tracked text</w:t></w:r></w:ins></w:p>'
  );
  const report = await inspectDocxPackage(await makePackage({
    documentXml,
    parts: {
      'word/comments.xml': '<w:comments xmlns:w="urn:w"><w:comment w:id="0"/></w:comments>',
      'word/header1.xml': '<w:hdr xmlns:w="urn:w"><w:p/></w:hdr>'
    }
  }));
  assert.equal(report.lossReport.schemaVersion, 1);
  assert.equal(report.lossReport.findings.length, 3);
  const byCode = new Map(report.lossReport.findings.map(item => [item.code, item]));
  assert.deepEqual([...byCode.keys()].sort(), ['comments', 'headers-footers', 'tracked-changes']);
  for (const finding of byCode.values()) {
    assert.equal(finding.severity, 'warning');
    assert.equal(finding.preservationStatus, 'not-guaranteed-by-conversion');
    assert.ok(Array.isArray(finding.affectedOperations));
    assert.ok(finding.affectedOperations.length > 0);
    assert.equal(typeof finding.category, 'string');
    assert.equal(typeof finding.message, 'string');
    assert.equal(typeof finding.safeNextAction, 'string');
    assert.ok(finding.affectedPart === null || typeof finding.affectedPart === 'string');
  }
  assert.equal(byCode.get('tracked-changes').affectedPart, 'word/document.xml');
  assert.equal(byCode.get('comments').affectedPart, 'word/comments.xml');
  assert.equal(byCode.get('headers-footers').affectedPart, 'word/header1.xml');
});

test('structured loss report does not expose external relationship targets', async () => {
  const report = await inspectDocxPackage(await makePackage({
    relationships: {
      'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="hyperlink" Target="https://example.invalid/private" TargetMode="External"/></Relationships>'
    }
  }));
  const finding = report.lossReport.findings.find(item => item.code === 'external-relationships');
  assert.ok(finding);
  assert.equal(finding.affectedPart, 'word/_rels/document.xml.rels');
  assert.equal(JSON.stringify(report.lossReport).includes('https://example.invalid/private'), false);
});

test('DOCX import returns its structured loss report without removing existing user-facing warnings', async () => {
  const { openOfficeFile, exportOfficeFile } = require('../src/file-service');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-structured-report-'));
  const filePath = path.join(directory, 'with-comments.docx');
  try {
    await exportOfficeFile({
      kind: 'pages',
      title: 'Structured report',
      blocks: [{ type: 'paragraph', text: 'Main document text' }]
    }, filePath);
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    archive.file('word/comments.xml', '<w:comments xmlns:w="urn:w"><w:comment w:id="0"/></w:comments>');
    await fs.writeFile(filePath, await archive.generateAsync({ type: 'nodebuffer' }));
    const imported = await openOfficeFile(filePath);
    assert.ok(imported.importWarnings.some(message => /comments/i.test(message)));
    assert.equal(imported.docxLossReport.schemaVersion, 1);
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'comments'));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('every supported feature warning has a complete structured loss finding', async () => {
  const documentXml = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body>' +
    '<w:p><w:commentRangeStart w:id="0"/><w:ins w:id="1"><w:r><w:t>Added text</w:t></w:r></w:ins>' +
    '<w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple>' +
    '<w:sdt><w:sdtContent><w:r><w:t>Controlled</w:t></w:r></w:sdtContent></w:sdt>' +
    '<w:drawing/><m:oMath><m:r><m:t>x</m:t></m:r></m:oMath><w:hyperlink r:id="rIdExternal"><w:r><w:t>Link</w:t></w:r></w:hyperlink>' +
    '<w:bookmarkStart w:id="2" w:name="target"/></w:p>' +
    '<w:tbl><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl>' +
    '<w:sectPr><w:pgSz w:orient="landscape"/><w:cols w:num="2"/></w:sectPr>' +
    '</w:body></w:document>';
  const report = await inspectDocxPackage(await makePackage({
    documentXml,
    parts: {
      'word/comments.xml': '<w:comments xmlns:w="urn:w"><w:comment w:id="0"/></w:comments>',
      'word/footnotes.xml': '<w:footnotes xmlns:w="urn:w"><w:footnote w:id="1"/></w:footnotes>',
      'word/endnotes.xml': '<w:endnotes xmlns:w="urn:w"><w:endnote w:id="1"/></w:endnotes>',
      'word/header1.xml': '<w:hdr xmlns:w="urn:w"><w:p/></w:hdr>',
      'word/footer1.xml': '<w:ftr xmlns:w="urn:w"><w:p/></w:ftr>',
      'word/media/image1.png': Buffer.from([137, 80, 78, 71]),
      'word/numbering.xml': '<w:numbering xmlns:w="urn:w"><w:num w:numId="1"/></w:numbering>',
      'word/fonts/font1.odttf': Buffer.from([1, 2, 3]),
      'word/theme/theme1.xml': '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Brightdesk test theme"><a:themeElements/></a:theme>',
      'word/charts/chart1.xml': '<c:chartSpace/>',
      'word/diagrams/data1.xml': '<dgm:dataModel/>',
      'word/embeddings/oleObject1.bin': Buffer.from([4, 5, 6]),
      'word/vbaProject.bin': Buffer.from([7, 8, 9]),
      'word/activeX/activeX1.bin': Buffer.from([10, 11, 12]),
      '_xmlsignatures/sig1.xml': '<Signature/>',
      'customXml/item1.xml': '<fixture/>'
    },
    relationships: {
      'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdExternal" Type="hyperlink" Target="https://example.invalid/resource" TargetMode="External"/></Relationships>'
    }
  }));

  const expectedCodes = [
    'tables', 'numbering', 'links-bookmarks', 'page-layout', 'embedded-fonts', 'themes',
    'tracked-changes', 'comments', 'footnotes', 'endnotes', 'headers-footers',
    'fields', 'pictures', 'charts', 'diagrams', 'embedded-objects',
    'external-relationships', 'equations', 'macros', 'activex', 'digital-signatures',
    'content-controls', 'custom-xml', 'complex-sections'
  ].sort();
  const legacyCodes = warningCodes(report).sort();
  const structuredCodes = report.lossReport.findings.map(item => item.code).sort();

  assert.deepEqual(legacyCodes, expectedCodes);
  assert.deepEqual(structuredCodes, expectedCodes);
  assert.equal(report.lossReport.findings.find(item => item.code === 'themes')?.affectedPart, 'word/theme/theme1.xml');
  assert.equal(report.lossReport.findings.find(item => item.code === 'equations')?.affectedPart, 'word/document.xml');
  assert.equal(report.lossReport.findings.find(item => item.code === 'themes')?.affectedPart, 'word/theme/theme1.xml');
  for (const finding of report.lossReport.findings) {
    assert.equal(finding.severity, 'warning', finding.code);
    assert.ok(finding.category && finding.category !== 'unsupported-feature', finding.code);
    assert.ok(finding.affectedOperations.length > 0, finding.code);
    assert.equal(finding.preservationStatus, 'not-guaranteed-by-conversion', finding.code);
    assert.ok(finding.message.length > 0, finding.code);
    assert.ok(finding.safeNextAction.length > 0, finding.code);
  }
  assert.equal(JSON.stringify(report.lossReport).includes('https://example.invalid/resource'), false);
});

test('an oversized relationship part produces a structured inspection-coverage finding', async () => {
  const oversizedRelationships = '<Relationships>' +
    'x'.repeat(2 * 1024 * 1024 + 1) +
    '</Relationships>';
  const report = await inspectDocxPackage(await makePackage({
    relationships: {
      'word/_rels/document.xml.rels': oversizedRelationships
    }
  }));

  const finding = report.lossReport.findings.find(item =>
    item.code === 'relationships-not-fully-inspected');
  assert.ok(finding);
  assert.equal(finding.affectedPart, 'word/_rels/document.xml.rels');
  assert.equal(finding.category, 'relationship-inspection');
  assert.deepEqual(finding.affectedOperations, ['inspect', 'edit', 'export']);
});

