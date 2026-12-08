const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { DocxPackageStore } = require('../src/docx-package-store');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { cleanFileName, parseCsv, parseTsv, ensureExtension, exportOfficeFile, openOfficeFile, validateProject, assertSheetDimensions } = require('../src/file-service');
const { createDocxSourceParagraphBindings, buildDocxTextEditsFromProjection } = require('../src/docx-edit-map');

test('cleanFileName removes unsafe characters and limits length', () => {
  assert.equal(cleanFileName('budget: 2026/report?'), 'budget_ 2026_report_');
  assert.ok(cleanFileName('x'.repeat(200)).length <= 120);
});

test('parseCsv handles quoted commas, quotes, and new lines', () => {
  assert.deepEqual(parseCsv('Name,Note\r\nAlex,"hello, world"\r\nSam,"said ""hi"""'), [
    ['Name','Note'], ['Alex','hello, world'], ['Sam','said "hi"']
  ]);
});

test('parseTsv preserves quoted tabs, quotes, and new lines', () => {
  assert.deepEqual(parseTsv('Name\tNote\r\nAlex\t"hello\tworld"\r\nSam\t"said ""hi"""'), [
    ['Name','Note'], ['Alex','hello\tworld'], ['Sam','said "hi"']
  ]);
});

test('save paths receive the default extension only when missing', () => {
  assert.equal(ensureExtension('/tmp/report', 'docx'), '/tmp/report.docx');
  assert.equal(ensureExtension('/tmp/report.csv', 'xlsx'), '/tmp/report.csv');
  assert.equal(ensureExtension('/tmp/report.', 'pdf'), '/tmp/report.pdf');
});

