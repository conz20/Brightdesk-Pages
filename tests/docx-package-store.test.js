'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  DocxPackageStore,
  assertPackageId
} = require('../src/docx-package-store');

async function withStore(run, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-store-'));
  try { await run(new DocxPackageStore(directory, options), directory); }
  finally { await fs.rm(directory, { recursive: true, force: true }); }
}

test('DOCX package store persists a content-addressed copy and reads it back', async () => {
  await withStore(async (store, directory) => {
    const bytes = Buffer.from('original DOCX bytes');
    const id = await store.store(bytes);
    assert.match(id, /^[a-f0-9]{64}$/);
    assert.equal(await store.has(id), true);
    assert.deepEqual(await store.read(id), bytes);
    const info = await fs.stat(path.join(directory, 'docx-packages', `${id}.docx`));
    assert.equal(info.size, bytes.length);
  });
});

test('DOCX package store deduplicates identical source packages', async () => {
  await withStore(async (store, directory) => {
    const bytes = Buffer.from('same package');
    const first = await store.store(bytes);
    const second = await store.store(bytes);
    assert.equal(first, second);
    const entries = await fs.readdir(path.join(directory, 'docx-packages'));
    assert.deepEqual(entries, [`${first}.docx`]);
  });
});

test('DOCX package store rejects malformed identifiers and invalid source bytes', async () => {
  await withStore(async store => {
    assert.throws(() => assertPackageId('../outside'), /identifier/);
    await assert.rejects(store.read('../outside'), /identifier/);
    await assert.rejects(store.store('not bytes'), /empty or exceeds/);
    await assert.rejects(store.store(Buffer.alloc(0)), /empty or exceeds/);
  });
});

test('DOCX package store enforces the per-file and aggregate local retention limits', async () => {
  await withStore(async store => {
    await assert.rejects(store.store(Buffer.alloc(9)), /retention limit/);
  }, { maxFileBytes: 8, maxTotalBytes: 10 });
  await withStore(async store => {
    await store.store(Buffer.from('123456'));
    await assert.rejects(store.store(Buffer.from('abcdef')), /retention is full/);
  }, { maxFileBytes: 8, maxTotalBytes: 10 });
});

test('DOCX package store rejects content modified after retention', async () => {
  await withStore(async (store, directory) => {
    const id = await store.store(Buffer.from('original'));
    await fs.writeFile(path.join(directory, 'docx-packages', `${id}.docx`), 'modified');
    await assert.rejects(store.read(id), /integrity check/);
  });
});

test('DOCX package store rejects a symbolic-link storage folder', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-store-link-'));
  try {
    const target = path.join(directory, 'target');
    const link = path.join(directory, 'linked-user-data');
    await fs.mkdir(target);
    await fs.mkdir(link);
    await fs.symlink(target, path.join(link, 'docx-packages'));
    await assert.rejects(new DocxPackageStore(link).store(Buffer.from('bytes')), /real directory/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});


test('DOCX package store serializes concurrent imports against the aggregate storage limit', async () => {
  await withStore(async store => {
    const results = await Promise.allSettled([
      store.store(Buffer.from('123456')),
      store.store(Buffer.from('abcdef'))
    ]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter(result => result.status === 'rejected').length, 1);
    assert.equal(await store.readDirectoryUsage(), 6);
  }, { maxFileBytes: 8, maxTotalBytes: 10 });
});

test('DOCX package store copies caller-owned bytes before asynchronous retention', async () => {
  await withStore(async store => {
    const expected = Buffer.from('mutable input');
    const source = new Uint8Array(expected);
    const pending = store.store(source);
    source.fill(0);
    const id = await pending;
    assert.deepEqual(await store.read(id), expected);
  });
});


function sampleWordprocessingModel() {
  return {
    schemaVersion: 1,
    conformance: 'transitional',
    mainDocumentPart: 'word/document.xml',
    body: { blocks: [], sections: [], finalSection: null, plainText: '' },
    styles: [],
    numbering: { abstractNumbers: [], instances: [] },
    relationships: []
  };
}

test('DOCX package store retains a validated WordprocessingML model beside its source package', async () => {
  await withStore(async store => {
    const id = await store.store(Buffer.from('source package bytes'));
    const model = sampleWordprocessingModel();
    assert.equal(await store.storeModel(id, model), id);
    assert.equal(await store.hasModel(id), true);
    assert.deepEqual(await store.readModel(id), model);
    assert.equal(await fs.stat(store.modelPath(id)).then(info => info.isFile()), true);
  });
});

test('DOCX model retention requires a matching retained source package and a valid model', async () => {
  await withStore(async store => {
    await assert.rejects(store.storeModel('a'.repeat(64), sampleWordprocessingModel()), /ENOENT/);
    const id = await store.store(Buffer.from('source package bytes'));
    await assert.rejects(store.storeModel(id, { schemaVersion: 9 }), /unsupported or incomplete structure/i);
  });
});

test('DOCX model store rejects a modified sidecar and never returns unverified model data', async () => {
  await withStore(async store => {
    const id = await store.store(Buffer.from('source package bytes'));
    await store.storeModel(id, sampleWordprocessingModel());
    await fs.writeFile(store.modelPath(id), JSON.stringify({
      schemaVersion: 1,
      sourcePackageId: id,
      modelSha256: '0'.repeat(64),
      model: sampleWordprocessingModel()
    }));
    await assert.rejects(store.readModel(id), /integrity check/i);
    await assert.rejects(store.hasModel(id), /integrity check/i);
  });
});


test('DOCX model storage accounts for multiple retained model sidecars', async () => {
  await withStore(async store => {
    const firstId = await store.store(Buffer.from('first source package'));
    const secondId = await store.store(Buffer.from('second source package'));
    await store.storeModel(firstId, sampleWordprocessingModel());
    await store.storeModel(secondId, sampleWordprocessingModel());

    const usage = await store.readModelDirectoryUsage();
    assert.ok(usage > 0);
    assert.equal(await store.hasModel(firstId), true);
    assert.equal(await store.hasModel(secondId), true);
  });
});
