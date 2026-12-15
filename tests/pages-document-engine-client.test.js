'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createClient, requiredOperations } = require('../src/pages-document-engine-client');

function readyBridge(overrides = {}) {
  const calls = [];
  const bridge = {
    getDocumentEngineCapabilities: async () => ({
      protocolVersion: 1,
      state: 'ready',
      enabled: true,
      operations: requiredOperations.slice(),
      reason: null
    }),
    createNativeDocument: async payload => { calls.push(['create', payload]); return { documentId: 'pages-doc-000001', title: payload.title }; },
    openNativeDocument: async payload => { calls.push(['open', payload]); return { documentId: 'pages-doc-000002', title: payload.title }; },
    snapshotNativeDocument: async payload => { calls.push(['snapshot', payload]); return { model: { body: [] } }; },
    replaceNativeDocumentText: async payload => { calls.push(['replaceText', payload]); return { changed: true }; },
    undoNativeDocument: async payload => { calls.push(['undo', payload]); return { changed: true }; },
    redoNativeDocument: async payload => { calls.push(['redo', payload]); return { changed: true }; },
    closeNativeDocument: async payload => { calls.push(['close', payload]); return { closed: true }; },
    importNativeDocxDocument: async payload => { calls.push(['importDocx', payload]); return { documentId: 'pages-doc-000003', title: payload.title, importedFrom: 'docx' }; },
    layoutNativeDocument: async payload => { calls.push(['layout', payload]); return { pageCount: 1 }; },
    renderNativeDocumentPage: async payload => { calls.push(['render', payload]); return { mediaType: 'image/png' }; },
    exportNativeDocxDocument: async payload => { calls.push(['exportDocx', payload]); return { exportedWordCraftDocx: true, bytes: 2048, sha256: 'a'.repeat(64) }; },
    ...overrides
  };
  return { bridge, calls };
}

test('exports the active WordCraft document as a validated DOCX package for Microsoft Word', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  await client.createDocument({ title: 'Word handoff', text: 'Hello' });
  const exported = await client.exportDocxDocument({ title: 'Word handoff' });
  assert.equal(exported.exportedWordCraftDocx, true);
  assert.equal(exported.bytes, 2048);
  assert.deepEqual(calls.at(-1), ['exportDocx', { documentId: client.getActiveDocumentId(), title: 'Word handoff' }]);
});

test('Pages client keeps a disabled sidecar unavailable without calling document operations', async () => {
  let creates = 0;
  const { bridge } = readyBridge({
    getDocumentEngineCapabilities: async () => ({
      protocolVersion: 1, state: 'disabled', enabled: false, operations: [], reason: 'NATIVE_ADAPTER_NOT_CONNECTED'
    }),
    createNativeDocument: async () => { creates++; return { documentId: 'pages-doc-000001' }; }
  });
  const client = createClient(bridge);
  const capabilities = await client.getCapabilities();
  assert.equal(capabilities.enabled, false);
  await assert.rejects(client.createDocument({ title: 'Draft', text: 'text' }), error => error.code === 'ADAPTER_DISABLED');
  assert.equal(creates, 0);
});

test('Pages client uses fixed methods to create, edit, undo, redo, lay out and render the active document', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  const created = await client.createDocument({ title: 'Report', text: 'Hello world' });
  assert.equal(created.documentId, 'pages-doc-000001');
  assert.deepEqual(await client.snapshotDocument(), { model: { body: [] } });
  await client.replaceText({ paragraphIndex: 0, startOffset: 6, expectedText: 'world', replacementText: 'Brightdesk' });
  await client.undo();
  await client.redo();
  await client.layout();
  await client.renderPage(0, 0.5);

  assert.deepEqual(calls.map(call => call[0]), ['create', 'snapshot', 'replaceText', 'undo', 'redo', 'layout', 'render']);
  assert.equal(calls[2][1].documentId, 'pages-doc-000001');
  assert.equal(calls[2][1].expectedText, 'world');
  assert.equal(calls[6][1].scale, 0.5);
});

