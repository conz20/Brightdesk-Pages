'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
  DocumentEngineProcess,
  documentEngineDirectory,
  resolveDocumentEnginePath,
  shouldEnableDocumentEngine
} = require('../src/document-engine-process');


test('packaged standalone Pages always enables its bundled native document engine', () => {
  assert.equal(shouldEnableDocumentEngine({ isPackaged: true, productId: 'pages' }), true);
  assert.equal(shouldEnableDocumentEngine({ isPackaged: true, productId: 'sheets' }), false);
  assert.equal(shouldEnableDocumentEngine({ isPackaged: true, productId: null }), false);
});

test('development Pages requires explicit native document-engine opt-in', () => {
  assert.equal(shouldEnableDocumentEngine({ isPackaged: false, productId: 'pages' }), false);
  assert.equal(shouldEnableDocumentEngine({ isPackaged: false, productId: 'pages', developmentOptIn: true }), true);
  assert.equal(shouldEnableDocumentEngine({ isPackaged: false, productId: 'sheets', developmentOptIn: true }), false);
});

function createManager(mode = 'normal') {
  return new DocumentEngineProcess({
    executablePath: process.execPath,
    spawnArgs: [path.join(__dirname, 'fixtures', 'document-engine-fixture.js')],
    env: { BRIGHTDESK_ENGINE_FIXTURE_MODE: mode },
    timeoutMs: 1500
  });
}

test('native process resolver selects packaged universal and platform-specific binary paths', () => {
  assert.equal(documentEngineDirectory('darwin', 'arm64'), 'macos-universal');
  assert.equal(documentEngineDirectory('darwin', 'x64'), 'macos-universal');
  assert.equal(documentEngineDirectory('win32', 'x64'), 'windows-x64');
  assert.equal(documentEngineDirectory('linux', 'x64'), 'linux-x64');
  assert.throws(() => documentEngineDirectory('linux', 'arm64'), /not available/);
  assert.equal(
    resolveDocumentEnginePath({ isPackaged: true, resourcesPath: '/Applications/Brightdesk.app/Contents/Resources', platform: 'darwin', arch: 'arm64' }),
    path.join('/Applications/Brightdesk.app/Contents/Resources', 'document-engine', 'macos-universal', 'brightdesk-document-engine')
  );
});

test('native process starts with an explicit capability handshake and correlates document requests', async () => {
  const manager = createManager();
  try {
    const capabilities = await manager.start();
    assert.equal(capabilities.protocolVersion, 1);
    assert.equal(capabilities.networkAccess, false);
    assert.ok(capabilities.operations.includes('document.layout'));
    assert.ok(capabilities.operations.includes('document.replaceText'));
    assert.ok(capabilities.operations.includes('document.undo'));
    assert.ok(capabilities.operations.includes('document.redo'));
    assert.ok(capabilities.operations.includes('document.close'));
    assert.ok(capabilities.operations.includes('document.importDocx.start'));
    assert.ok(capabilities.operations.includes('document.importDocx.chunk'));
    assert.ok(capabilities.operations.includes('document.importDocx.finish'));
    assert.ok(capabilities.operations.includes('document.importDocx.cancel'));
    assert.ok(capabilities.operations.includes('document.importHtml'));
    assert.ok(capabilities.operations.includes('document.exportHtml'));
    assert.ok(capabilities.operations.includes('document.exportDocx'));
    assert.ok(capabilities.operations.includes('document.exportDocx.start'));
    assert.ok(capabilities.operations.includes('document.exportDocx.chunk'));
    assert.ok(capabilities.operations.includes('document.exportDocx.finish'));
    assert.ok(capabilities.operations.includes('document.exportDocx.cancel'));
    const created = await manager.request('document.create', { title: 'Fixture' });
    assert.equal(created.documentId, 'pages-doc-fixture');
    assert.equal(created.title, 'Fixture');
  } finally {
    manager.close();
  }
});

test('native process closes a document through the fixed operation catalogue', async () => {
  const manager = createManager();
  try {
    await manager.start();
    const created = await manager.request('document.create', { title: 'Temporary' });
    const closed = await manager.request('document.close', { documentId: created.documentId });
    assert.equal(closed.accepted, true);
  } finally {
    manager.close();
  }
});

test('native process rejects operations that are not part of the approved contract', async () => {
  const manager = createManager();
  try {
    await manager.start();
    await assert.rejects(manager.request('document.delete', {}), error => error.code === 'OPERATION_NOT_SUPPORTED');
  } finally {
    manager.close();
  }
});

test('native process fails closed when it returns an invalid protocol response', async () => {
  const manager = createManager('invalid');
  try {
    await assert.rejects(manager.start(), error => error.code === 'RESPONSE_INVALID');
    assert.notEqual(manager.state, 'ready');
  } finally {
    manager.close();
  }
});

test('native process startup times out cleanly when it never replies to capability negotiation', async () => {
  const manager = createManager('silent');
  try {
    await assert.rejects(manager.start(), error => error.code === 'ADAPTER_REQUEST_TIMEOUT');
    assert.notEqual(manager.state, 'ready');
  } finally {
    manager.close();
  }
});

test('native process fails closed when the adapter omits HTML export capability', async () => {
  const manager = createManager('missing-export');
  try {
    await assert.rejects(manager.start(), error => error.code === 'ADAPTER_CAPABILITIES_INVALID');
    assert.notEqual(manager.state, 'ready');
    assert.equal(manager.child, null);
  } finally {
    manager.close();
  }
});

test('native process fails closed when the adapter omits Microsoft Word DOCX export capability', async () => {
  const manager = createManager('missing-docx-export');
  try {
    await assert.rejects(manager.start(), error => error.code === 'ADAPTER_CAPABILITIES_INVALID');
    assert.notEqual(manager.state, 'ready');
    assert.equal(manager.child, null);
  } finally {
    manager.close();
  }
});

test('native process fails closed when the adapter omits chunked DOCX export capability', async () => {
  const manager = createManager('missing-docx-transfer');
  try {
    await assert.rejects(manager.start(), error => error.code === 'ADAPTER_CAPABILITIES_INVALID');
    assert.notEqual(manager.state, 'ready');
    assert.equal(manager.child, null);
  } finally {
    manager.close();
  }
});


test('native process refuses adapters that declare network access', async () => {
  const manager = createManager('network-enabled');
  try {
    await assert.rejects(manager.start(), error => error.code === 'ADAPTER_CAPABILITIES_INVALID');
    assert.notEqual(manager.state, 'ready');
    assert.equal(manager.child, null);
  } finally {
    manager.close();
  }
});

test('native process refuses adapters that omit the offline capability declaration', async () => {
  const manager = createManager('missing-network-status');
  try {
    await assert.rejects(manager.start(), error => error.code === 'ADAPTER_CAPABILITIES_INVALID');
    assert.notEqual(manager.state, 'ready');
    assert.equal(manager.child, null);
  } finally {
    manager.close();
  }
});
