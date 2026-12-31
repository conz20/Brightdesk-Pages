'use strict';

const crypto = require('node:crypto');

const CHUNK_BYTES = 256 * 1024;

// Hands a Word file to the document engine in pieces. The engine gets the bytes only, never a file path.
async function importDocxPackage(engine, packageBytes, title) {
  const sha256 = crypto.createHash('sha256').update(packageBytes).digest('hex');
  const transferId = crypto.randomUUID();
  let transferStarted = false;
  try {
    await engine.request('document.importDocx.start', { transferId, title, totalBytes: packageBytes.length, sha256 });
    transferStarted = true;
    for (let index = 0, offset = 0; offset < packageBytes.length; index += 1, offset += CHUNK_BYTES) {
      const chunk = packageBytes.subarray(offset, offset + CHUNK_BYTES);
      await engine.request('document.importDocx.chunk', { transferId, index, dataBase64: chunk.toString('base64') });
    }
    return await engine.request('document.importDocx.finish', { transferId, sha256 });
  } catch (error) {
    if (transferStarted) await engine.request('document.importDocx.cancel', { transferId }).catch(() => {});
    throw error;
  }
}

// The second way to open a Word file. The window still cleans this HTML like any other opened document.
async function readDocxAsHtml(engine, packageBytes, title) {
  await engine.start();
  const { documentId } = await importDocxPackage(
    engine,
    packageBytes,
    String(title || '')
      .trim()
      .slice(0, 256) || 'Document'
  );
  try {
    const exported = await engine.request('document.exportHtml', { documentId });
    const body = /<body>([\s\S]*)<\/body>/.exec(exported?.html)?.[1].trim();
    if (!body) throw new Error('The document engine returned no document text.');
    return body;
  } finally {
    await engine.request('document.close', { documentId }).catch(() => {});
  }
}

module.exports = { readDocxAsHtml };
