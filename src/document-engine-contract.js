'use strict';

const crypto = require('node:crypto');

const DOCUMENT_ENGINE_PROTOCOL_VERSION = 1;
const DOCUMENT_ENGINE_MAX_REQUEST_BYTES = 1024 * 1024;
const DOCUMENT_ENGINE_MAX_RESPONSE_BYTES = 1024 * 1024;
const DOCUMENT_ENGINE_OPERATIONS = Object.freeze([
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
]);
const operationSet = new Set(DOCUMENT_ENGINE_OPERATIONS);
const REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;
const MAX_JSON_DEPTH = 64;

function jsonByteLength(value) {
  const seen = new Set();
  function visit(item, depth) {
    if (depth > MAX_JSON_DEPTH) throw new TypeError('JSON nesting limit exceeded.');
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return;
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) throw new TypeError('JSON numbers must be finite.');
      return;
    }
    if (typeof item !== 'object') throw new TypeError('Value is not JSON-compatible.');
    if (seen.has(item)) throw new TypeError('Circular JSON value.');
    if (Object.getPrototypeOf(item) !== Object.prototype && !Array.isArray(item)) {
      throw new TypeError('JSON objects must be plain objects.');
    }
    seen.add(item);
    if (Array.isArray(item)) {
      for (const child of item) visit(child, depth + 1);
    } else {
      for (const [key, child] of Object.entries(item)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
          throw new TypeError('Unsafe JSON object key.');
        }
        visit(child, depth + 1);
      }
    }
    seen.delete(item);
  }
  visit(value, 0);
  return Buffer.byteLength(JSON.stringify(value), 'utf8');
}

function failure(code, message) {
  return { ok: false, code, message };
}

function validateJsonObject(value, maxBytes, tooLargeCode) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return failure('PAYLOAD_INVALID', 'A JSON object is required.');
  }
  try {
    const size = jsonByteLength(value);
    if (size > maxBytes) return failure(tooLargeCode, 'The JSON payload exceeds the configured size limit.');
    return { ok: true, size };
  } catch (error) {
    return failure('PAYLOAD_INVALID', error.message);
  }
}

function createDocumentEngineRequest(operation, payload, options = {}) {
  return {
    protocolVersion: DOCUMENT_ENGINE_PROTOCOL_VERSION,
    requestId: options.requestId || crypto.randomUUID(),
    operation,
    payload
  };
}

function validateDocumentEngineRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    return failure('REQUEST_INVALID', 'A request envelope is required.');
  }
  if (request.protocolVersion !== DOCUMENT_ENGINE_PROTOCOL_VERSION) {
    return failure('PROTOCOL_VERSION_UNSUPPORTED', 'The document-engine protocol version is not supported.');
  }
  if (typeof request.requestId !== 'string' || !REQUEST_ID_PATTERN.test(request.requestId)) {
    return failure('REQUEST_INVALID', 'The request identifier is invalid.');
  }
  if (typeof request.operation !== 'string' || !operationSet.has(request.operation)) {
    return failure('OPERATION_NOT_SUPPORTED', 'The requested document-engine operation is not supported.');
  }
  const payload = validateJsonObject(request.payload, DOCUMENT_ENGINE_MAX_REQUEST_BYTES, 'PAYLOAD_TOO_LARGE');
  if (!payload.ok) return payload;
  return { ok: true, request };
}

function createDocumentEngineSuccess(requestId, result) {
  return { protocolVersion: DOCUMENT_ENGINE_PROTOCOL_VERSION, requestId, ok: true, result };
}

function createDocumentEngineFailure(requestId, code, message, retryable = false) {
  return {
    protocolVersion: DOCUMENT_ENGINE_PROTOCOL_VERSION,
    requestId,
    ok: false,
    error: { code, message, retryable: retryable === true }
  };
}

function validateDocumentEngineResponse(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)
      || response.protocolVersion !== DOCUMENT_ENGINE_PROTOCOL_VERSION
      || typeof response.requestId !== 'string' || !REQUEST_ID_PATTERN.test(response.requestId)
      || typeof response.ok !== 'boolean') {
    return failure('RESPONSE_INVALID', 'The document-engine response envelope is invalid.');
  }
  if (response.ok) {
    if (!Object.hasOwn(response, 'result') || Object.hasOwn(response, 'error')) {
      return failure('RESPONSE_INVALID', 'A success response must contain only a result.');
    }
    const result = validateJsonObject(response.result, DOCUMENT_ENGINE_MAX_RESPONSE_BYTES, 'RESPONSE_TOO_LARGE');
    if (!result.ok) return result;
    return { ok: true, response };
  }
  const error = response.error;
  if (!error || typeof error !== 'object' || Array.isArray(error)
      || typeof error.code !== 'string' || !ERROR_CODE_PATTERN.test(error.code)
      || typeof error.message !== 'string' || error.message.length > 2000
      || typeof error.retryable !== 'boolean'
      || Object.hasOwn(response, 'result')) {
    return failure('RESPONSE_INVALID', 'A failure response must contain a valid typed error.');
  }
  const errorSize = validateJsonObject(error, DOCUMENT_ENGINE_MAX_RESPONSE_BYTES, 'RESPONSE_TOO_LARGE');
  if (!errorSize.ok) return errorSize;
  return { ok: true, response };
}

module.exports = {
  DOCUMENT_ENGINE_PROTOCOL_VERSION,
  DOCUMENT_ENGINE_MAX_REQUEST_BYTES,
  DOCUMENT_ENGINE_MAX_RESPONSE_BYTES,
  DOCUMENT_ENGINE_OPERATIONS,
  createDocumentEngineRequest,
  createDocumentEngineSuccess,
  createDocumentEngineFailure,
  validateDocumentEngineRequest,
  validateDocumentEngineResponse
};
