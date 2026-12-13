'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DOCUMENT_ENGINE_PROTOCOL_VERSION,
  DOCUMENT_ENGINE_MAX_REQUEST_BYTES,
  DOCUMENT_ENGINE_OPERATIONS,
  createDocumentEngineRequest,
  createDocumentEngineSuccess,
  createDocumentEngineFailure,
  validateDocumentEngineRequest,
  validateDocumentEngineResponse
} = require('../src/document-engine-contract');

test('Brightdesk document-engine requests use the versioned envelope and stable request ID', () => {
  const request = createDocumentEngineRequest('document.create', { title: 'Draft' }, { requestId: 'req-0001' });
  assert.deepEqual(request, {
    protocolVersion: DOCUMENT_ENGINE_PROTOCOL_VERSION,
    requestId: 'req-0001',
    operation: 'document.create',
    payload: { title: 'Draft' }
  });
  assert.equal(validateDocumentEngineRequest(request).ok, true);
});

test('document-engine contract exposes only the approved initial operation catalogue', () => {
  assert.deepEqual(DOCUMENT_ENGINE_OPERATIONS, ['engine.capabilities', 'document.create', 'document.open', 'document.snapshot']);
  assert.equal(validateDocumentEngineRequest(createDocumentEngineRequest('document.delete', {})).ok, false);
});

test('document-engine request validation rejects unsupported protocol versions', () => {
  const request = createDocumentEngineRequest('document.create', {});
  request.protocolVersion = DOCUMENT_ENGINE_PROTOCOL_VERSION + 1;
  assert.equal(validateDocumentEngineRequest(request).code, 'PROTOCOL_VERSION_UNSUPPORTED');
});

test('document-engine request validation rejects malformed identifiers and operation names', () => {
  assert.equal(validateDocumentEngineRequest({ protocolVersion: 1, requestId: '', operation: 'document.create', payload: {} }).code, 'REQUEST_INVALID');
  assert.equal(validateDocumentEngineRequest({ protocolVersion: 1, requestId: 'x'.repeat(129), operation: 'document.create', payload: {} }).code, 'REQUEST_INVALID');
  assert.equal(validateDocumentEngineRequest({ protocolVersion: 1, requestId: 'req-1', operation: 'constructor', payload: {} }).code, 'OPERATION_NOT_SUPPORTED');
});

test('document-engine request validation rejects non-JSON and oversized payloads', () => {
  const circular = {};
  circular.self = circular;
  assert.equal(validateDocumentEngineRequest(createDocumentEngineRequest('document.create', circular)).code, 'PAYLOAD_INVALID');
  const large = { text: 'x'.repeat(DOCUMENT_ENGINE_MAX_REQUEST_BYTES) };
  assert.equal(validateDocumentEngineRequest(createDocumentEngineRequest('document.create', large)).code, 'PAYLOAD_TOO_LARGE');
});

test('document-engine success and failure responses preserve request correlation', () => {
  const success = createDocumentEngineSuccess('req-1', { documentId: 'doc-1' });
  const failure = createDocumentEngineFailure('req-1', 'DOCUMENT_NOT_FOUND', 'The document does not exist.');
  assert.equal(validateDocumentEngineResponse(success).ok, true);
  assert.equal(validateDocumentEngineResponse(failure).ok, true);
  assert.equal(success.requestId, failure.requestId);
  assert.equal(failure.error.code, 'DOCUMENT_NOT_FOUND');
});

test('document-engine response validation rejects malformed and unbounded responses', () => {
  assert.equal(validateDocumentEngineResponse({ protocolVersion: 1, requestId: 'req-1', ok: true, result: {} }).ok, false);
  const oversized = createDocumentEngineSuccess('req-1', { text: 'x'.repeat(DOCUMENT_ENGINE_MAX_REQUEST_BYTES) });
  assert.equal(validateDocumentEngineResponse(oversized).code, 'RESPONSE_TOO_LARGE');
});