test('TSV files import with tab-aware quoting', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-tsv-'));
  const filePath = path.join(directory, 'test.tsv');
  try {
    await fs.writeFile(filePath, 'Name\tNote\r\nAlex\t"hello\tworld"', 'utf8');
    const imported = await openOfficeFile(filePath);
    assert.deepEqual(imported.cells, [['Name','Note'], ['Alex','hello\tworld']]);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('Brightdesk project file can be saved and reopened', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-test-'));
  const filePath = path.join(directory, 'test.bdesk');
  const project = { title: 'Test', docs: { pages: { title: 'My page', html: '<p>Hello</p>' } } };
  try {
    await exportOfficeFile({ project }, filePath);
    const reopened = await openOfficeFile(filePath);
    assert.deepEqual(reopened, project);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('CSV export writes valid quoted cells', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-csv-'));
  const filePath = path.join(directory, 'test.csv');
  try {
    await exportOfficeFile({ kind: 'sheets', title: 'Test', rows: [['Name','Value'], ['Alex','a,b'], ['Sam','say "hi"']] }, filePath);
    const data = (await fs.readFile(filePath, 'utf8')).replace(/^\uFEFF/, '');
    assert.deepEqual(parseCsv(data), [['Name','Value'], ['Alex','a,b'], ['Sam','say "hi"']]);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});


test('Brightdesk project validation rejects malformed document collections and unknown modules', () => {
  assert.throws(() => validateProject({ title: 'Bad', docs: [] }), /invalid document collection/);
  assert.throws(() => validateProject({ title: 'Bad', docs: { pages: 'not a document' } }), /document is not valid/);
  assert.throws(() => validateProject({ title: 'Bad', docs: { outlook: { title: 'Mail' } } }), /unsupported app module/);
  assert.throws(() => validateProject({ title: 'Bad', docs: { unknown: { title: 'Unknown' } } }), /unsupported app module/);
});

test('Brightdesk project validation enforces core document size and shape limits', () => {
  assert.throws(() => validateProject({ docs: { pages: { html: 'x'.repeat(10 * 1024 * 1024 + 1) } } }), /10 MB limit/);
  assert.throws(() => validateProject({ docs: { sheets: { cells: [['=SUM(A1:A2)', { bad: true }]] } } }), /unsupported cell value/);
  assert.throws(() => validateProject({ docs: { slides: { slides: [{ title: 'Slide' }], current: 3 } } }), /invalid selected slide/);
});

test('Brightdesk project import rejects malformed JSON with a clear error', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-invalid-project-'));
  const filePath = path.join(directory, 'broken.bdesk');
  try {
    await fs.writeFile(filePath, '{not json', 'utf8');
    await assert.rejects(openOfficeFile(filePath), /not valid JSON/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('text imports reject malformed UTF-8 rather than silently replacing bytes', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-invalid-utf8-'));
  const invalidText = Buffer.from([0x6e,0x61,0x6d,0x65,0x2c,0x76,0x61,0x6c,0x75,0x65,0x0a,0x41,0x6c,0x65,0x78,0x2c,0xc3,0x28]);
  const invalidProject = Buffer.concat([
    Buffer.from('{"docs":{"notes":{"text":"'),
    Buffer.from([0xc3,0x28]),
    Buffer.from('"}}}')
  ]);
  try {
    for (const extension of ['.csv','.tsv','.txt','.md','.html']) {
      const filePath = path.join(directory, 'broken' + extension);
      await fs.writeFile(filePath, invalidText);
      await assert.rejects(openOfficeFile(filePath), /not valid UTF-8 text/);
    }
    const projectPath = path.join(directory, 'broken.bdesk');
    await fs.writeFile(projectPath, invalidProject);
    await assert.rejects(openOfficeFile(projectPath), /not valid UTF-8 JSON/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('CSV and TSV imports reject spreadsheets over the 250,000-cell limit', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-large-sheet-'));
  const columns = Array(250001).fill('x');
  try {
    for (const extension of ['.csv', '.tsv']) {
      const row = Buffer.from(columns.join(extension === '.tsv' ? '\t' : ','));
      const filePath = path.join(directory, 'large' + extension);
      await fs.writeFile(filePath, row);
      await assert.rejects(openOfficeFile(filePath), /250,000-cell limit/);
    }
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('TXT, Markdown and HTML imports enforce the 10 MB text limit', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-large-text-'));
  const oversizedText = Buffer.alloc(10 * 1024 * 1024 + 1, 0x61);
  try {
    for (const extension of ['.txt', '.md', '.html']) {
      const filePath = path.join(directory, 'large' + extension);
      await fs.writeFile(filePath, oversizedText);
      await assert.rejects(openOfficeFile(filePath), /10 MB text limit/);
    }
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('CSV and TSV parsers stop as soon as the 250,000-cell limit is exceeded', () => {
  const csv = Array(250001).fill('x').join(',');
  const tsv = Array(250001).fill('x').join('\t');
  assert.throws(() => parseCsv(csv), /250,000-cell limit/);
  assert.throws(() => parseTsv(tsv), /250,000-cell limit/);
});

test('XLSX worksheet dimensions reject oversized cell grids before row conversion', () => {
  assert.doesNotThrow(() => assertSheetDimensions(250000, 0));
  assert.doesNotThrow(() => assertSheetDimensions(0, 250000));
  assert.throws(() => assertSheetDimensions(250001, 0), /250,000-cell limit/);
  assert.throws(() => assertSheetDimensions(0, 250001), /250,000-cell limit/);

  assert.doesNotThrow(() => assertSheetDimensions(500, 500));
  assert.doesNotThrow(() => assertSheetDimensions(0, 0));
  assert.throws(() => assertSheetDimensions(500001, 1), /250,000-cell limit/);
  assert.throws(() => assertSheetDimensions(501, 500), /250,000-cell limit/);
});

test('CSV and TSV parsers reject malformed quotes and preserve empty quoted cells', () => {
  const cases = [
    [parseCsv, 'Name,Note\nAlex,"hello"', [['Name','Note'], ['Alex','hello']]],
    [parseTsv, 'Name\tNote\nAlex\t"hello"', [['Name','Note'], ['Alex','hello']]]
  ];
  for (const [parse, validInput, expected] of cases) {
    assert.throws(() => parse('"unfinished'), /invalid quotation/);
    assert.throws(() => parse('Alex"bad,value'), /invalid quotation/);
    assert.throws(() => parse('"closed"trailing,value'), /invalid quotation/);
    assert.deepEqual(parse(validInput), expected);
    assert.deepEqual(parse('""'), [['']]);
  }
});

test('DOCX import can retain the validated original source package locally', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-retain-import-'));
  const filePath = path.join(directory, 'source.docx');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p><w:sectPr/></w:body></w:document>');
  zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdOffice" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  try {
    const original = await zip.generateAsync({ type: 'nodebuffer' });
    await fs.writeFile(filePath, original);
    const imported = await openOfficeFile(filePath, {
      retainDocxPackage: async bytes => {
        assert.deepEqual(bytes, original);
        return 'a'.repeat(64);
      }
    });
    assert.equal(imported.docxSourceId, 'a'.repeat(64));
    assert.match(imported.html, /Hello/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('DOCX import remains available when local source-package retention fails', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-retain-warning-'));
  const filePath = path.join(directory, 'source.docx');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p><w:sectPr/></w:body></w:document>');
  zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdOffice" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  try {
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    const imported = await openOfficeFile(filePath, { retainDocxPackage: async () => { throw new Error('disk full'); } });
    assert.equal(imported.docxSourceId, undefined);
    assert.ok(imported.importWarnings.some(item => /could not be retained locally/i.test(item)));
    assert.match(imported.html, /Hello/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('unchanged DOCX export writes the retained original package without rebuilding it', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-noop-export-'));
  const filePath = path.join(directory, 'preserved.docx');
  const original = Buffer.from('verified original DOCX package bytes');
  let requestedId;
  try {
    const result = await exportOfficeFile({
      kind: 'pages',
      title: 'Original',
      html: '<p>Converted preview</p>',
      docxSourceId: 'b'.repeat(64),
      docxSourceUnchanged: true
    }, filePath, {
      docxPackageStore: {
        async read(id) {
          requestedId = id;
          return original;
        }
      }
    });
    assert.equal(requestedId, 'b'.repeat(64));
    assert.deepEqual(await fs.readFile(filePath), original);
    assert.deepEqual(result, { preservedSourcePackage: true });
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('unchanged DOCX export refuses to fall back when the retained source package is unavailable', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-missing-source-'));
  try {
    await assert.rejects(
      exportOfficeFile({ kind: 'pages', docxSourceId: 'c'.repeat(64), docxSourceUnchanged: true }, path.join(directory, 'missing.docx')),
      /not available on this device/
    );
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('edited DOCX export rebuilds from current Pages content instead of copying the original package', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-edited-export-'));
  const filePath = path.join(directory, 'edited.docx');
  const original = Buffer.from('must not be copied');
  let storeRead = false;
  try {
    await exportOfficeFile({
      kind: 'pages',
      title: 'Edited',
      blocks: [{ type: 'paragraph', text: 'Edited text' }],
      docxSourceId: 'd'.repeat(64),
      docxSourceUnchanged: false
    }, filePath, {
      docxPackageStore: { async read() { storeRead = true; return original; } }
    });
    const zip = await JSZip.loadAsync(await fs.readFile(filePath));
    assert.equal(storeRead, false);
    assert.match(await zip.file('word/document.xml').async('string'), /Edited text/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('HTML export removes internal DOCX source paragraph markers', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-html-docx-marker-'));
  const filePath = path.join(directory, 'export.html');
  try {
    await exportOfficeFile({ kind: 'pages', html: '<p data-bd-docx-source-paragraph="0">Hello</p>' }, filePath);
    assert.equal(await fs.readFile(filePath, 'utf8'), '<p>Hello</p>');
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
test('edited DOCX export applies verified text edits to a copy of the retained package', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-text-export-'));
  const userData = path.join(directory, 'user-data');
  const outputPath = path.join(directory, 'edited.docx');
  const relationshipsNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const officeRelationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>');
  zip.file('_rels/.rels',
    `<Relationships xmlns="${relationshipsNamespace}"><Relationship Id="rIdOffice" Type="${officeRelationshipNamespace}/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels',
    `<Relationships xmlns="${relationshipsNamespace}"><Relationship Id="rIdStyles" Type="${officeRelationshipNamespace}/styles" Target="styles.xml"/></Relationships>`);
  zip.file('word/document.xml',
    `<w:document xmlns:w="${wordNamespace}"><w:body><w:p><w:r><w:t>Original text</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`);
  zip.file('word/styles.xml', `<w:styles xmlns:w="${wordNamespace}"><w:style w:type="paragraph" w:styleId="Normal"/></w:styles>`);
  zip.file('customXml/item1.xml', '<fixture>Preserve untouched custom XML</fixture>');
  try {
    const original = await zip.generateAsync({ type: 'nodebuffer' });
    const store = new DocxPackageStore(userData);
    const sourceId = await store.store(original);
    const result = await exportOfficeFile({
      kind: 'pages',
      title: 'Edited Word document',
      docxSourceId: sourceId,
      docxSourceUnchanged: false,
      docxSourceLayoutUnchanged: true,
      docxTextEdits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'Original text', text: 'Updated text' }]
    }, outputPath, { docxPackageStore: store });
    const output = await JSZip.loadAsync(await fs.readFile(outputPath));
    assert.equal(result.appliedDocxTextTransaction, true);
    assert.equal(result.changedRunCount, 1);
    assert.equal(result.changedParagraphCount, 1);
    assert.match(await output.file('word/document.xml').async('string'), /Updated text/);
    assert.equal(await output.file('customXml/item1.xml').async('string'), '<fixture>Preserve untouched custom XML</fixture>');
    assert.deepEqual(await store.read(sourceId), original);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('rejected DOCX text transaction is classified for explicit fallback confirmation', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-transaction-rejected-'));
  try {
    await assert.rejects(exportOfficeFile({
      kind: 'pages', docxSourceId: 'a'.repeat(64), docxSourceUnchanged: false,
      docxSourceLayoutUnchanged: true,
      docxTextEdits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'A', text: 'B' }]
    }, path.join(directory, 'edited.docx'), { docxPackageStore: { async read() { return Buffer.from('not a DOCX package'); } } }),
    error => error.code === 'DOCX_TEXT_TRANSACTION_REJECTED');
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
test('edited DOCX text transaction refuses to run without an unchanged layout baseline', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-layout-guard-'));
  try {
    await assert.rejects(exportOfficeFile({
      kind: 'pages', docxSourceId: 'a'.repeat(64), docxSourceUnchanged: false,
      docxSourceLayoutUnchanged: false,
      docxTextEdits: [{ paragraphIndex: 0, runIndex: 0, expectedText: 'A', text: 'B' }]
    }, path.join(directory, 'edited.docx'), { docxPackageStore: { async read() { throw new Error('must not read'); } } }),
    /layout baseline/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
test('Brightdesk Pages project validation checks retained DOCX package metadata', () => {
  const valid = { docs: { pages: { html: '<p>Saved</p>', docxSourceId: 'e'.repeat(64), docxSourceFingerprint: 'f'.repeat(64), docxSourceLayoutFingerprint: 'a'.repeat(64) } } };
  assert.doesNotThrow(() => validateProject(valid));
  assert.throws(() => validateProject({ docs: { pages: { docxSourceId: '../outside' } } }), /retained DOCX package metadata/);
  assert.throws(() => validateProject({ docs: { pages: { docxSourceId: 'e'.repeat(64) } } }), /retained DOCX package metadata/);
  assert.throws(() => validateProject({ docs: { pages: { docxSourceLayoutFingerprint: 'a'.repeat(64) } } }), /retained DOCX package metadata/);
  assert.throws(() => validateProject({ docs: { pages: { docxSourceId: 'e'.repeat(64), docxSourceFingerprint: 'f'.repeat(64), docxSourceLayoutFingerprint: 'bad' } } }), /retained DOCX package metadata/);
});


test('unchanged DOCX round-trip preserves comments, custom XML and media package parts byte-for-byte', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-opaque-noop-'));
  const userData = path.join(directory, 'user-data');
  const sourcePath = path.join(directory, 'source.docx');
  const outputPath = path.join(directory, 'preserved.docx');
  const relationshipsNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Default Extension="png" ContentType="image/png"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>' +
    '</Types>');
  zip.file('_rels/.rels',
    `<?xml version="1.0"?><Relationships xmlns="${relationshipsNamespace}"><Relationship Id="rIdOffice" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/document.xml',
    `<?xml version="1.0"?><w:document xmlns:w="${wordNamespace}"><w:body><w:p><w:r><w:t>Original content</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`);
  zip.file('word/_rels/document.xml.rels',
    `<?xml version="1.0"?><Relationships xmlns="${relationshipsNamespace}"><Relationship Id="rIdComments" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/></Relationships>`);
  zip.file('word/comments.xml',
    `<?xml version="1.0"?><w:comments xmlns:w="${wordNamespace}"><w:comment w:id="0" w:author="Fixture"><w:p><w:r><w:t>Original review note</w:t></w:r></w:p></w:comment></w:comments>`);
  zip.file('customXml/item1.xml', '<fixture><opaque>Preserve this custom XML</opaque></fixture>');
  zip.file('word/media/image1.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01, 0x02, 0x03]));
  try {
    const original = await zip.generateAsync({ type: 'nodebuffer' });
    await fs.writeFile(sourcePath, original);
    const packageStore = new DocxPackageStore(userData);
    const imported = await openOfficeFile(sourcePath, {
      retainDocxPackage: bytes => packageStore.store(bytes)
    });
    assert.equal(imported.kind, 'pages');
    assert.match(imported.html, /Original content/);
    assert.match(imported.importWarnings.join(' '), /comments|custom XML/i);
    assert.equal(imported.docxLossReport.schemaVersion, 1);
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'comments' && item.affectedPart === 'word/comments.xml'));
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'custom-xml' && item.affectedPart === 'customXml/item1.xml'));
    assert.match(imported.docxSourceId, /^[a-f0-9]{64}$/);

    const exported = await exportOfficeFile({
      kind: 'pages',
      title: 'Unchanged fixture',
      html: imported.html,
      docxSourceId: imported.docxSourceId,
      docxSourceUnchanged: true
    }, outputPath, { docxPackageStore: packageStore });

    assert.deepEqual(exported, { preservedSourcePackage: true });
    assert.deepEqual(await fs.readFile(outputPath), original);
    const reopened = await JSZip.loadAsync(await fs.readFile(outputPath));
    assert.equal(await reopened.file('word/comments.xml').async('string'), await zip.file('word/comments.xml').async('string'));
    assert.equal(await reopened.file('customXml/item1.xml').async('string'), '<fixture><opaque>Preserve this custom XML</opaque></fixture>');
    assert.deepEqual(await reopened.file('word/media/image1.png').async('nodebuffer'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01, 0x02, 0x03]));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('Brightdesk Pages projects accept an absent optional DOCX loss report', () => {
  const project = { docs: { pages: { html: '<p>Older project</p>', docxLossReport: null } } };
  assert.doesNotThrow(() => validateProject(project));
  assert.equal(Object.prototype.hasOwnProperty.call(project.docs.pages, 'docxLossReport'), false);
});

test('Brightdesk Pages projects validate and retain structured DOCX loss reports', () => {
  const report = {
    schemaVersion: 1,
    findings: [{
      code: 'comments',
      severity: 'warning',
      affectedPart: 'word/comments.xml',
      category: 'comments',
      preservationStatus: 'not-guaranteed-by-conversion',
      affectedOperations: ['edit', 'export'],
      message: 'Word comments may not be preserved.',
      safeNextAction: 'Keep the original DOCX.'
    }]
  };
  const project = { docs: { pages: { html: '<p>Report</p>', docxLossReport: report } } };
  assert.equal(validateProject(project).docs.pages.docxLossReport.findings[0].affectedPart, 'word/comments.xml');
  project.docs.pages.docxLossReport.findings[0].affectedPart = '../outside.xml';
  assert.throws(() => validateProject(project), /invalid structured DOCX loss report/i);
});

test('Brightdesk Pages projects validate the strict DOCX export preference as a boolean', () => {
  assert.doesNotThrow(() => validateProject({ docs: { pages: { html: '<p>Strict</p>', strictDocxExport: true } } }));
  assert.doesNotThrow(() => validateProject({ docs: { pages: { html: '<p>Normal</p>', strictDocxExport: false } } }));
  assert.throws(
    () => validateProject({ docs: { pages: { html: '<p>Invalid</p>', strictDocxExport: 'true' } } }),
    /strict DOCX export preference/i
  );
});

test('DOCX import follows its validated styles relationship and reports custom style loss', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-custom-style-'));
  const filePath = path.join(directory, 'custom-style.docx');
  const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const officeRelationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const contentTypes = 'http://schemas.openxmlformats.org/package/2006/content-types';
  const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<Types xmlns="' + contentTypes + '">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles/definitions.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>');
  zip.file('_rels/.rels',
    '<Relationships xmlns="' + packageRelationships + '">' +
      '<Relationship Id="rIdOffice" Type="' + officeRelationships + '/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>');
  zip.file('word/document.xml',
    '<w:document xmlns:w="' + wordNamespace + '"><w:body>' +
      '<w:p><w:pPr><w:pStyle w:val="BrandTitle"/></w:pPr><w:r><w:t>Custom heading</w:t></w:r></w:p>' +
      '<w:sectPr/>' +
    '</w:body></w:document>');
  zip.file('word/_rels/document.xml.rels',
    '<Relationships xmlns="' + packageRelationships + '">' +
      '<Relationship Id="rIdStyles" Type="' + officeRelationships + '/styles" Target="styles/definitions.xml"/>' +
    '</Relationships>');
  zip.file('word/styles/definitions.xml',
    '<w:styles xmlns:w="' + wordNamespace + '">' +
      '<w:style w:type="paragraph" w:styleId="BrandTitle" w:customStyle="1">' +
        '<w:name w:val="Brand Title"/><w:basedOn w:val="Normal"/>' +
      '</w:style>' +
    '</w:styles>');

  try {
    await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer' }));
    const imported = await openOfficeFile(filePath);
    const finding = imported.docxLossReport.findings.find(item => item.code === 'custom-styles');
    assert.ok(finding);
    assert.equal(finding.affectedPart, 'word/styles/definitions.xml');
    assert.equal(finding.category, 'styles');
    assert.ok(imported.importWarnings.some(message => /custom Word style definitions/i.test(message)));
    assert.match(imported.html, /Custom heading/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('DOCX table-cell edit maps through retained source, writes a copy and reopens with the edited text', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-table-roundtrip-'));
  const userData = path.join(directory, 'user-data');
  const sourcePath = path.join(directory, 'source.docx');
  const outputPath = path.join(directory, 'edited.docx');
  const relationshipsNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const officeRelationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>');
  zip.file('_rels/.rels',
    '<Relationships xmlns="' + relationshipsNamespace + '">' +
    '<Relationship Id="rIdOffice" Type="' + officeRelationshipNamespace + '/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>');
  zip.file('word/_rels/document.xml.rels',
    '<Relationships xmlns="' + relationshipsNamespace + '">' +
    '<Relationship Id="rIdStyles" Type="' + officeRelationshipNamespace + '/styles" Target="styles.xml"/>' +
    '</Relationships>');
  zip.file('word/styles.xml',
    '<w:styles xmlns:w="' + wordNamespace + '">' +
    '<w:style w:type="paragraph" w:styleId="Normal"/>' +
    '</w:styles>');
  zip.file('word/document.xml',
    '<w:document xmlns:w="' + wordNamespace + '"><w:body>' +
      '<w:p><w:r><w:t>Before table</w:t></w:r></w:p>' +
      '<w:tbl>' +
        '<w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblLayout w:type="fixed"/></w:tblPr>' +
        '<w:tblGrid><w:gridCol w:w="2400"/><w:gridCol w:w="3600"/></w:tblGrid>' +
        '<w:tr><w:trPr><w:cantSplit/></w:trPr>' +
          '<w:tc><w:tcPr><w:tcW w:w="2400" w:type="dxa"/><w:shd w:fill="FFFF00"/></w:tcPr>' +
            '<w:p><w:r><w:t>Cell A1</w:t></w:r></w:p>' +
          '</w:tc>' +
          '<w:tc><w:tcPr><w:tcW w:w="3600" w:type="dxa"/></w:tcPr>' +
            '<w:p><w:r><w:t>Cell B1</w:t></w:r></w:p>' +
          '</w:tc>' +
        '</w:tr>' +
      '</w:tbl>' +
      '<w:p><w:r><w:t>After table</w:t></w:r></w:p>' +
      '<w:sectPr/>' +
    '</w:body></w:document>');
  const customXml = '<fixture><opaque>Keep this unrelated package part</opaque></fixture>';
  zip.file('customXml/item1.xml', customXml);

  try {
    const original = await zip.generateAsync({ type: 'nodebuffer' });
    await fs.writeFile(sourcePath, original);
    const store = new DocxPackageStore(userData);
    const imported = await openOfficeFile(sourcePath, {
      retainDocxPackage: bytes => store.store(bytes),
      retainDocxModel: (id, model) => store.storeModel(id, model)
    });
    assert.equal(imported.kind, 'pages');
    assert.match(imported.html, /Cell B1/);
    assert.match(imported.docxSourceId, /^[a-f0-9]{64}$/);
    const sourceModel = await store.readModel(imported.docxSourceId);

    const projection = [
      { kind: 'paragraph', tagName: 'p', text: 'Before table', simpleText: true },
      {
        kind: 'table',
        rows: [{
          cells: [
            { colSpan: 1, blocks: [{ kind: 'paragraph', tagName: 'p', text: 'Cell A1', simpleText: true }] },
            { colSpan: 1, blocks: [{ kind: 'paragraph', tagName: 'p', text: 'Cell B1', simpleText: true }] }
          ]
        }]
      },
      { kind: 'paragraph', tagName: 'p', text: 'After table', simpleText: true }
    ];
    const bindings = createDocxSourceParagraphBindings(sourceModel, projection);
    assert.equal(bindings.supported, true, bindings.reason || 'Expected simple imported table content to map');
    const projectedParagraphs = [
      projection[0],
      projection[1].rows[0].cells[0].blocks[0],
      projection[1].rows[0].cells[1].blocks[0],
      projection[2]
    ];
    for (const binding of bindings.bindings) {
      projectedParagraphs[binding.sourceParagraphIndex].sourceParagraphIndex = binding.sourceParagraphIndex;
    }
    projection[1].rows[0].cells[1].blocks[0].text = 'Updated B1';
    const mapped = buildDocxTextEditsFromProjection(sourceModel, projection);
    assert.equal(mapped.supported, true, mapped.reason || 'Expected a bounded table-cell edit');
    assert.deepEqual(mapped.edits, [{
      paragraphIndex: 2,
      runIndex: 0,
      expectedText: 'Cell B1',
      text: 'Updated B1'
    }]);

    const exported = await exportOfficeFile({
      kind: 'pages',
      title: 'Edited table fixture',
      docxSourceId: imported.docxSourceId,
      docxSourceUnchanged: false,
      docxSourceLayoutUnchanged: true,
      docxTextEdits: mapped.edits
    }, outputPath, { docxPackageStore: store });
    assert.equal(exported.appliedDocxTextTransaction, true);
    assert.equal(exported.changedRunCount, 1);
    assert.equal(exported.changedParagraphCount, 1);
    assert.deepEqual(await store.read(imported.docxSourceId), original);

    const outputZip = await JSZip.loadAsync(await fs.readFile(outputPath));
    const outputXml = await outputZip.file('word/document.xml').async('string');
    assert.match(outputXml, /<w:tblStyle w:val="TableGrid"\s*\/>/);
    assert.match(outputXml, /<w:tblLayout w:type="fixed"\s*\/>/);
    assert.match(outputXml, /<w:gridCol w:w="2400"\s*\/>/);
    assert.match(outputXml, /<w:cantSplit\s*\/>/);
    assert.match(outputXml, /<w:shd w:fill="FFFF00"\s*\/>/);
    assert.match(outputXml, /<w:t>Updated B1<\/w:t>/);
    assert.match(outputXml, /<w:t>Cell A1<\/w:t>/);
    assert.equal(await outputZip.file('customXml/item1.xml').async('string'), customXml);

    const reopened = await openOfficeFile(outputPath);
    assert.match(reopened.html, /Updated B1/);
    assert.match(reopened.html, /Cell A1/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('nested and merged DOCX tables remain inspectable and no-op export preserves the original package', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-nested-table-noop-'));
  const userData = path.join(directory, 'user-data');
  const sourcePath = path.join(directory, 'source.docx');
  const outputPath = path.join(directory, 'unchanged.docx');
  const relationshipsNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const officeRelationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '</Types>');
  zip.file('_rels/.rels',
    '<Relationships xmlns="' + relationshipsNamespace + '">' +
    '<Relationship Id="rIdOffice" Type="' + officeRelationshipNamespace + '/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>');
  zip.file('word/document.xml',
    '<w:document xmlns:w="' + wordNamespace + '"><w:body>' +
      '<w:p><w:r><w:t>Before complex table</w:t></w:r></w:p>' +
      '<w:tbl><w:tblGrid><w:gridCol w:w="4800"/></w:tblGrid>' +
        '<w:tr><w:tc>' +
          '<w:tcPr><w:gridSpan w:val="2"/><w:vMerge w:val="restart"/></w:tcPr>' +
          '<w:p><w:r><w:t>Outer merged cell</w:t></w:r></w:p>' +
          '<w:tbl><w:tblGrid><w:gridCol w:w="2400"/></w:tblGrid>' +
            '<w:tr><w:tc><w:p><w:r><w:t>Nested table value</w:t></w:r></w:p></w:tc></w:tr>' +
          '</w:tbl>' +
        '</w:tc></w:tr>' +
      '</w:tbl>' +
      '<w:p><w:r><w:t>After complex table</w:t></w:r></w:p>' +
      '<w:sectPr/>' +
    '</w:body></w:document>');

  try {
    const original = await zip.generateAsync({ type: 'nodebuffer' });
    await fs.writeFile(sourcePath, original);
    const store = new DocxPackageStore(userData);
    const retain = async bytes => store.store(bytes);
    const retainModel = async (id, model) => store.storeModel(id, model);
    const imported = await openOfficeFile(sourcePath, {
      retainDocxPackage: retain,
      retainDocxModel: retainModel
    });
    assert.equal(imported.kind, 'pages');
    assert.match(imported.importWarnings.join(' '), /tables/i);
    assert.match(imported.docxSourceId, /^[a-f0-9]{64}$/);

    const model = await store.readModel(imported.docxSourceId);
    const outerTable = model.body.blocks.find(block => block.kind === 'table');
    assert.ok(outerTable);
    const outerCell = outerTable.rows[0].cells[0];
    assert.equal(outerCell.properties.gridSpan, 2);
    assert.equal(outerCell.properties.verticalMerge, 'restart');
    const nestedTable = outerCell.blocks.find(block => block.kind === 'table');
    assert.ok(nestedTable);
    assert.equal(nestedTable.rows[0].cells[0].blocks[0].plainText, 'Nested table value');

    const exported = await exportOfficeFile({
      kind: 'pages',
      title: 'Unchanged complex table',
      html: imported.html,
      docxSourceId: imported.docxSourceId,
      docxSourceUnchanged: true
    }, outputPath, { docxPackageStore: store });
    assert.deepEqual(exported, { preservedSourcePackage: true });
    assert.deepEqual(await fs.readFile(outputPath), original);

    const reopened = await openOfficeFile(outputPath, {
      retainDocxPackage: retain,
      retainDocxModel: retainModel
    });
    assert.equal(reopened.docxSourceId, imported.docxSourceId);
    const reopenedModel = await store.readModel(reopened.docxSourceId);
    const reopenedOuterTable = reopenedModel.body.blocks.find(block => block.kind === 'table');
    assert.equal(reopenedOuterTable.rows[0].cells[0].blocks.find(block => block.kind === 'table')
      .rows[0].cells[0].blocks[0].plainText, 'Nested table value');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('editing supported DOCX text preserves unrelated comments, styles, notes, headers, media and relationships', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-opaque-edit-'));
  const userData = path.join(directory, 'user-data');
  const sourcePath = path.join(directory, 'source.docx');
  const outputPath = path.join(directory, 'edited.docx');
  const relationshipsNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const officeRelationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const externalLinkTarget = 'https://example.invalid/private?document=source';
  const zip = new JSZip();

  zip.file('[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Default Extension="png" ContentType="image/png"/>' +
    '<Default Extension="bin" ContentType="application/octet-stream"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
    '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>' +
    '<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>' +
    '<Override PartName="/word/endnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml"/>' +
    '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
    '<Override PartName="/word/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>' +
    '</Types>');

  zip.file('_rels/.rels',
    '<Relationships xmlns="' + relationshipsNamespace + '">' +
    '<Relationship Id="rIdOffice" Type="' + officeRelationshipNamespace + '/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>');

  zip.file('word/_rels/document.xml.rels',
    '<Relationships xmlns="' + relationshipsNamespace + '">' +
    '<Relationship Id="rIdStyles" Type="' + officeRelationshipNamespace + '/styles" Target="styles.xml"/>' +
    '<Relationship Id="rIdNumbering" Type="' + officeRelationshipNamespace + '/numbering" Target="numbering.xml"/>' +
    '<Relationship Id="rIdComments" Type="' + officeRelationshipNamespace + '/comments" Target="comments.xml"/>' +
    '<Relationship Id="rIdFootnotes" Type="' + officeRelationshipNamespace + '/footnotes" Target="footnotes.xml"/>' +
    '<Relationship Id="rIdEndnotes" Type="' + officeRelationshipNamespace + '/endnotes" Target="endnotes.xml"/>' +
    '<Relationship Id="rIdHeader" Type="' + officeRelationshipNamespace + '/header" Target="header1.xml"/>' +
    '<Relationship Id="rIdFooter" Type="' + officeRelationshipNamespace + '/footer" Target="footer1.xml"/>' +
    '<Relationship Id="rIdImage" Type="' + officeRelationshipNamespace + '/image" Target="media/image1.png"/>' +
    '<Relationship Id="rIdChart" Type="' + officeRelationshipNamespace + '/chart" Target="charts/chart1.xml"/>' +
    '<Relationship Id="rIdObject" Type="' + officeRelationshipNamespace + '/oleObject" Target="embeddings/object1.bin"/>' +
    '<Relationship Id="rIdCustom" Type="' + officeRelationshipNamespace + '/customXml" Target="../customXml/item1.xml"/>' +
    '<Relationship Id="rIdExternal" Type="' + officeRelationshipNamespace + '/hyperlink" Target="' + externalLinkTarget + '" TargetMode="External"/>' +
    '</Relationships>');

  zip.file('word/document.xml',
    '<w:document xmlns:w="' + wordNamespace + '"><w:body>' +
      '<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:t>Original body</w:t></w:r></w:p>' +
      '<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader" xmlns:r="' + officeRelationshipNamespace + '"/>' +
      '<w:footerReference w:type="default" r:id="rIdFooter" xmlns:r="' + officeRelationshipNamespace + '"/></w:sectPr>' +
    '</w:body></w:document>');

  zip.file('word/styles.xml',
    '<w:styles xmlns:w="' + wordNamespace + '"><w:style w:type="paragraph" w:styleId="Normal">' +
    '<w:name w:val="Normal"/><w:rPr><w:color w:val="112233"/></w:rPr></w:style></w:styles>');
  zip.file('word/numbering.xml',
    '<w:numbering xmlns:w="' + wordNamespace + '"><w:abstractNum w:abstractNumId="1">' +
    '<w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>' +
    '</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num></w:numbering>');
  zip.file('word/comments.xml',
    '<w:comments xmlns:w="' + wordNamespace + '"><w:comment w:id="0" w:author="Fixture">' +
    '<w:p><w:r><w:t>Keep this review comment</w:t></w:r></w:p></w:comment></w:comments>');
  zip.file('word/footnotes.xml',
    '<w:footnotes xmlns:w="' + wordNamespace + '"><w:footnote w:id="1">' +
    '<w:p><w:r><w:t>Keep this footnote</w:t></w:r></w:p></w:footnote></w:footnotes>');
  zip.file('word/endnotes.xml',
    '<w:endnotes xmlns:w="' + wordNamespace + '"><w:endnote w:id="1">' +
    '<w:p><w:r><w:t>Keep this endnote</w:t></w:r></w:p></w:endnote></w:endnotes>');
  zip.file('word/header1.xml',
    '<w:hdr xmlns:w="' + wordNamespace + '"><w:p><w:r><w:t>Keep this header</w:t></w:r></w:p></w:hdr>');
  zip.file('word/footer1.xml',
    '<w:ftr xmlns:w="' + wordNamespace + '"><w:p><w:r><w:t>Keep this footer</w:t></w:r></w:p></w:ftr>');
  zip.file('word/media/image1.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]));
  zip.file('word/charts/chart1.xml', '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart/></c:chartSpace>');
  zip.file('word/embeddings/object1.bin', Buffer.from([0, 1, 2, 3, 4, 5]));
  zip.file('customXml/item1.xml', '<fixture><opaque>Keep this unrelated custom XML</opaque></fixture>');

  try {
    const original = await zip.generateAsync({ type: 'nodebuffer' });
    await fs.writeFile(sourcePath, original);
    const store = new DocxPackageStore(userData);
    const imported = await openOfficeFile(sourcePath, {
      retainDocxPackage: bytes => store.store(bytes),
      retainDocxModel: (id, model) => store.storeModel(id, model)
    });

    assert.equal(imported.kind, 'pages');
    assert.match(imported.html, /Original body/);
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'comments'));
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'headers-footers'));
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'footnotes'));
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'endnotes'));
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'pictures'));
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'charts'));
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'embedded-objects'));
    assert.ok(imported.docxLossReport.findings.some(item => item.code === 'external-relationships'));
    assert.equal(JSON.stringify(imported.docxLossReport).includes(externalLinkTarget), false);

    const model = await store.readModel(imported.docxSourceId);
    const bindings = createDocxSourceParagraphBindings(model, [{
      kind: 'paragraph',
      tagName: 'p',
      text: 'Original body',
      simpleText: true
    }]);
    assert.equal(bindings.supported, true, bindings.reason || 'Expected a simple body paragraph mapping');
    const projection = [{
      kind: 'paragraph',
      tagName: 'p',
      text: 'Updated body',
      simpleText: true,
      sourceParagraphIndex: bindings.bindings[0].sourceParagraphIndex
    }];
    const mapped = buildDocxTextEditsFromProjection(model, projection);
    assert.equal(mapped.supported, true, mapped.reason || 'Expected one supported body text edit');
    assert.deepEqual(mapped.edits, [{
      paragraphIndex: 0,
      runIndex: 0,
      expectedText: 'Original body',
      text: 'Updated body'
    }]);

    const exported = await exportOfficeFile({
      kind: 'pages',
      title: 'Edited while preserving unsupported package parts',
      docxSourceId: imported.docxSourceId,
      docxSourceUnchanged: false,
      docxSourceLayoutUnchanged: true,
      docxTextEdits: mapped.edits
    }, outputPath, { docxPackageStore: store });

    assert.equal(exported.appliedDocxTextTransaction, true);
    assert.equal(exported.changedRunCount, 1);
    assert.deepEqual(await store.read(imported.docxSourceId), original);

    const originalZip = await JSZip.loadAsync(original);
    const outputBytes = await fs.readFile(outputPath);
    const outputZip = await JSZip.loadAsync(outputBytes);
    const mainXml = await outputZip.file('word/document.xml').async('string');
    assert.match(mainXml, /<w:t>Updated body<\/w:t>/);

    const preservedParts = [
      '[Content_Types].xml',
      '_rels/.rels',
      'word/_rels/document.xml.rels',
      'word/styles.xml',
      'word/numbering.xml',
      'word/comments.xml',
      'word/footnotes.xml',
      'word/endnotes.xml',
      'word/header1.xml',
      'word/footer1.xml',
      'word/media/image1.png',
      'word/charts/chart1.xml',
      'word/embeddings/object1.bin',
      'customXml/item1.xml'
    ];
    for (const name of preservedParts) {
      assert.deepEqual(
        await outputZip.file(name).async('nodebuffer'),
        await originalZip.file(name).async('nodebuffer'),
        name
      );
    }

    const reopened = await openOfficeFile(outputPath);
    assert.match(reopened.html, /Updated body/);
    assert.ok(reopened.docxLossReport.findings.some(item => item.code === 'comments'));
    assert.ok(reopened.docxLossReport.findings.some(item => item.code === 'headers-footers'));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});



test('Brightdesk project save and reopen retains anchored Pages review comments', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-review-comments-project-'));
  const filePath = path.join(directory, 'review-comments.bdesk');
  const reviewComments = {
    schemaVersion: 1,
    threads: [{
      id: 'pages-thread-project',
      anchor: {
        kind: 'text-range',
        blockId: 'pages-block-introduction',
        startOffset: 0,
        endOffset: 6,
        quote: 'Report',
        prefix: '',
        suffix: ' text'
      },
      resolved: false,
      createdAt: '2026-12-08T08:00:00.000Z',
      updatedAt: '2026-12-08T08:00:00.000Z',
      messages: [{
        id: 'pages-message-project',
        text: 'Please check this heading.',
        createdAt: '2026-12-08T08:00:00.000Z'
      }]
    }]
  };
  try {
    await exportOfficeFile({
      project: { title: 'Review project', docs: { pages: { title: 'Report', html: '<p>Report text</p>', reviewComments } } }
    }, filePath);
    const reopened = await openOfficeFile(filePath);
    assert.deepEqual(reopened.docs.pages.reviewComments, reviewComments);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('Brightdesk project rejects malformed anchored Pages review comments', () => {
  const project = {
    docs: {
      pages: {
        title: 'Invalid review data',
        html: '<p>Report</p>',
        reviewComments: {
          schemaVersion: 1,
          threads: [{
            id: 'pages-thread-invalid',
            anchor: {
              kind: 'text-range',
              blockId: '../outside',
              startOffset: 0,
              endOffset: 6,
              quote: 'Report',
              prefix: '',
              suffix: ''
            },
            resolved: false,
            createdAt: '2026-12-08T08:00:00.000Z',
            updatedAt: '2026-12-08T08:00:00.000Z',
            messages: [{ id: 'pages-message-invalid', text: 'Unsafe anchor.', createdAt: '2026-12-08T08:00:00.000Z' }]
          }]
        }
      }
    }
  };
  assert.throws(() => validateProject(project), /anchored review comments/i);
});


test('Word comments import as Pages Review threads and export back into the retained DOCX package', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-comments-roundtrip-'));
  const userData = path.join(directory, 'user-data');
  const sourcePath = path.join(directory, 'source.docx');
  const outputPath = path.join(directory, 'updated.docx');
  const rels = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>' +
    '</Types>');
  zip.file('_rels/.rels',
    '<Relationships xmlns="' + rels + '"><Relationship Id="rIdOffice" Type="' + office + '/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml',
    '<w:document xmlns:w="' + word + '"><w:body><w:p>' +
    '<w:commentRangeStart w:id="9"/><w:r><w:t>Original content</w:t></w:r>' +
    '<w:commentRangeEnd w:id="9"/><w:r><w:commentReference w:id="9"/></w:r>' +
    '</w:p><w:sectPr/></w:body></w:document>');
  zip.file('word/_rels/document.xml.rels',
    '<Relationships xmlns="' + rels + '"><Relationship Id="rIdComments" Type="' + office + '/comments" Target="comments.xml"/></Relationships>');
  zip.file('word/comments.xml',
    '<w:comments xmlns:w="' + word + '"><w:comment w:id="9" w:author="Alex" w:date="2026-12-08T03:30:00Z">' +
    '<w:p><w:r><w:t>Check this paragraph.</w:t></w:r></w:p></w:comment></w:comments>');

  try {
    await fs.writeFile(sourcePath, await zip.generateAsync({ type: 'nodebuffer' }));
    const packageStore = new DocxPackageStore(userData);
    const imported = await openOfficeFile(sourcePath, {
      retainDocxPackage: bytes => packageStore.store(bytes)
    });
    assert.equal(imported.docxImportedComments.length, 1);
    assert.equal(imported.docxImportedComments[0].sourceCommentId, '9');
    assert.equal(imported.docxImportedComments[0].quote, 'Original content');
    assert.equal(imported.docxImportedComments[0].author, 'Alex');
    assert.equal(imported.docxLossReport.findings.some(item => item.code === 'comments'), false);

    const exported = await exportOfficeFile({
      kind: 'pages',
      title: 'Updated document',
      docxSourceId: imported.docxSourceId,
      docxSourceUnchanged: true,
      docxReviewComments: [{
        sourceCommentId: '9',
        paragraphIndex: 0,
        startOffset: 0,
        endOffset: 16,
        quote: 'Original content',
        author: 'Alex',
        text: 'Updated review note.\n\nBrightdesk: I have replied.',
        createdAt: '2026-12-08T03:30:00.000Z'
      }]
    }, outputPath, { docxPackageStore: packageStore });

    assert.equal(exported.appliedDocxReviewComments, true);
    assert.equal(exported.updatedCommentCount, 1);
    const resultZip = await JSZip.loadAsync(await fs.readFile(outputPath));
    const resultComment = await resultZip.file('word/comments.xml').async('string');
    assert.match(resultComment, /Updated review note\./);
    assert.match(resultComment, /Brightdesk: I have replied\./);

    const reopened = await openOfficeFile(outputPath);
    assert.equal(reopened.docxImportedComments.length, 1);
    assert.equal(reopened.docxImportedComments[0].sourceCommentId, '9');
    assert.equal(reopened.docxImportedComments[0].quote, 'Original content');
    assert.equal(reopened.docxImportedComments[0].text, 'Updated review note.\\n\\nBrightdesk: I have replied.');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