test('Pages client accepts WordCraft UTF-8 byte offsets for multi-byte text edits', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  await client.createDocument({ title: 'Unicode', text: 'A café' });
  await client.replaceText({
    paragraphIndex: 0,
    startOffset: 2,
    expectedText: 'café',
    replacementText: '🙂'
  });
  assert.equal(calls.at(-1)[1].startOffset, 2);
  assert.equal(new TextEncoder().encode('café').byteLength, 5);
  assert.equal(new TextEncoder().encode('🙂').byteLength, 4);
});

test('Pages client opens only structured models and swaps the active session after a successful open', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  const opened = await client.openDocument({ title: 'Imported', model: { body: [] } });
  assert.equal(opened.documentId, 'pages-doc-000002');
  assert.equal(client.getActiveDocumentId(), 'pages-doc-000002');
  assert.equal(calls[0][0], 'open');
  assert.deepEqual(calls[0][1].model, { body: [] });
});

test('Pages client validates title, text and render inputs before sending a request', async () => {
  const { bridge } = readyBridge();
  const client = createClient(bridge);
  await assert.rejects(client.createDocument({ title: '', text: 'x' }), error => error.code === 'DOCUMENT_TITLE_INVALID');
  await assert.rejects(client.createDocument({ title: 'Report', text: 'x'.repeat(200 * 1024 + 1) }), error => error.code === 'DOCUMENT_PAYLOAD_INVALID');
  await assert.rejects(client.renderPage(-1), error => error.code === 'RENDER_OPTIONS_INVALID');
  await assert.rejects(client.snapshotDocument(), error => error.code === 'DOCUMENT_NOT_OPEN');
});

test('Pages client does not change active session when the bridge rejects an open operation', async () => {
  const { bridge } = readyBridge({
    openNativeDocument: async () => { throw Object.assign(new Error('invalid document'), { code: 'DOCUMENT_MODEL_INVALID' }); }
  });
  const client = createClient(bridge);
  await client.createDocument({ title: 'Existing', text: 'Hello' });
  await assert.rejects(client.openDocument({ title: 'Bad', model: { body: [] } }), error => error.code === 'DOCUMENT_MODEL_INVALID');
  assert.equal(client.getActiveDocumentId(), 'pages-doc-000001');
});


test('Pages client closes its temporary document and clears the active identifier', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  await client.createDocument({ title: 'Temporary preview', text: 'Preview text' });
  const closed = await client.closeDocument();
  assert.equal(closed.closed, true);
  assert.equal(client.getActiveDocumentId(), null);
  assert.equal(calls.at(-1)[0], 'close');
  assert.equal(calls.at(-1)[1].documentId, 'pages-doc-000001');
  await assert.rejects(client.snapshotDocument(), error => error.code === 'DOCUMENT_NOT_OPEN');
});


test('Pages client imports a retained DOCX source by its validated SHA-256 identifier', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  const sourceId = 'a'.repeat(64);
  const imported = await client.importDocxSource({ sourceId, title: 'Retained Word document' });

  assert.equal(imported.documentId, 'pages-doc-000003');
  assert.equal(client.getActiveDocumentId(), 'pages-doc-000003');
  assert.deepEqual(calls[0], ['importDocx', { sourceId, title: 'Retained Word document' }]);
  await assert.rejects(
    client.importDocxSource({ sourceId: '../document.docx', title: 'Invalid source' }),
    error => error.code === 'DOCX_SOURCE_ID_INVALID'
  );
});


