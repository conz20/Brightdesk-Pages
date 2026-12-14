'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  PagesWordcraftModelStore,
  MAX_PAGES_WORDCRAFT_MODEL_FILE_BYTES
} = require('../src/pages-wordcraft-model-store');

async function withStore(run, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pages-wordcraft-'));
  try { await run(new PagesWordcraftModelStore(directory, options), directory); }
  finally { await fs.rm(directory, { recursive: true, force: true }); }
}

function documentId() {
  return '8b4b4a44-2cb7-4d6b-8b88-74e0a6483a55';
}

function secondDocumentId() {
  return '9c5c5b55-3dc8-4e7c-9c99-85f1b7594b66';
}

function sampleModel(text = 'Hello from WordCraft') {
  return {
    body: [{ kind: 'para', text, runs: [{ len: Buffer.byteLength(text), props: {} }] }],
    parts: {},
    styles: {},
    numbering: {}
  };
}

test('Pages WordCraft model store retains a model beside the stable Pages document identity', async () => {
  await withStore(async store => {
    const sourceHtml = '<p>Hello from Pages</p>';
    const model = sampleModel();
    await store.write({ documentId: documentId(), sourceHtml, model });
    const saved = await store.read(documentId(), sourceHtml);

    assert.deepEqual(saved.model, model);
    assert.equal(saved.schemaVersion, 1);\n    assert.equal(saved.modelFormatVersion, 1);
    assert.match(saved.sourceHtmlSha256, /^[a-f0-9]{64}$/);
    assert.match(saved.modelSha256, /^[a-f0-9]{64}$/);
    assert.equal(saved.documentId, documentId());
  });
});

test('Pages WordCraft model store returns a cache miss when the Pages HTML has changed', async () => {
  await withStore(async store => {
    await store.write({ documentId: documentId(), sourceHtml: '<p>Before</p>', model: sampleModel('Before') });
    assert.equal(await store.read(documentId(), '<p>After</p>'), null);
  });
});

test('Pages WordCraft model store replaces a stale model for the same Pages document', async () => {
  await withStore(async store => {
    await store.write({ documentId: documentId(), sourceHtml: '<p>Before</p>', model: sampleModel('Before') });
    await store.write({ documentId: documentId(), sourceHtml: '<p>After</p>', model: sampleModel('After') });

    assert.equal(await store.read(documentId(), '<p>Before</p>'), null);
    assert.deepEqual((await store.read(documentId(), '<p>After</p>')).model, sampleModel('After'));
  });
});

test('Pages WordCraft model store rejects invalid document identities, source HTML and document models', async () => {
  await withStore(async store => {
    await assert.rejects(store.write({ documentId: '../escape', sourceHtml: '<p>x</p>', model: sampleModel() }), /document identifier/i);
    await assert.rejects(store.write({ documentId: documentId(), sourceHtml: '', model: sampleModel() }), /source HTML/i);
    await assert.rejects(store.write({ documentId: documentId(), sourceHtml: '<p>x</p>', model: { body: 'not blocks' } }), /document model/i);
  });
});

test('Pages WordCraft model store rejects unsafe object keys and excessive nesting', async () => {
  await withStore(async store => {
    const unsafe = sampleModel();
    Object.defineProperty(unsafe, '__proto__', { value: { polluted: true }, enumerable: true });
    await assert.rejects(store.write({ documentId: documentId(), sourceHtml: '<p>x</p>', model: unsafe }), /unsafe|invalid/i);

    const deep = sampleModel();
    let cursor = deep.body[0];
    for (let index = 0; index < 70; index++) {
      cursor.child = {};
      cursor = cursor.child;
    }
    await assert.rejects(store.write({ documentId: documentId(), sourceHtml: '<p>x</p>', model: deep }), /depth|complexity/i);
  });
});

