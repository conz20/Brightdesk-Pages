const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const { assertDocxPackageSize, openOfficeFile } = require('../src/file-service');
const { assertSafeDocxRelationships } = require('../src/docx-relationship-safety');

function archiveWithSizes(...sizes) {
  return { files: Object.fromEntries(sizes.map((size, index) => [
    `part-${index}.xml`,
    { name: `part-${index}.xml`, dir: false, _data: { uncompressedSize: size } }
  ])) };
}

test('DOCX package size guard accepts packages within the uncompressed limit', () => {
  assert.doesNotThrow(() => assertDocxPackageSize(archiveWithSizes(1024, 2048)));
});

test('DOCX package size guard rejects packages above the uncompressed limit', () => {
  assert.throws(
    () => assertDocxPackageSize(archiveWithSizes(200 * 1024 * 1024 + 1)),
    /uncompressed size limit/
  );
});

test('DOCX package size guard rejects invalid ZIP entry size metadata', () => {
  const archive = archiveWithSizes(1024);
  archive.files['part-0.xml']._data.uncompressedSize = -1;
  assert.throws(() => assertDocxPackageSize(archive), /invalid uncompressed size/);
});

test('DOCX import rejects malformed ZIP data with a readable error', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-invalid-docx-'));
  const filePath = path.join(directory, 'broken.docx');
  try {
    await fs.writeFile(filePath, 'not a ZIP archive');
    await assert.rejects(openOfficeFile(filePath), /not a valid Office Open XML package/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('DOCX import rejects ZIP archives missing required package parts', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-incomplete-docx-'));
  const filePath = path.join(directory, 'incomplete.docx');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types/>');
  try {
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    await assert.rejects(openOfficeFile(filePath), /missing required Office Open XML package parts/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('DOCX import rejects ZIP entries whose original paths contain traversal components', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-unsafe-docx-path-'));
  const filePath = path.join(directory, 'unsafe.docx');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types/>');
  zip.file('word/document.xml', '<w:document xmlns:w="urn:w"><w:body/></w:document>');
  zip.file('../outside.xml', '<outside/>');
  try {
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    await assert.rejects(openOfficeFile(filePath), /unsafe (?:package )?part path/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

async function relationshipPackage(name, relationshipXml) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types/>');
  zip.file('word/document.xml', '<w:document xmlns:w="urn:w"><w:body/></w:document>');
  zip.file(name, relationshipXml);
  return JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
}

const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';

test('internal DOCX relationship targets may use parent segments while remaining inside the package', async () => {
  const zip = await relationshipPackage(
    'word/_rels/document.xml.rels',
    `<Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:custom" Target="../customXml/item1.xml"/></Relationships>`
  );
  assert.equal(await assertSafeDocxRelationships(zip), true);
});

test('internal DOCX relationship targets that escape above the package root are rejected', async () => {
  const zip = await relationshipPackage(
    'word/_rels/document.xml.rels',
    `<Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:custom" Target="../../outside.xml"/></Relationships>`
  );
  await assert.rejects(assertSafeDocxRelationships(zip), /escapes the package root/i);
});

test('absolute external URLs marked as internal relationships are rejected', async () => {
  const zip = await relationshipPackage(
    'word/_rels/document.xml.rels',
    `<Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:custom" Target="https://example.invalid/outside.xml"/></Relationships>`
  );
  await assert.rejects(assertSafeDocxRelationships(zip), /must resolve to a package part/i);
});

test('external DOCX relationships remain inert and are not resolved or fetched', async () => {
  const zip = await relationshipPackage(
    'word/_rels/document.xml.rels',
    `<Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:external" Target="https://example.invalid/resource" TargetMode="External"/></Relationships>`
  );
  assert.equal(await assertSafeDocxRelationships(zip), true);
});

test('package-level relationship parts are recognized', async () => {
  const zip = await relationshipPackage(
    '_rels/.rels',
    `<Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:officeDocument" Target="word/document.xml"/></Relationships>`
  );
  assert.equal(await assertSafeDocxRelationships(zip), true);
});

test('relationship XML with a DTD is rejected before parsing', async () => {
  const zip = await relationshipPackage(
    'word/_rels/document.xml.rels',
    `<!DOCTYPE Relationships [<!ENTITY x "expanded">]><Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:custom" Target="&x;.xml"/></Relationships>`
  );
  await assert.rejects(assertSafeDocxRelationships(zip), /DOCTYPE|DTD/i);
});

test('percent-encoded parent segments cannot escape the DOCX package root', async () => {
  const zip = await relationshipPackage(
    'word/_rels/document.xml.rels',
    `<Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:custom" Target="%2e%2e/%2e%2e/outside.xml"/></Relationships>`
  );
  await assert.rejects(assertSafeDocxRelationships(zip), /escapes the package root/i);
});

test('percent-encoded path separators are rejected in DOCX relationship targets', async () => {
  const zip = await relationshipPackage(
    'word/_rels/document.xml.rels',
    `<Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:custom" Target="../customXml%2fitem1.xml"/></Relationships>`
  );
  await assert.rejects(assertSafeDocxRelationships(zip), /invalid encoded path segment/i);
});

test('DOCX import rejects internal relationship traversal before document conversion', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-relationship-escape-'));
  const filePath = path.join(directory, 'relationship-escape.docx');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`);
  zip.file('word/document.xml', '<w:document xmlns:w="urn:w"><w:body><w:p/></w:body></w:document>');
  zip.file(
    'word/_rels/document.xml.rels',
    `<Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="urn:example:custom" Target="../../outside.xml"/></Relationships>`
  );
  try {
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    await assert.rejects(openOfficeFile(filePath), /escapes the package root/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