test('Pages client imports the current HTML into a structured WordCraft document', async () => {
  const { bridge, calls } = readyBridge({
    importNativeHtmlDocument: async payload => {
      calls.push(['importHtml', payload]);
      return { documentId: 'pages-doc-000004', title: payload.title, importedFrom: 'html' };
    },
    exportNativeHtmlDocument: async payload => {
      calls.push(['exportHtml', payload]);
      return { html: '<p>Round-trip content</p>', mediaType: 'text/html', schemaVersion: 1 };
    }
  });
  const client = createClient(bridge);
  const html = '<h1>Quarterly report</h1><p><strong>Formatted</strong> content</p>';
  const pageSettings = { size: 'A4', orientation: 'landscape', margin: 'narrow' };
  const imported = await client.importHtmlDocument({ title: 'Quarterly report', html, pageSettings });

  assert.equal(imported.documentId, 'pages-doc-000004');
  assert.equal(imported.importedFrom, 'html');
  assert.equal(client.getActiveDocumentId(), 'pages-doc-000004');
  assert.deepEqual(calls[0], ['importHtml', { title: 'Quarterly report', html, pageSettings }]);
  const exported = await client.exportHtmlDocument();
  assert.equal(exported.html, '<p>Round-trip content</p>');
  assert.equal(exported.mediaType, 'text/html');
  assert.deepEqual(calls[1], ['exportHtml', { documentId: 'pages-doc-000004' }]);
  await assert.rejects(
    client.importHtmlDocument({ title: 'Too large', html: 'x'.repeat(700 * 1024 + 1) }),
    error => error.code === 'DOCUMENT_HTML_TOO_LARGE'
  );
  await assert.rejects(
    client.importHtmlDocument({ title: 'Invalid', html: '' }),
    error => error.code === 'DOCUMENT_HTML_INVALID'
  );
  await assert.rejects(
    client.importHtmlDocument({ title: 'Invalid page size', html, pageSettings: { size: 'Tabloid', orientation: 'portrait', margin: 'normal' } }),
    error => error.code === 'PAGE_SETTINGS_INVALID'
  );
});


test('Pages client sends nested WordCraft table-cell paths and rejects malformed paths', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  await client.createDocument({ title: 'Tables', text: 'Opening' });
  const paragraphPath = [1, 0, 0, 0, 0, 0, 0];
  await client.replaceText({
    paragraphPath,
    startOffset: 0,
    expectedText: 'Cell',
    replacementText: 'Brightdesk cell'
  });
  assert.deepEqual(calls.at(-1)[1].paragraphPath, paragraphPath);
  assert.equal(Object.hasOwn(calls.at(-1)[1], 'paragraphIndex'), false);
  await assert.rejects(client.replaceText({
    paragraphPath: [1, 0],
    startOffset: 0,
    expectedText: 'Cell',
    replacementText: 'Broken'
  }), error => error.code === 'TEXT_EDIT_INVALID');
  await assert.rejects(client.replaceText({
    paragraphPath: [1, ...Array(57).fill(0)],
    startOffset: 0,
    expectedText: 'Cell',
    replacementText: 'Too deep'
  }), error => error.code === 'TEXT_EDIT_INVALID');
});


test('Pages client reads and writes a WordCraft model cache bound to a live engine session', async () => {
  const wordcraftDocumentId = '8b4b4a44-2cb7-4d6b-8b88-74e0a6483a55';
  const sourceHtml = '<p>Saved Pages content</p>';
  const pageSettings = { size: 'A4', orientation: 'portrait', margin: 'normal' };
  const model = { body: [{ kind: 'para', text: 'Saved Pages content', runs: [{ len: 20, props: {} }] }] };
  const { bridge, calls } = readyBridge({
    readCachedWordCraftModel: async payload => {
      calls.push(['readWordCraftCache', payload]);
      return { documentId: payload.documentId, schemaVersion: 1, modelFormatVersion: 1, model, modelSha256: 'a'.repeat(64), sourceHtmlSha256: 'b'.repeat(64) };
    },
    writeCachedWordCraftModel: async payload => {
      calls.push(['writeWordCraftCache', payload]);
      return { documentId: payload.documentId, schemaVersion: 1, modelFormatVersion: 1, modelSha256: 'a'.repeat(64), sourceHtmlSha256: 'b'.repeat(64) };
    }
  });
  const client = createClient(bridge);
  await client.createDocument({ title: 'Cache source', text: 'Saved Pages content' });
  const engineDocumentId = client.getActiveDocumentId();
  const cached = await client.readStoredModel({ documentId: wordcraftDocumentId, sourceHtml, pageSettings });
  assert.deepEqual(cached.model, model);
  const written = await client.writeStoredModel({ documentId: wordcraftDocumentId, sourceHtml, pageSettings, engineDocumentId, model });
  assert.equal(written.documentId, wordcraftDocumentId);
  assert.deepEqual(calls.map(call => call[0]), ['create', 'readWordCraftCache', 'writeWordCraftCache']);
  assert.deepEqual(calls[1][1], { documentId: wordcraftDocumentId, sourceHtml, pageSettings });
  assert.deepEqual(calls[2][1], { documentId: wordcraftDocumentId, sourceHtml, pageSettings, engineDocumentId, model });
});


