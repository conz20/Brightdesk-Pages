'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const { exportOfficeFile } = require('../src/file-service');

test('Pages maps Heading 3 blocks to the DOCX Heading 3 style', () => {
  const app = require('node:fs').readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.match(app, /tag\s*===\s*'h3'\s*\?\s*'h3'/);
});

test('DOCX export preserves Heading 3 paragraph styling', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-heading3-'));
  const filePath = path.join(directory, 'heading-three.docx');
  try {
    await exportOfficeFile({
      kind: 'pages',
      title: 'Heading levels',
      blocks: [{ type: 'h3', text: 'A third-level heading' }]
    }, filePath);
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const documentXml = await archive.file('word/document.xml').async('string');
    assert.match(documentXml, /w:pStyle[^>]*w:val="Heading3"/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
