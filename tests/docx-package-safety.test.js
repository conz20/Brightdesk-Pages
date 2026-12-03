const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const { assertDocxPackageSize, openOfficeFile, exportOfficeFile } = require('../src/file-service');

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


test('DOCX import rejects archive entries whose original names contain path traversal', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-traversal-'));
  const filePath = path.join(directory, 'traversal.docx');
  try {
    await exportOfficeFile({
      kind: 'pages',
      title: 'Traversal',
      blocks: [{ type: 'paragraph', text: 'Keep this package safe' }]
    }, filePath);
    const zip = await JSZip.loadAsync(await fs.readFile(filePath));
    zip.file('../outside.xml', '<outside/>');
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    await assert.rejects(openOfficeFile(filePath), /unsafe package part path/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('DOCX import rejects package part names with encoded path separators', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-invalid-part-'));
  const filePath = path.join(directory, 'invalid-part.docx');
  try {
    await exportOfficeFile({
      kind: 'pages',
      title: 'Invalid part',
      blocks: [{ type: 'paragraph', text: 'Keep this package safe' }]
    }, filePath);
    const zip = await JSZip.loadAsync(await fs.readFile(filePath));
    zip.file('word/media/image%2Fpayload.bin', Buffer.from([1, 2, 3]));
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    await assert.rejects(openOfficeFile(filePath), /invalid package part name/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