test('Pages client rejects malformed WordCraft cache identities and oversized source HTML before IPC', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  await assert.rejects(client.readStoredModel({ documentId: '../wrong', sourceHtml: '<p>Text</p>' }), error => error.code === 'WORDCRAFT_CACHE_REQUEST_INVALID');
  await assert.rejects(client.readStoredModel({ documentId: '8b4b4a44-2cb7-4d6b-8b88-74e0a6483a55', sourceHtml: 'x'.repeat(700 * 1024 + 1) }), error => error.code === 'WORDCRAFT_CACHE_REQUEST_INVALID');
  await assert.rejects(client.writeStoredModel({
    documentId: '8b4b4a44-2cb7-4d6b-8b88-74e0a6483a55',
    sourceHtml: '<p>Text</p>',
    model: { body: 'not blocks' }
  }), error => error.code === 'WORDCRAFT_CACHE_REQUEST_INVALID');
  assert.equal(calls.length, 0);
  await assert.rejects(client.writeStoredModel({
    documentId: '8b4b4a44-2cb7-4d6b-8b88-74e0a6483a55',
    sourceHtml: '<p>Text</p>',
    model: { body: [] }
  }), error => error.code === 'WORDCRAFT_CACHE_REQUEST_INVALID');
});


test('Pages client removes only the requested local WordCraft model cache entry', async () => {
  const documentId = '8b4b4a44-2cb7-4d6b-8b88-74e0a6483a55';
  const { bridge, calls } = readyBridge({
    removeCachedWordCraftModel: async payload => {
      calls.push(['removeWordCraftCache', payload]);
      return true;
    }
  });
  const client = createClient(bridge);

  assert.equal(await client.removeStoredModel({ documentId }), true);
  assert.deepEqual(calls, [['removeWordCraftCache', { documentId }]]);
});

test('Pages client rejects invalid WordCraft cache deletion identities before IPC', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);

  await assert.rejects(
    client.removeStoredModel({ documentId: '../outside-pages' }),
    error => error.code === 'WORDCRAFT_CACHE_REQUEST_INVALID'
  );
  assert.equal(calls.length, 0);
});


test('connects Microsoft Word DOCX import through WordCraft editing to a separate DOCX export', async () => {
  const { bridge, calls } = readyBridge();
  const client = createClient(bridge);
  const sourceId = 'c'.repeat(64);
  const imported = await client.importDocxSource({ sourceId, title: 'Word source' });
  assert.equal(imported.importedFrom, 'docx');
  const snapshot = await client.snapshotDocument();
  assert.deepEqual(snapshot.model, { body: [] });
  await client.replaceText({ paragraphIndex: 0, startOffset: 0, expectedText: 'Word', replacementText: 'Brightdesk' });
  const exported = await client.exportDocxDocument({ title: 'Edited Word source' });
  assert.equal(exported.exportedWordCraftDocx, true);
  assert.deepEqual(calls.map(call => call[0]), ['importDocx', 'snapshot', 'replaceText', 'exportDocx']);
  assert.deepEqual(calls[0], ['importDocx', { sourceId, title: 'Word source' }]);
  assert.equal(calls[2][1].documentId, imported.documentId);
  assert.equal(calls[3][1].documentId, imported.documentId);
  assert.equal(calls[3][1].title, 'Edited Word source');
});
