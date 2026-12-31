#!/usr/bin/env node
'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { DocumentEngineProcess } = require('../src/document-engine-process');
const { readDocxAsHtml } = require('../src/docx-document-engine');
const { openOfficeFile } = require('../src/file-service');
const { makeNestedTableDocx } = require('./nested-table-docx');
const { verifyPackagedDocumentEngine } = require('./verify-packaged-document-engine');

const REQUIRED_OPERATIONS = [
  'document.create',
  'document.snapshot',
  'document.layout',
  'document.close'
];

// A Word file that the JavaScript readers cannot open must open through the packaged engine.
async function openComplicatedWordFile(engine) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pages-engine-check-'));
  try {
    const filePath = path.join(folder, 'nested-tables.docx');
    await fs.writeFile(filePath, await makeNestedTableDocx());
    const opened = await openOfficeFile(filePath, {
      product: 'pages',
      readDocxAnotherWay: (bytes, title) => readDocxAsHtml(engine, bytes, title)
    });
    if (!opened.html.includes('Innermost text')) throw new Error('The packaged document engine lost text from a complicated Word file.');
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}

async function smokePackagedDocumentEngine({ platform, directory }) {
  const verification = verifyPackagedDocumentEngine({ platform, directory });
  const executablePath = path.resolve(directory, verification.enginePath);
  const engine = new DocumentEngineProcess({ executablePath });
  let documentId = null;

  try {
    const capabilities = await engine.start();
    if (capabilities.protocolVersion !== 1 || capabilities.networkAccess !== false) {
      throw new Error('The packaged document engine did not report the expected offline protocol capabilities.');
    }
    for (const operation of REQUIRED_OPERATIONS) {
      if (!capabilities.operations.includes(operation)) {
        throw new Error('The packaged document engine is missing the required operation: ' + operation);
      }
    }

    const created = await engine.request('document.create', {
      title: 'Brightdesk packaged engine check',
      text: 'Brightdesk Pages local document engine verification.\nA second local paragraph.'
    });
    if (!created || typeof created.documentId !== 'string' || !/^pages-doc-[0-9]{6,}$/.test(created.documentId)) {
      throw new Error('The packaged document engine did not create a valid local document session.');
    }
    documentId = created.documentId;

    const snapshot = await engine.request('document.snapshot', { documentId });
    if (snapshot?.schemaVersion !== 1 || snapshot?.title !== 'Brightdesk packaged engine check'
        || !snapshot?.model || !Array.isArray(snapshot.model.body) || snapshot.model.body.length === 0) {
      throw new Error('The packaged document engine could not snapshot the local document model.');
    }

    const layout = await engine.request('document.layout', { documentId });
    if (!Number.isSafeInteger(layout?.pageCount) || layout.pageCount < 1
        || !Array.isArray(layout.pages) || layout.pages.length < 1) {
      throw new Error('The packaged document engine could not lay out the local document using its bundled fonts.');
    }

    const closed = await engine.request('document.close', { documentId });
    if (closed?.closed !== true) {
      throw new Error('The packaged document engine did not close the local smoke-test document.');
    }
    documentId = null;

    await openComplicatedWordFile(engine);

    return {
      platform,
      enginePath: verification.enginePath,
      bytes: verification.bytes,
      sha256: verification.sha256,
      protocolVersion: capabilities.protocolVersion,
      pageCount: layout.pageCount,
      networkAccess: capabilities.networkAccess
    };
  } finally {
    if (documentId) {
      await engine.request('document.close', { documentId }).catch(() => {});
    }
    engine.close();
  }
}

async function main() {
  const [platform, directory] = process.argv.slice(2);
  if (!platform || !directory) {
    throw new Error('Usage: node scripts/smoke-packaged-document-engine.js <win|mac|linux> <unpacked-pages-directory>');
  }
  const result = await smokePackagedDocumentEngine({ platform, directory });
  console.log('Packaged Brightdesk Pages native sidecar started successfully.');
  console.log('Platform: ' + result.platform);
  console.log('Sidecar: ' + result.enginePath);
  console.log('SHA-256: ' + result.sha256);
  console.log('Protocol: ' + result.protocolVersion + '; local pages laid out: ' + result.pageCount);
  console.log('Engine network access: ' + result.networkAccess);
}

if (require.main === module) {
  main().catch(error => {
    console.error('Packaged document-engine smoke test failed: ' + String(error.message || error));
    process.exitCode = 1;
  });
}

module.exports = { REQUIRED_OPERATIONS, smokePackagedDocumentEngine };
