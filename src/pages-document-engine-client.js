'use strict';

(function attachDocumentEngineClient(root) {
  const PROTOCOL_VERSION = 1;
  const MAX_TITLE_LENGTH = 256;
  const MAX_TEXT_LENGTH = 200 * 1024;
  const MAX_HTML_BYTES = 700 * 1024;
  const MAX_DOCX_BYTES = 50 * 1024 * 1024;
  const PAGE_SIZES = Object.freeze(['A4', 'Letter', 'Legal']);
  const PAGE_ORIENTATIONS = Object.freeze(['portrait', 'landscape']);
  const PAGE_MARGINS = Object.freeze(['narrow', 'normal', 'moderate', 'wide']);
  const REQUIRED_OPERATIONS = Object.freeze([
    'document.create',
    'document.open',
    'document.snapshot',
    'document.replaceText',
    'document.undo',
    'document.redo',
    'document.layout',
    'document.render',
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

  function engineError(code, message, reason) {
    const error = new Error(message);
    error.code = code;
    if (reason) error.reason = reason;
    return error;
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function validateDocumentId(value) {
    return typeof value === 'string' && /^pages-doc-[0-9]{6,}$/.test(value);
  }

  function validateStoredModelInput(input, includeModel = false) {
    if (!isRecord(input)
        || typeof input.documentId !== 'string'
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.documentId)
        || typeof input.sourceHtml !== 'string' || !input.sourceHtml.trim()
        || typeof TextEncoder !== 'function'
        || new TextEncoder().encode(input.sourceHtml).byteLength > MAX_HTML_BYTES) {
      throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'The local WordCraft cache identity or source HTML is invalid or too large.');
    }
    const pageSettings = input.pageSettings === undefined ? {} : input.pageSettings;
    if (!isRecord(pageSettings)) {
      throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'The local WordCraft page settings are invalid.');
    }
    let settingsJson;
    try { settingsJson = JSON.stringify(pageSettings); }
    catch { throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'The local WordCraft page settings are not serialisable.'); }
    if (typeof settingsJson !== 'string' || new TextEncoder().encode(settingsJson).byteLength > 4096) {
      throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'The local WordCraft page settings exceed their size limit.');
    }
    const normalized = {
      documentId: input.documentId.toLowerCase(),
      sourceHtml: input.sourceHtml,
      pageSettings
    };
    if (includeModel) {
      if (typeof input.engineDocumentId !== 'string' || !/^pages-doc-[0-9]{6,}$/.test(input.engineDocumentId)) {
        throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'A live WordCraft engine document identifier is required to retain the model.');
      }
      normalized.engineDocumentId = input.engineDocumentId;
      if (!isRecord(input.model) || !Array.isArray(input.model.body)) {
        throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'The cached WordCraft model must contain a structured body block array.');
      }
      let serialized;
      try { serialized = JSON.stringify(input.model); }
      catch { throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'The WordCraft model is not serialisable.'); }
      if (typeof serialized !== 'string' || new TextEncoder().encode(serialized).byteLength > 32 * 1024 * 1024) {
        throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'The WordCraft model exceeds the local cache size limit.');
      }
      normalized.model = input.model;
    }
    return normalized;
  }

  function normalizeParagraphPath(input) {
    if (Array.isArray(input.paragraphPath)) {
      const path = input.paragraphPath;
      if (!path.length || path.length > 55 || (path.length - 1) % 3 !== 0) return null;
      for (let index = 0; index < path.length; index++) {
        const value = path[index];
        const max = index % 3 === 0 ? 9999 : index % 3 === 1 ? 32766 : 62;
        if (!Number.isSafeInteger(value) || value < 0 || value > max) return null;
      }
      return path.slice();
    }
    if (input.paragraphPath !== undefined) return null;
    if (!Number.isSafeInteger(input.paragraphIndex) || input.paragraphIndex < 0 || input.paragraphIndex > 9999) return null;
    return [input.paragraphIndex];
  }

  function createClient(bridge) {
    if (!bridge || typeof bridge.getDocumentEngineCapabilities !== 'function') {
      throw new TypeError('A Brightdesk Pages document-engine bridge is required.');
    }

    let capabilitiesPromise = null;
    let activeDocumentId = null;

    async function getCapabilities(options = {}) {
      if (options.refresh === true) capabilitiesPromise = null;
      if (!capabilitiesPromise) {
        capabilitiesPromise = Promise.resolve()
          .then(() => bridge.getDocumentEngineCapabilities())
          .then(value => {
            if (!isRecord(value) || value.protocolVersion !== PROTOCOL_VERSION
                || typeof value.enabled !== 'boolean'
                || !Array.isArray(value.operations)
                || value.operations.some(operation => typeof operation !== 'string')) {
              throw engineError('CAPABILITIES_INVALID', 'Brightdesk returned an invalid document-engine capability response.');
            }
            return Object.freeze({
              protocolVersion: value.protocolVersion,
              state: value.state === 'ready' && value.enabled ? 'ready' : 'disabled',
              enabled: value.enabled === true && value.state === 'ready',
              operations: Object.freeze(value.operations.slice()),
              reason: typeof value.reason === 'string' ? value.reason : null
            });
          })
          .catch(error => {
            capabilitiesPromise = null;
            throw error;
          });
      }
      return capabilitiesPromise;
    }

    async function requireOperation(operation) {
      const capabilities = await getCapabilities();
      if (!capabilities.enabled) {
        throw engineError('ADAPTER_DISABLED', 'The native document engine is not enabled.', capabilities.reason || 'ADAPTER_DISABLED');
      }
      if (!REQUIRED_OPERATIONS.includes(operation) || !capabilities.operations.includes(operation)) {
        throw engineError('OPERATION_NOT_SUPPORTED', 'This document-engine operation is not available.');
      }
      return capabilities;
    }

    async function invoke(operation, payload) {
      await requireOperation(operation);
      const methods = {
        'document.create': 'createNativeDocument',
        'document.open': 'openNativeDocument',
        'document.snapshot': 'snapshotNativeDocument',
        'document.replaceText': 'replaceNativeDocumentText',
        'document.undo': 'undoNativeDocument',
        'document.redo': 'redoNativeDocument',
        'document.layout': 'layoutNativeDocument',
        'document.render': 'renderNativeDocumentPage',
        'document.close': 'closeNativeDocument',
        'document.importHtml': 'importNativeHtmlDocument',
        'document.exportHtml': 'exportNativeHtmlDocument',
        'document.exportDocx': 'exportNativeDocxDocument'
      };
      const method = methods[operation];
      if (typeof bridge[method] !== 'function') {
        throw engineError('BRIDGE_METHOD_MISSING', 'The Brightdesk preload bridge does not expose this operation.');
      }
      try {
        return await bridge[method](payload);
      } catch (error) {
        capabilitiesPromise = null;
        throw error;
      }
    }

    function requireActiveDocument() {
      if (!validateDocumentId(activeDocumentId)) {
        throw engineError('DOCUMENT_NOT_OPEN', 'Open or create a document in the native engine first.');
      }
      return activeDocumentId;
    }

    function validateTitle(title) {
      if (title !== undefined && (typeof title !== 'string' || !title.trim() || title.length > MAX_TITLE_LENGTH)) {
        throw engineError('DOCUMENT_TITLE_INVALID', 'The document title must contain 1 to 256 characters.');
      }
      return title === undefined ? 'Untitled document' : title.trim();
    }

    async function createDocument(input = {}) {
      if (!isRecord(input) || (input.text !== undefined && typeof input.text !== 'string')
          || (input.text && input.text.length > MAX_TEXT_LENGTH)) {
        throw engineError('DOCUMENT_PAYLOAD_INVALID', 'The document creation payload is invalid or too large.');
      }
      const result = await invoke('document.create', {
        title: validateTitle(input.title),
        text: input.text || ''
      });
      if (!isRecord(result) || !validateDocumentId(result.documentId)) {
        throw engineError('ADAPTER_RESPONSE_INVALID', 'The native adapter did not return a valid document identifier.');
      }
      activeDocumentId = result.documentId;
      return result;
    }

    async function openDocument(input = {}) {
      if (!isRecord(input) || !isRecord(input.model) || !Array.isArray(input.model.body)) {
        throw engineError('DOCUMENT_MODEL_INVALID', 'A structured document model is required.');
      }
      const result = await invoke('document.open', {
        title: validateTitle(input.title),
        model: input.model
      });
      if (!isRecord(result) || !validateDocumentId(result.documentId)) {
        throw engineError('ADAPTER_RESPONSE_INVALID', 'The native adapter did not return a valid document identifier.');
      }
      activeDocumentId = result.documentId;
      return result;
    }

    function withActiveDocument(payload = {}) {
      return { ...payload, documentId: requireActiveDocument() };
    }

    async function importHtmlDocument(input = {}) {
      if (!isRecord(input) || typeof input.html !== 'string' || !input.html.trim()) {
        throw engineError('DOCUMENT_HTML_INVALID', 'A non-empty Pages HTML document is required.');
      }
      if (typeof TextEncoder !== 'function' || new TextEncoder().encode(input.html).byteLength > MAX_HTML_BYTES) {
        throw engineError('DOCUMENT_HTML_TOO_LARGE', 'The Pages HTML document exceeds the 700 KB import limit.');
      }
      const pageSettings = input.pageSettings === undefined
        ? { size: 'A4', orientation: 'portrait', margin: 'normal' }
        : input.pageSettings;
      if (!isRecord(pageSettings)
          || !PAGE_SIZES.includes(pageSettings.size)
          || !PAGE_ORIENTATIONS.includes(pageSettings.orientation)
          || !PAGE_MARGINS.includes(pageSettings.margin)) {
        throw engineError('PAGE_SETTINGS_INVALID', 'The Pages paper size, orientation or margin preset is invalid.');
      }
      const result = await invoke('document.importHtml', {
        title: validateTitle(input.title),
        html: input.html,
        pageSettings
      });
      if (!isRecord(result) || !validateDocumentId(result.documentId) || result.importedFrom !== 'html') {
        throw engineError('ADAPTER_RESPONSE_INVALID', 'The native adapter did not return a valid imported HTML document.');
      }
      activeDocumentId = result.documentId;
      return result;
    }

    async function importDocxSource(input = {}) {
      if (!isRecord(input) || typeof input.sourceId !== 'string' || !/^[a-f0-9]{64}$/.test(input.sourceId)) {
        throw engineError('DOCX_SOURCE_ID_INVALID', 'A retained DOCX source identifier must be a SHA-256 value.');
      }
      const title = validateTitle(input.title);
      const capabilities = await getCapabilities();
      if (!capabilities.enabled) {
        throw engineError('ADAPTER_DISABLED', 'The native document engine is not enabled.', capabilities.reason || 'ADAPTER_DISABLED');
      }
      for (const operation of [
        'document.importDocx.start',
        'document.importDocx.chunk',
        'document.importDocx.finish',
        'document.importDocx.cancel'
      ]) {
        if (!capabilities.operations.includes(operation)) {
          throw engineError('OPERATION_NOT_SUPPORTED', 'Retained DOCX import is not available in this adapter build.');
        }
      }
      if (typeof bridge.importNativeDocxDocument !== 'function') {
        throw engineError('BRIDGE_METHOD_MISSING', 'The Brightdesk preload bridge does not expose retained DOCX import.');
      }
      let result;
      try {
        result = await bridge.importNativeDocxDocument({ sourceId: input.sourceId, title });
      } catch (error) {
        capabilitiesPromise = null;
        throw error;
      }
      if (!isRecord(result) || !validateDocumentId(result.documentId) || result.importedFrom !== 'docx') {
        throw engineError('ADAPTER_RESPONSE_INVALID', 'The native adapter did not return a valid imported DOCX document.');
      }
      activeDocumentId = result.documentId;
      return result;
    }


    return Object.freeze({
      getCapabilities,
      createDocument,
      openDocument,
      importDocxSource,
      readStoredModel: async input => {
        const payload = validateStoredModelInput(input, false);
        if (typeof bridge.readCachedWordCraftModel !== 'function') {
          throw engineError('BRIDGE_METHOD_MISSING', 'The Brightdesk preload bridge does not expose the local WordCraft model cache.');
        }
        const result = await bridge.readCachedWordCraftModel(payload);
        if (result === null) return null;
        if (!isRecord(result) || result.documentId !== payload.documentId
            || result.schemaVersion !== 1 || result.modelFormatVersion !== 1
            || !isRecord(result.model) || !Array.isArray(result.model.body)) {
          throw engineError('ADAPTER_RESPONSE_INVALID', 'The local WordCraft model cache returned an invalid record.');
        }
        return result;
      },
      writeStoredModel: async input => {
        const payload = validateStoredModelInput(input, true);
        if (typeof bridge.writeCachedWordCraftModel !== 'function') {
          throw engineError('BRIDGE_METHOD_MISSING', 'The Brightdesk preload bridge does not expose the local WordCraft model cache.');
        }
        const result = await bridge.writeCachedWordCraftModel(payload);
        if (!isRecord(result) || result.documentId !== payload.documentId
            || result.schemaVersion !== 1 || result.modelFormatVersion !== 1
            || typeof result.modelSha256 !== 'string'
            || typeof result.sourceHtmlSha256 !== 'string') {
          throw engineError('ADAPTER_RESPONSE_INVALID', 'The local WordCraft model cache did not confirm a valid stored record.');
        }
        return result;
      },
      removeStoredModel: async input => {
        if (!isRecord(input)
            || typeof input.documentId !== 'string'
            || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.documentId)) {
          throw engineError('WORDCRAFT_CACHE_REQUEST_INVALID', 'The local WordCraft cache document identifier is invalid.');
        }
        if (typeof bridge.removeCachedWordCraftModel !== 'function') {
          throw engineError('BRIDGE_METHOD_MISSING', 'The Brightdesk preload bridge does not expose local WordCraft model removal.');
        }
        const removed = await bridge.removeCachedWordCraftModel({ documentId: input.documentId.toLowerCase() });
        if (typeof removed !== 'boolean') {
          throw engineError('ADAPTER_RESPONSE_INVALID', 'The local WordCraft model cache returned an invalid deletion result.');
        }
        return removed;
      },
      importHtmlDocument,
      exportHtmlDocument: async () => {
        const result = await invoke('document.exportHtml', withActiveDocument());
        if (!isRecord(result) || result.mediaType !== 'text/html'
            || typeof result.html !== 'string'
            || typeof TextEncoder !== 'function'
            || new TextEncoder().encode(result.html).byteLength > MAX_HTML_BYTES) {
          throw engineError('ADAPTER_RESPONSE_INVALID', 'The native adapter did not return bounded Pages HTML.');
        }
        return result;
      },
      exportDocxDocument: async (input = {}) => {
        if (!isRecord(input)) throw engineError('DOCX_EXPORT_REQUEST_INVALID', 'The Word DOCX export request is invalid.');
        const documentId = requireActiveDocument();
        const title = validateTitle(input.title);
        const capabilities = await getCapabilities();
        if (!capabilities.enabled) {
          throw engineError('ADAPTER_DISABLED', 'The native document engine is not enabled.', capabilities.reason || 'ADAPTER_DISABLED');
        }
        for (const operation of ['document.exportDocx.start', 'document.exportDocx.chunk', 'document.exportDocx.finish', 'document.exportDocx.cancel']) {
          if (!capabilities.operations.includes(operation)) {
            throw engineError('OPERATION_NOT_SUPPORTED', 'Chunked Word DOCX export is not available in this adapter build.');
          }
        }
        if (typeof bridge.exportNativeDocxDocument !== 'function') {
          throw engineError('BRIDGE_METHOD_MISSING', 'The Brightdesk preload bridge does not expose trusted Word DOCX export.');
        }
        const result = await bridge.exportNativeDocxDocument({ documentId, title });
        if (result?.canceled === true) return Object.freeze({ canceled: true });
        if (!isRecord(result) || result.exportedWordCraftDocx !== true
            || !Number.isSafeInteger(result.bytes) || result.bytes < 4 || result.bytes > MAX_DOCX_BYTES
            || typeof result.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(result.sha256)) {
          throw engineError('ADAPTER_RESPONSE_INVALID', 'The trusted Word DOCX export did not confirm a valid saved document.');
        }
        return result;
      },
      snapshotDocument: async () => invoke('document.snapshot', withActiveDocument()),
      closeDocument: async () => {
        const documentId = requireActiveDocument();
        const result = await invoke('document.close', { documentId });
        activeDocumentId = null;
        return result;
      },
      replaceText: async input => {
        if (!isRecord(input)) {
          throw engineError('TEXT_EDIT_INVALID', 'The text-edit request is invalid or too large.');
        }
        const paragraphPath = normalizeParagraphPath(input);
        if (!paragraphPath
            || !Number.isSafeInteger(input.startOffset) || input.startOffset < 0
            || typeof input.expectedText !== 'string' || !input.expectedText
            || typeof input.replacementText !== 'string'
            || typeof TextEncoder !== 'function'
            || new TextEncoder().encode(input.expectedText).byteLength > MAX_TEXT_LENGTH
            || new TextEncoder().encode(input.replacementText).byteLength > MAX_TEXT_LENGTH) {
          throw engineError('TEXT_EDIT_INVALID', 'The text-edit request is invalid or too large.');
        }
        // Paragraph paths address top-level paragraphs and paragraphs nested in table cells.
        // startOffset remains a UTF-8 byte offset, matching WordCraft's paragraph/run model.
        return invoke('document.replaceText', withActiveDocument({
          paragraphPath,
          startOffset: input.startOffset,
          expectedText: input.expectedText,
          replacementText: input.replacementText
        }));
      },
      undo: async () => invoke('document.undo', withActiveDocument()),
      redo: async () => invoke('document.redo', withActiveDocument()),
      layout: async () => invoke('document.layout', withActiveDocument()),
      renderPage: async (pageIndex = 0, scale = 1) => {
        if (!Number.isInteger(pageIndex) || pageIndex < 0 || !Number.isFinite(scale) || scale < 0.25 || scale > 1.5) {
          throw engineError('RENDER_OPTIONS_INVALID', 'The page index or preview scale is invalid.');
        }
        return invoke('document.render', withActiveDocument({ pageIndex, scale }));
      },
      getActiveDocumentId: () => activeDocumentId,
      clearActiveDocument: () => { activeDocumentId = null; }
    });
  }

  const api = Object.freeze({
    protocolVersion: PROTOCOL_VERSION,
    requiredOperations: REQUIRED_OPERATIONS,
    createClient
  });
  root.BrightdeskPagesDocumentEngine = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window === 'object' ? window : globalThis);
