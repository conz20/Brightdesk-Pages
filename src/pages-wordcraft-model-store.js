'use strict';

const fs = require('node:fs/promises');
const fsConstants = require('node:fs').constants;
const path = require('node:path');
const crypto = require('node:crypto');
const { normalizePageLayout } = require('./page-layout');

const WORDCRAFT_MODEL_FORMAT_VERSION = 1;
const MAX_PAGES_WORDCRAFT_MODEL_FILE_BYTES = 32 * 1024 * 1024;
const MAX_PAGES_WORDCRAFT_MODEL_STORAGE_BYTES = 500 * 1024 * 1024;
const MAX_PAGES_WORDCRAFT_SOURCE_HTML_BYTES = 700 * 1024;
const MAX_MODEL_DEPTH = 64;
const MAX_MODEL_NODES = 250_000;
const MAX_MODEL_ARRAY_LENGTH = 100_000;
const DOCUMENT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function assertDocumentId(value) {
  if (typeof value !== 'string' || !DOCUMENT_ID_PATTERN.test(value)) {
    throw new Error('The Pages WordCraft document identifier is invalid.');
  }
  return value.toLowerCase();
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function assertPlainJsonValue(value, state, depth = 0) {
  state.nodes++;
  if (state.nodes > MAX_MODEL_NODES || depth > MAX_MODEL_DEPTH) {
    throw new Error('The WordCraft document model exceeds its safe depth or complexity limit.');
  }
  if (typeof value === 'string') {
    state.bytes += Buffer.byteLength(value, 'utf8');
    if (state.bytes > MAX_PAGES_WORDCRAFT_MODEL_FILE_BYTES) {
      throw new Error('The WordCraft document model exceeds its serialized size limit.');
    }
    return;
  }
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('The WordCraft document model contains a non-finite number.');
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > MAX_MODEL_ARRAY_LENGTH) throw new Error('The WordCraft document model contains an oversized array.');
    for (const item of value) assertPlainJsonValue(item, state, depth + 1);
    return;
  }
  if (typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new Error('The WordCraft document model must contain only plain JSON values.');
  }
  if (state.ancestors.has(value)) throw new Error('The WordCraft document model contains a circular reference.');
  state.ancestors.add(value);
  for (const [key, child] of Object.entries(value)) {
    if (!key || key.length > 256 || FORBIDDEN_KEYS.has(key)) {
      throw new Error('The WordCraft document model contains an unsafe object key.');
    }
    state.bytes += Buffer.byteLength(key, 'utf8');
    if (state.bytes > MAX_PAGES_WORDCRAFT_MODEL_FILE_BYTES) {
      throw new Error('The WordCraft document model exceeds its serialized size limit.');
    }
    assertPlainJsonValue(child, state, depth + 1);
  }
  state.ancestors.delete(value);
}

function validatePageSettings(value) {
  const input = value === undefined ? {} : value;
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.getPrototypeOf(input) !== Object.prototype) {
    throw new Error('The Pages WordCraft page settings are invalid.');
  }
  assertPlainJsonValue(input, { nodes: 0, bytes: 0, ancestors: new WeakSet() });
  const settings = normalizePageLayout(input);
  const json = JSON.stringify(settings);
  if (typeof json !== 'string' || Buffer.byteLength(json, 'utf8') > 4096) {
    throw new Error('The Pages WordCraft page settings exceed their size limit.');
  }
  return { settings, json };
}

function validateModel(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.body)) {
    throw new Error('The WordCraft document model is invalid; a structured body block array is required.');
  }
  if (value.body.length > 10_000) {
    throw new Error('The WordCraft document model contains too many top-level blocks.');
  }
  assertPlainJsonValue(value, { nodes: 0, bytes: 0, ancestors: new WeakSet() });
  let json;
  try { json = JSON.stringify(value); }
  catch { throw new Error('The WordCraft document model cannot be serialised as JSON.'); }
  if (typeof json !== 'string') throw new Error('The WordCraft document model cannot be serialised as JSON.');
  return { model: JSON.parse(json), json };
}

