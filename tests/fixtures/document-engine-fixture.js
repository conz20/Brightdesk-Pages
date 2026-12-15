'use strict';

const readline = require('node:readline');
const mode = process.env.BRIGHTDESK_ENGINE_FIXTURE_MODE || 'normal';
const operations = [
  'engine.capabilities',
  'document.create',
  'document.open',
  'document.snapshot',
  'document.layout',
  'document.render',
  'document.replaceText',
  'document.undo',
  'document.redo',
  'document.close',
  'document.importDocx.start',
  'document.importDocx.chunk',
  'document.importDocx.finish',
  'document.importDocx.cancel',
  'document.importHtml',
  'document.exportHtml',
  'document.exportDocx',
  'document.exportDocx.start',
  'document.exportDocx.chunk',
  'document.exportDocx.finish',
  'document.exportDocx.cancel'
];

const reportedOperations = mode === 'missing-export'
  ? operations.filter(operation => operation !== 'document.exportHtml')
  : mode === 'missing-docx-export'
    ? operations.filter(operation => operation !== 'document.exportDocx')
    : mode === 'missing-docx-transfer'
      ? operations.filter(operation => operation !== 'document.exportDocx.start')
      : operations;

const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
input.on('line', line => {
  if (mode === 'silent') return;
  if (mode === 'invalid') {
    process.stdout.write('{"not":"a protocol response"}\n');
    return;
  }
  let request;
  try { request = JSON.parse(line); } catch { return; }
  const result = request.operation === 'engine.capabilities'
    ? {
      protocolVersion: 1,
      operations: reportedOperations,
      storage: 'session-memory',
      ...(mode === 'missing-network-status' ? {} : { networkAccess: mode === 'network-enabled' })
    }
    : request.operation === 'document.create'
      ? { documentId: 'pages-doc-fixture', title: request.payload.title || 'Untitled document' }
      : { accepted: true };
  process.stdout.write(JSON.stringify({
    protocolVersion: 1,
    requestId: request.requestId,
    ok: true,
    result
  }) + '\n');
});