test('Pages WordCraft model store enforces the per-model byte limit', async () => {
  await withStore(async store => {
    const large = sampleModel('x'.repeat(MAX_PAGES_WORDCRAFT_MODEL_FILE_BYTES));
    await assert.rejects(store.write({ documentId: documentId(), sourceHtml: '<p>x</p>', model: large }), /size limit|too large/i);
  });
});

test('Pages WordCraft model store rejects a modified cache rather than returning unverified model data', async () => {
  await withStore(async store => {
    await store.write({ documentId: documentId(), sourceHtml: '<p>Source</p>', model: sampleModel() });
    await fs.writeFile(store.filePath(documentId()), JSON.stringify({ schemaVersion: 1, model: sampleModel() }));
    await assert.rejects(store.read(documentId(), '<p>Source</p>'), /integrity|metadata|invalid/i);
  });
});

test('Pages WordCraft model store rejects symbolic-link cache files', async () => {
  await withStore(async store => {
    await store.write({ documentId: documentId(), sourceHtml: '<p>Source</p>', model: sampleModel() });
    const target = path.join(path.dirname(store.filePath(documentId())), 'target.json');
    await fs.writeFile(target, JSON.stringify({ safe: true }));
    await fs.unlink(store.filePath(documentId()));
    await fs.symlink(target, store.filePath(documentId()));
    await assert.rejects(store.read(documentId(), '<p>Source</p>'), /symbolic link|regular file/i);
  });
});

test('Pages WordCraft model store enforces aggregate local storage and deletes a cached model', async () => {
  await withStore(async store => {
    await store.write({ documentId: documentId(), sourceHtml: '<p>First</p>', model: sampleModel('First') });
    assert.ok(await store.readDirectoryUsage() > 0);
    await assert.rejects(
      store.write({ documentId: secondDocumentId(), sourceHtml: '<p>Second</p>', model: sampleModel('Second') }),
      /storage limit|cache is full/i
    );
    assert.equal(await store.remove(documentId()), true);
    assert.equal(await store.remove(documentId()), false);
    assert.equal(await store.readDirectoryUsage(), 0);
  }, { maxTotalBytes: 600 });
});


test('Pages WordCraft model cache expires when page size or orientation changes', async () => {
  await withStore(async store => {
    const pageSettings = { size: 'A4', orientation: 'portrait', margin: 'normal' };
    await store.write({
      documentId: documentId(),
      sourceHtml: '<p>Page layout</p>',
      pageSettings,
      model: sampleModel('Page layout')
    });
    assert.deepEqual(
      (await store.read(documentId(), '<p>Page layout</p>', pageSettings)).model,
      sampleModel('Page layout')
    );
    assert.equal(await store.read(documentId(), '<p>Page layout</p>', { ...pageSettings, orientation: 'landscape' }), null);
  });
});


test('Pages WordCraft model store invalidates a cache from an unsupported model format version', async () => {
  await withStore(async store => {
    const sourceHtml = '<p>Older model</p>';
    await store.write({ documentId: documentId(), sourceHtml, model: sampleModel('Older model') });
    const filePath = store.filePath(documentId());
    const record = JSON.parse(await fs.readFile(filePath, 'utf8'));
    record.modelFormatVersion = 0;
    await fs.writeFile(filePath, JSON.stringify(record));
    assert.equal(await store.read(documentId(), sourceHtml), null);
  });
});


test('Pages WordCraft model store fingerprints normalized page settings, not renderer-supplied extras', async () => {
  await withStore(async store => {
    await store.write({
      documentId: documentId(),
      sourceHtml: '<p>Normalized layout</p>',
      pageSettings: { size: 'A3', orientation: 'sideways', margin: 'huge', ignored: 'value' },
      model: sampleModel('Normalized layout')
    });
    const cached = await store.read(documentId(), '<p>Normalized layout</p>', {
      size: 'A4', orientation: 'portrait', margin: 'normal'
    });
    assert.deepEqual(cached.model, sampleModel('Normalized layout'));
  });
});
