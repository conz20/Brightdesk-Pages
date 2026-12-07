'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { RecentDocumentsService, MAX_RECENT_DOCUMENTS, MAX_PINNED_DOCUMENTS } = require('../src/recent-documents');

async function withRecentService(run, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-recents-'));
  try { await run(new RecentDocumentsService(directory, options), directory); }
  finally { await fs.rm(directory, { recursive: true, force: true }); }
}

async function createDocument(directory, name, contents = 'Local test document') {
  const filePath = path.join(directory, name);
  await fs.writeFile(filePath, contents, 'utf8');
  return filePath;
}

test('recent documents are stored locally and list only safe display metadata', async () => {
  await withRecentService(async (service, directory) => {
    const filePath = await createDocument(directory, 'Quarterly report.docx');
    const saved = await service.addRecent(filePath);
    const listed = await service.listRecent();

    assert.equal(saved.displayName, 'Quarterly report.docx');
    assert.equal(listed.length, 1);
    assert.deepEqual(listed[0], {
      id: saved.id,
      displayName: 'Quarterly report.docx',
      fileType: 'DOCX',
      openedAt: listed[0].openedAt,
      pinned: false,
      available: true
    });
    assert.ok(!Object.hasOwn(listed[0], 'filePath'));
    assert.equal(await service.resolvePath(saved.id), await fs.realpath(filePath));
    const stored = JSON.parse(await fs.readFile(path.join(directory, 'recent-documents', 'index.json'), 'utf8'));
    assert.equal(stored.schemaVersion, 1);
    assert.equal(stored.entries[0].filePath, await fs.realpath(filePath));
  });
});

test('opening a recent document refreshes its timestamp without losing its pin', async () => {
  let now = new Date('2026-12-01T00:00:00.000Z');
  await withRecentService(async (service, directory) => {
    const filePath = await createDocument(directory, 'Notes.txt');
    const saved = await service.addRecent(filePath);
    await service.setPinned(saved.id, true);
    now = new Date('2026-12-02T00:00:00.000Z');
    const reopened = await service.addRecent(filePath);
    const [listed] = await service.listRecent();

    assert.equal(reopened.id, saved.id);
    assert.equal(listed.pinned, true);
    assert.equal(listed.openedAt, now.toISOString());
  }, { now: () => now });
});

test('pinned recent documents are sorted before other recent files and pin limits are enforced', async () => {
  await withRecentService(async (service, directory) => {
    const older = await service.addRecent(await createDocument(directory, 'Older.docx'));
    const newer = await service.addRecent(await createDocument(directory, 'Newer.docx'));
    await service.setPinned(older.id, true);

    const listed = await service.listRecent();
    assert.deepEqual(listed.map(item => item.displayName), ['Older.docx', 'Newer.docx']);
    await service.setPinned(newer.id, true).then(
      () => assert.fail('pin limit should reject another pinned item'),
      error => assert.match(error.message, /pin up to 1/i)
    );
    assert.equal(MAX_PINNED_DOCUMENTS >= 1, true);
  }, { maxPinned: 1 });
});

test('recent documents can be unpinned, removed and completely cleared', async () => {
  await withRecentService(async (service, directory) => {
    const first = await service.addRecent(await createDocument(directory, 'First.md'));
    const second = await service.addRecent(await createDocument(directory, 'Second.html'));
    assert.equal(await service.setPinned(first.id, true), true);
    assert.equal(await service.setPinned(first.id, false), true);
    assert.equal(await service.removeRecent(second.id), true);
    assert.equal(await service.removeRecent(second.id), false);
    assert.equal((await service.listRecent()).length, 1);
    assert.equal(await service.clearRecent(), true);
    assert.deepEqual(await service.listRecent(), []);
    assert.equal(await service.resolvePath(first.id), null);
  });
});

test('recent history remains bounded to the configured maximum', async () => {
  await withRecentService(async (service, directory) => {
    for (let index = 0; index < 4; index++) {
      await service.addRecent(await createDocument(directory, `File ${index}.txt`));
    }
    const listed = await service.listRecent();
    assert.equal(listed.length, 2);
    assert.deepEqual(listed.map(item => item.displayName), ['File 3.txt', 'File 2.txt']);
    assert.equal(MAX_RECENT_DOCUMENTS >= 2, true);
  }, { maxEntries: 2 });
});

test('missing recent documents are marked unavailable and cannot be opened', async () => {
  await withRecentService(async (service, directory) => {
    const filePath = await createDocument(directory, 'Missing.docx');
    const saved = await service.addRecent(filePath);
    await fs.unlink(filePath);
    const [listed] = await service.listRecent();
    assert.equal(listed.available, false);
    assert.equal(await service.resolvePath(saved.id), null);
  });
});

test('recent documents reject invalid IDs, directories and non-absolute paths', async () => {
  await withRecentService(async (service, directory) => {
    await assert.rejects(service.addRecent(directory), /regular file/i);
    await assert.rejects(service.addRecent('relative.docx'), /path is invalid/i);
    await assert.rejects(service.resolvePath('../outside'), /identifier/i);
    await assert.rejects(service.setPinned('not-an-id', true), /identifier/i);
    await assert.rejects(service.removeRecent('not-an-id'), /identifier/i);
    await assert.rejects(service.setPinned('a'.repeat(64), 'yes'), /true or false/i);
  });
});

test('corrupt recent history is not silently overwritten', async () => {
  await withRecentService(async (service, directory) => {
    const folder = path.join(directory, 'recent-documents');
    await fs.mkdir(folder, { recursive: true });
    const index = path.join(folder, 'index.json');
    await fs.writeFile(index, '{not json', 'utf8');

    await assert.rejects(service.listRecent(), /invalid JSON/i);
    await assert.rejects(service.addRecent(await createDocument(directory, 'New.docx')), /invalid JSON/i);
    assert.equal(await fs.readFile(index, 'utf8'), '{not json');
  });
});


test('recent history does not follow a file path replaced by a symbolic link', async () => {
  if (process.platform === 'win32') return;
  await withRecentService(async (service, directory) => {
    const original = await createDocument(directory, 'Original.docx');
    const unrelated = await createDocument(directory, 'Unrelated.docx', 'Different local file');
    const saved = await service.addRecent(original);
    await fs.unlink(original);
    await fs.symlink(unrelated, original);

    const [listed] = await service.listRecent();
    assert.equal(listed.available, false);
    assert.equal(await service.resolvePath(saved.id), null);
  });
});


test('simultaneous Recent updates are serialised without losing files', async () => {
  let tick = 0;
  await withRecentService(async (service, directory) => {
    const files = await Promise.all(
      Array.from({ length: 8 }, (_, index) => createDocument(directory, `Concurrent ${index}.txt`))
    );
    await Promise.all(files.map(filePath => service.addRecent(filePath)));
    const listed = await service.listRecent();

    assert.equal(listed.length, 8);
    assert.equal(listed[0].displayName, 'Concurrent 7.txt');
    assert.equal(listed[7].displayName, 'Concurrent 0.txt');
  }, { now: () => new Date(Date.UTC(2026, 11, 1, 0, 0, tick++)) });
});
