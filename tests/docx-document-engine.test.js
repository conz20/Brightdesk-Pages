'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openOfficeFile } = require('../src/file-service');
const { readDocxAsHtml } = require('../src/docx-document-engine');
const { DocumentEngineProcess, resolveDocumentEnginePath } = require('../src/document-engine-process');
const { makeNestedTableDocx } = require('../scripts/nested-table-docx');

const REFUSED = /could not build a structured preview/;
let directory;

test.beforeEach(t => {
  t.mock.method(console, 'warn', () => {});
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pages-another-way-'));
});
test.afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

async function open(bytes, readDocxAnotherWay) {
  const filePath = path.join(directory, 'Report.docx');
  fs.writeFileSync(filePath, bytes);
  return openOfficeFile(filePath, { product: 'pages', readDocxAnotherWay });
}

function fakeEngine(html, failOn) {
  const calls = [];
  const received = [];
  return {
    calls,
    received,
    start: async () => {},
    request: async (operation, payload) => {
      calls.push(operation);
      if (operation === failOn) throw new Error('The test engine stopped.');
      if (operation === 'document.importDocx.chunk') received.push(Buffer.from(payload.dataBase64, 'base64'));
      if (operation === 'document.importDocx.finish') return { documentId: 'pages-doc-000001' };
      return operation === 'document.exportHtml' ? { html } : {};
    }
  };
}

test('a Word file that JavaScript cannot read is opened the other way, with a plain notice', async () => {
  const asked = [];

  const opened = await open(await makeNestedTableDocx(), async (bytes, title) => {
    asked.push(title);
    return '<p>From the engine</p>';
  });

  assert.deepEqual(asked, ['Report']);
  assert.equal(opened.html, '<p>From the engine</p>');
  assert.ok(opened.importWarnings.some(message => /simpler way to read this Word file/.test(message)));
  assert.ok(!opened.importWarnings.some(message => /Rust|engine|native/i.test(message)));
});

test('an ordinary Word file never needs the other way', async () => {
  let asked = 0;

  const opened = await open(await makeNestedTableDocx({ depth: 1 }), async () => {
    asked += 1;
  });

  assert.match(opened.html, /Innermost text/);
  assert.equal(asked, 0);
});

test('the usual message is shown when the other way fails too, or is not there', async () => {
  const bytes = await makeNestedTableDocx();
  const fail = async () => {
    throw new Error('The test engine stopped.');
  };

  await assert.rejects(open(bytes, fail), REFUSED);
  await assert.rejects(open(bytes), REFUSED);
});

test('a file refused as unsafe is never tried the other way', async () => {
  let asked = 0;
  const bytes = await makeNestedTableDocx({
    prolog: '<!DOCTYPE d [<!ENTITY x "y">]>'
  });

  await assert.rejects(
    open(bytes, async () => {
      asked += 1;
      return '<p>unsafe</p>';
    }),
    REFUSED
  );

  assert.equal(asked, 0);
});

test('text from the other way keeps the usual document size limit', async () => {
  const huge = `<p>${'a'.repeat(60 * 1024 * 1024)}</p>`;

  await assert.rejects(
    open(await makeNestedTableDocx(), async () => huge),
    /limit|large|exceed/i
  );
});

test('the engine receives the whole file in order, and only the body comes back', async () => {
  const bytes = crypto.randomBytes(600 * 1024);
  const engine = fakeEngine('<html><head><style>p{}</style></head><body>\n<p>Text</p>\n</body></html>');

  const html = await readDocxAsHtml(engine, bytes, 'Report');

  assert.equal(html, '<p>Text</p>');
  assert.ok(Buffer.concat(engine.received).equals(bytes));
  assert.equal(engine.calls.at(-1), 'document.close');
});

test('a failed transfer is cancelled and a failed export is closed', async () => {
  const during = fakeEngine('', 'document.importDocx.chunk');
  const after = fakeEngine('', 'document.exportHtml');

  await assert.rejects(readDocxAsHtml(during, Buffer.from('x'), 'R'), /stopped/);
  await assert.rejects(readDocxAsHtml(after, Buffer.from('x'), 'R'), /stopped/);

  assert.equal(during.calls.at(-1), 'document.importDocx.cancel');
  assert.equal(after.calls.at(-1), 'document.close');
});

const enginePath = (() => {
  try {
    const found = resolveDocumentEnginePath({
      isPackaged: false,
      projectRoot: path.join(__dirname, '..'),
      platform: process.platform,
      arch: process.arch
    });
    return fs.existsSync(found) ? found : null;
  } catch {
    return null;
  }
})();

test('the real Rust engine opens a file that JavaScript cannot', { skip: !enginePath && 'the engine is not built here' }, async () => {
  const engine = new DocumentEngineProcess({ executablePath: enginePath });
  try {
    const opened = await open(await makeNestedTableDocx(), (bytes, title) => readDocxAsHtml(engine, bytes, title));

    assert.match(opened.html, /Innermost text/);
    assert.match(opened.html, /Table 14/);
    assert.doesNotMatch(opened.html, /<style|<head/);
  } finally {
    engine.close();
  }
});

test(
  'nesting deep enough to break the engine still ends in the usual message',
  { skip: !enginePath && 'the engine is not built here' },
  async () => {
    const engine = new DocumentEngineProcess({ executablePath: enginePath });
    try {
      const bytes = await makeNestedTableDocx({ depth: 20_000 });
      await assert.rejects(
        open(bytes, (data, title) => readDocxAsHtml(engine, data, title)),
        REFUSED
      );
    } finally {
      engine.close();
    }
  }
);