class PagesWordcraftModelStore {
  constructor(userDataDirectory, options = {}) {
    if (typeof userDataDirectory !== 'string' || !userDataDirectory.trim()) {
      throw new Error('A local user-data directory is required for Pages WordCraft model storage.');
    }
    this.directory = path.join(userDataDirectory, 'pages-wordcraft-models');
    this.maxFileBytes = Number.isSafeInteger(options.maxFileBytes) && options.maxFileBytes > 0
      ? Math.min(options.maxFileBytes, MAX_PAGES_WORDCRAFT_MODEL_FILE_BYTES)
      : MAX_PAGES_WORDCRAFT_MODEL_FILE_BYTES;
    this.maxTotalBytes = Number.isSafeInteger(options.maxTotalBytes) && options.maxTotalBytes > 0
      ? Math.min(options.maxTotalBytes, MAX_PAGES_WORDCRAFT_MODEL_STORAGE_BYTES)
      : MAX_PAGES_WORDCRAFT_MODEL_STORAGE_BYTES;
    this.writeQueue = Promise.resolve();
  }

  filePath(documentId) {
    return path.join(this.directory, `${assertDocumentId(documentId)}.json`);
  }

  async ensureDirectory() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    const info = await fs.lstat(this.directory);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new Error('The Pages WordCraft model folder must be a real directory.');
    }
    await fs.chmod(this.directory, 0o700).catch(() => {});
    return this.directory;
  }

  async readDirectoryUsage(excludeDocumentId = null) {
    const excluded = excludeDocumentId ? this.filePath(excludeDocumentId) : null;
    const entries = await fs.readdir(this.directory, { withFileTypes: true });
    let totalBytes = 0;
    for (const entry of entries) {
      if (!entry.name.endsWith('.json')) continue;
      if (entry.isSymbolicLink() || !entry.isFile()
          || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.json$/i.test(entry.name)) {
        throw new Error('The Pages WordCraft model folder contains an unexpected entry.');
      }
      const file = path.join(this.directory, entry.name);
      if (excluded && file === excluded) continue;
      const info = await fs.lstat(file);
      if (info.isSymbolicLink() || !info.isFile() || info.size <= 0 || info.size > this.maxFileBytes) {
        throw new Error('A Pages WordCraft model has invalid file metadata.');
      }
      totalBytes += info.size;
      if (totalBytes > this.maxTotalBytes) {
        throw new Error('Pages WordCraft model cache exceeds its local storage limit.');
      }
    }
    return totalBytes;
  }

  write(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return Promise.reject(new Error('A Pages WordCraft model record is required.'));
    }
    let documentId, sourceHtml, pageSettings, pageSettingsJson, model, modelJson;
    try {
      documentId = assertDocumentId(input.documentId);
      sourceHtml = input.sourceHtml;
      if (typeof sourceHtml !== 'string' || !sourceHtml.trim()
          || Buffer.byteLength(sourceHtml, 'utf8') > MAX_PAGES_WORDCRAFT_SOURCE_HTML_BYTES) {
        throw new Error('The Pages WordCraft source HTML is invalid or exceeds its size limit.');
      }
      ({ settings: pageSettings, json: pageSettingsJson } = validatePageSettings(input.pageSettings));
      ({ model, json: modelJson } = validateModel(input.model));
    } catch (error) {
      return Promise.reject(error);
    }

    const sourceHtmlSha256 = sha256Hex(sourceHtml);
    const modelSha256 = sha256Hex(modelJson);
    const pageSettingsSha256 = sha256Hex(pageSettingsJson);
    const operation = () => this.writeOnce({ documentId, sourceHtmlSha256, pageSettingsSha256, model, modelSha256 });
    const pending = this.writeQueue.then(operation, operation);
    this.writeQueue = pending.then(() => undefined, () => undefined);
    return pending;
  }

  async writeOnce({ documentId, sourceHtmlSha256, pageSettingsSha256, model, modelSha256 }) {
    await this.ensureDirectory();
    const record = {
      schemaVersion: 1,
      modelFormatVersion: WORDCRAFT_MODEL_FORMAT_VERSION,
      productId: 'pages',
      documentId,
      sourceHtmlSha256,
      pageSettingsSha256,
      modelSha256,
      savedAt: new Date().toISOString(),
      model
    };
    const bytes = Buffer.from(JSON.stringify(record), 'utf8');
    if (bytes.length > this.maxFileBytes) {
      throw new Error('The Pages WordCraft model exceeds its per-document size limit.');
    }

    const usedBytes = await this.readDirectoryUsage(documentId);
    if (usedBytes + bytes.length > this.maxTotalBytes) {
      throw new Error('Pages WordCraft model cache is full. The saved Pages document remains unchanged.');
    }

    const destination = this.filePath(documentId);
    const temporary = path.join(this.directory, `.${documentId}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`);
    let handle;
    try {
      handle = await fs.open(temporary, 'wx', 0o600);
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = null;
      await fs.rename(temporary, destination);
      await fs.chmod(destination, 0o600).catch(() => {});
      return {
        documentId,
        schemaVersion: 1,
        modelFormatVersion: WORDCRAFT_MODEL_FORMAT_VERSION,
        sourceHtmlSha256,
        pageSettingsSha256,
        modelSha256,
        savedAt: record.savedAt,
        bytes: bytes.length
      };
    } catch (error) {
      if (handle) await handle.close().catch(() => {});
      await fs.unlink(temporary).catch(() => {});
      throw error;
    }
  }

  async read(documentId, sourceHtml, pageSettingsInput = undefined) {
    const id = assertDocumentId(documentId);
    if (typeof sourceHtml !== 'string' || !sourceHtml.trim()
        || Buffer.byteLength(sourceHtml, 'utf8') > MAX_PAGES_WORDCRAFT_SOURCE_HTML_BYTES) {
      throw new Error('The Pages WordCraft source HTML is invalid or exceeds its size limit.');
    }
    const { json: pageSettingsJson } = validatePageSettings(pageSettingsInput);
    const pageSettingsSha256 = sha256Hex(pageSettingsJson);
    await this.ensureDirectory();
    const destination = this.filePath(id);
    let beforeOpen;
    try { beforeOpen = await fs.lstat(destination); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    if (beforeOpen.isSymbolicLink() || !beforeOpen.isFile()) {
      throw new Error('The Pages WordCraft model must be a regular file, not a symbolic link.');
    }
    if (beforeOpen.size <= 0 || beforeOpen.size > this.maxFileBytes) {
      throw new Error('The Pages WordCraft model is empty or exceeds its file-size limit.');
    }

    let handle;
    try {
      handle = await fs.open(destination, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
      const opened = await handle.stat();
      if (!opened.isFile() || opened.dev !== beforeOpen.dev || opened.ino !== beforeOpen.ino) {
        throw new Error('The Pages WordCraft model changed while it was being opened.');
      }
      const bytes = await handle.readFile();
      if (bytes.length !== beforeOpen.size) throw new Error('The Pages WordCraft model changed while it was being read.');
      let record;
      try { record = JSON.parse(bytes.toString('utf8')); }
      catch { throw new Error('The Pages WordCraft model contains invalid JSON.'); }
      if (!record || record.schemaVersion !== 1 || record.productId !== 'pages'
          || record.documentId !== id
          || typeof record.sourceHtmlSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(record.sourceHtmlSha256)
          || typeof record.pageSettingsSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(record.pageSettingsSha256)
          || typeof record.modelSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(record.modelSha256)
          || typeof record.savedAt !== 'string' || Number.isNaN(Date.parse(record.savedAt))) {
        throw new Error('The Pages WordCraft model metadata is invalid.');
      }
      if (record.modelFormatVersion !== WORDCRAFT_MODEL_FORMAT_VERSION) return null;
      const { model, json } = validateModel(record.model);
      if (sha256Hex(json) !== record.modelSha256) {
        throw new Error('The Pages WordCraft model failed its integrity check.');
      }
      if (sha256Hex(sourceHtml) !== record.sourceHtmlSha256 || pageSettingsSha256 !== record.pageSettingsSha256) return null;
      return {
        documentId: id,
        schemaVersion: 1,
        modelFormatVersion: WORDCRAFT_MODEL_FORMAT_VERSION,
        sourceHtmlSha256: record.sourceHtmlSha256,
        pageSettingsSha256: record.pageSettingsSha256,
        modelSha256: record.modelSha256,
        savedAt: new Date(record.savedAt).toISOString(),
        model
      };
    } finally {
      if (handle) await handle.close();
    }
  }

  async remove(documentId) {
    await this.ensureDirectory();
    const destination = this.filePath(documentId);
    let info;
    try { info = await fs.lstat(destination); }
    catch (error) { if (error.code === 'ENOENT') return false; throw error; }
    if (info.isSymbolicLink() || !info.isFile()) {
      throw new Error('The Pages WordCraft model must be a regular file, not a symbolic link.');
    }
    await fs.unlink(destination);
    return true;
  }
}

module.exports = {
  PagesWordcraftModelStore,
  WORDCRAFT_MODEL_FORMAT_VERSION,
  MAX_PAGES_WORDCRAFT_MODEL_FILE_BYTES,
  MAX_PAGES_WORDCRAFT_MODEL_STORAGE_BYTES,
  MAX_PAGES_WORDCRAFT_SOURCE_HTML_BYTES,
  assertDocumentId
};
