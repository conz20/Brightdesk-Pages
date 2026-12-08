'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { DocxPackageStore } = require('../src/docx-package-store');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service');

test('real CC0 DOCX from Open Preservation Foundation imports and no-op exports byte-for-byte', async () => {
  const fixturePath = path.join(__dirname, 'fixtures', 'docx', 'real', 'openpreserve-lorem-ipsum.docx');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-real-cc0-'));
  const userData = path.join(directory, 'user-data');
  const outputPath = path.join(directory, 'preserved.docx');
  const { createHash } = require('node:crypto');
  const original = await fs.readFile(fixturePath);

  try {
    assert.equal(original.length, 163671);
    const gitBlobSha = createHash('sha1')
      .update(Buffer.from('blob ' + original.length + '\0', 'utf8'))
      .update(original)
      .digest('hex');
    assert.equal(gitBlobSha, '9e0db70765a6e01677e30007f12f16a6ebaf35ba');

    const zip = await JSZip.loadAsync(original);
    assert.ok(zip.file('[Content_Types].xml'));
    assert.ok(zip.file('_rels/.rels'));
    assert.ok(zip.file('word/document.xml'));

    const store = new DocxPackageStore(userData);
    const imported = await openOfficeFile(fixturePath, {
      retainDocxPackage: bytes => store.store(bytes)
    });
    assert.equal(imported.kind, 'pages');
    assert.ok(typeof imported.html === 'string' && imported.html.trim().length > 0);
    assert.match(imported.docxSourceId, /^[a-f0-9]{64}$/);
    assert.equal(imported.docxLossReport.schemaVersion, 1);

    const exported = await exportOfficeFile({
      kind: 'pages',
      title: 'Open Preservation CC0 fixture',
      html: imported.html,
      docxSourceId: imported.docxSourceId,
      docxSourceUnchanged: true
    }, outputPath, { docxPackageStore: store });
    assert.deepEqual(exported, { preservedSourcePackage: true });
    assert.deepEqual(await fs.readFile(outputPath), original);

    const reopened = await openOfficeFile(outputPath);
    assert.equal(reopened.kind, 'pages');
    assert.ok(typeof reopened.html === 'string' && reopened.html.trim().length > 0);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('second real CC0 Google Docs DOCX imports and no-op exports byte-for-byte', async () => {
  const fixturePath = path.join(__dirname, 'fixtures', 'docx', 'real', 'openpreserve-fully-featured-layout.docx');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-real-google-docs-'));
  const userData = path.join(directory, 'user-data');
  const outputPath = path.join(directory, 'preserved.docx');
  const { createHash } = require('node:crypto');
  const original = await fs.readFile(fixturePath);

  try {
    assert.equal(original.length, 421335);
    const gitBlobSha = createHash('sha1')
      .update(Buffer.from('blob ' + original.length + '\0', 'utf8'))
      .update(original)
      .digest('hex');
    assert.equal(gitBlobSha, 'a1e0688afcb1a50300946b772ef1a95e11f4a5ba');

    const zip = await JSZip.loadAsync(original);
    assert.ok(zip.file('[Content_Types].xml'));
    assert.ok(zip.file('_rels/.rels'));
    assert.ok(zip.file('word/document.xml'));

    const store = new DocxPackageStore(userData);
    const imported = await openOfficeFile(fixturePath, {
      retainDocxPackage: bytes => store.store(bytes)
    });
    assert.equal(imported.kind, 'pages');
    assert.ok(typeof imported.html === 'string' && imported.html.trim().length > 0);
    assert.match(imported.docxSourceId, /^[a-f0-9]{64}$/);
    assert.equal(imported.docxLossReport.schemaVersion, 1);

    const exported = await exportOfficeFile({
      kind: 'pages',
      title: 'Open Preservation Google Docs source fixture',
      html: imported.html,
      docxSourceId: imported.docxSourceId,
      docxSourceUnchanged: true
    }, outputPath, { docxPackageStore: store });
    assert.deepEqual(exported, { preservedSourcePackage: true });
    assert.deepEqual(await fs.readFile(outputPath), original);

    const reopened = await openOfficeFile(outputPath);
    assert.equal(reopened.kind, 'pages');
    assert.ok(typeof reopened.html === 'string' && reopened.html.trim().length > 0);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
