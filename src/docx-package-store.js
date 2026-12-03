'use strict';

const fs = require('node:fs/promises');
const fsConstants = require('node:fs').constants;
const path = require('node:path');
const crypto = require('node:crypto');
const { validateWordprocessingModel } = require('./docx-wordprocessing-model');

const MAX_DOCX_SOURCE_FILE_BYTES = 50 * 1024 * 1024;
const MAX_DOCX_SOURCE_STORAGE_BYTES = 500 * 1024 * 1024;
const MAX_DOCX_MODEL_FILE_BYTES = 32 * 1024 * 1024;
const MAX_DOCX_MODEL_STORAGE_BYTES = 500 * 1024 * 1024;
const PACKAGE_ID_PATTERN = /^[a-f0-9]{64}$/;

function packageIdForBytes(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function assertPackageId(id) {
  if (typeof id !== 'string' || !PACKAGE_ID_PATTERN.test(id)) {
    throw new Error('The retained DOCX package identifier is invalid.');
  }
  return id;
}

class DocxPackageStore {
  constructor(userDataDirectory, options = {}) {
    if (typeof userDataDirectory !== 'string' || !userDataDirectory.trim()) {
      throw new Error('A local user-data directory is required for DOCX package storage.');
    }
    this.directory = path.join(userDataDirectory, 'docx-packages');
    this.maxFileBytes = Number.isSafeInteger(options.maxFileBytes) && options.maxFileBytes > 0
      ? Math.min(options.maxFileBytes, MAX_DOCX_SOURCE_FILE_BYTES)
      : MAX_DOCX_SOURCE_FILE_BYTES;
    this.maxTotalBytes = Number.isSafeInteger(options.maxTotalBytes) && options.maxTotalBytes > 0
      ? Math.min(options.maxTotalBytes, MAX_DOCX_SOURCE_STORAGE_BYTES)
      : MAX_DOCX_SOURCE_STORAGE_BYTES;
    // The Electron main process shares one store instance. Serialising writes
    // prevents simultaneous imports from both passing the aggregate-size check.
    this.storeQueue = Promise.resolve();
    this.modelStoreQueue = Promise.resolve();
  }

  packagePath(id) {
    return path.join(this.directory, `${assertPackageId(id)}.docx`);
  }

  async ensureDirectory() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    const info = await fs.lstat(this.directory);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new Error('The retained DOCX package folder must be a real directory.');
    }
    await fs.chmod(this.directory, 0o700).catch(() => {});
    return this.directory;
  }

  modelPath(id) {
    return path.join(this.directory, `${assertPackageId(id)}.model.json`);
  }

  async readModelDirectoryUsage() {
    const entries = await fs.readdir(this.directory, { withFileTypes: true });
    let totalBytes = 0;
    for (const entry of entries) {
      if (!entry.name.endsWith('.model.json')) continue;
      if (entry.isSymbolicLink() || !entry.isFile() || !/^[a-f0-9]{64}\\.model\\.json$/.test(entry.name)) {
        throw new Error('The retained DOCX model folder contains an unexpected entry.');
      }
      const info = await fs.lstat(path.join(this.directory, entry.name));
      if (info.isSymbolicLink() || !info.isFile() || info.size <= 0 || info.size > MAX_DOCX_MODEL_FILE_BYTES) {
        throw new Error('A retained DOCX model has invalid file metadata.');
      }
      totalBytes += info.size;
      if (totalBytes > MAX_DOCX_MODEL_STORAGE_BYTES) {
        throw new Error('Retained DOCX models exceed the local storage limit.');
      }
    }
    return totalBytes;
  }

  storeModel(id, value) {
    const sourceId = assertPackageId(id);
    const operation = () => this.storeModelOnce(sourceId, value);
    const pending = this.modelStoreQueue.then(operation, operation);
    this.modelStoreQueue = pending.then(() => undefined, () => undefined);
    return pending;
  }

  async storeModelOnce(id, value) {
    await this.ensureDirectory();
    // A model is meaningful only beside the exact source package it describes.
    await this.read(id);
    const model = validateWordprocessingModel(value);
    const modelJson = JSON.stringify(model);
    const modelSha256 = crypto.createHash('sha256').update(modelJson).digest('hex');
    const bytes = Buffer.from(JSON.stringify({
      schemaVersion: 1,
      sourcePackageId: id,
      modelSha256,
      model
    }), 'utf8');
    if (bytes.length > MAX_DOCX_MODEL_FILE_BYTES) {
      throw new Error('The structured DOCX source model exceeds the 32 MB local retention limit.');
    }

    try {
      const existing = await this.readModel(id);
      const existingJson = JSON.stringify(existing);
      if (crypto.createHash('sha256').update(existingJson).digest('hex') === modelSha256) return id;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    const usedBytes = await this.readModelDirectoryUsage();
    if (usedBytes + bytes.length > MAX_DOCX_MODEL_STORAGE_BYTES) {
      throw new Error('Local DOCX model retention is full. The original document remains retained.');
    }

    const destination = this.modelPath(id);
    const temporary = path.join(this.directory, `.${id}.model.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`);
    let handle;
    try {
      handle = await fs.open(temporary, 'wx', 0o600);
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = null;
      await fs.rename(temporary, destination);
      await fs.chmod(destination, 0o600).catch(() => {});
      return id;
    } catch (error) {
      if (handle) await handle.close().catch(() => {});
      await fs.unlink(temporary).catch(() => {});
      throw error;
    }
  }

  async readModel(id) {
    await this.read(id);
    const destination = this.modelPath(id);
    const beforeOpen = await fs.lstat(destination);
    if (beforeOpen.isSymbolicLink() || !beforeOpen.isFile()) {
      throw new Error('The retained DOCX model must be a regular file, not a symbolic link.');
    }
    if (beforeOpen.size <= 0 || beforeOpen.size > MAX_DOCX_MODEL_FILE_BYTES) {
      throw new Error('The retained DOCX model is empty or exceeds its file-size limit.');
    }

    let handle;
    try {
      handle = await fs.open(destination, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
      const opened = await handle.stat();
      if (!opened.isFile() || opened.dev !== beforeOpen.dev || opened.ino !== beforeOpen.ino) {
        throw new Error('The retained DOCX model changed while it was being opened.');
      }
      const bytes = await handle.readFile();
      if (bytes.length !== beforeOpen.size) {
        throw new Error('The retained DOCX model changed while it was being read.');
      }

      let record;
      try { record = JSON.parse(bytes.toString('utf8')); }
      catch { throw new Error('The retained DOCX model contains invalid JSON.'); }
      if (
        !record ||
        record.schemaVersion !== 1 ||
        record.sourcePackageId !== id ||
        typeof record.modelSha256 !== 'string' ||
        !/^[a-f0-9]{64}$/.test(record.modelSha256)
      ) {
        throw new Error('The retained DOCX model metadata is invalid.');
      }
      const model = validateWordprocessingModel(record.model);
      const modelJson = JSON.stringify(model);
      const digest = crypto.createHash('sha256').update(modelJson).digest('hex');
      if (digest !== record.modelSha256) {
        throw new Error('The retained DOCX model failed its integrity check.');
      }
      return model;
    } finally {
      if (handle) await handle.close();
    }
  }

  async hasModel(id) {
    try {
      await this.readModel(id);
      return true;
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }

  async readDirectoryUsage() {
    const entries = await fs.readdir(this.directory, { withFileTypes: true });
    let totalBytes = 0;
    for (const entry of entries) {
      if (!entry.name.endsWith('.docx')) continue;
      if (entry.isSymbolicLink() || !entry.isFile() || !/^[a-f0-9]{64}\.docx$/.test(entry.name)) {
        throw new Error('The retained DOCX package folder contains an unexpected entry.');
      }
      const info = await fs.lstat(path.join(this.directory, entry.name));
      if (info.isSymbolicLink() || !info.isFile() || info.size <= 0 || info.size > this.maxFileBytes) {
        throw new Error('A retained DOCX package has invalid file metadata.');
      }
      totalBytes += info.size;
      if (totalBytes > this.maxTotalBytes) {
        throw new Error('Retained DOCX packages exceed the local storage limit.');
      }
    }
    return totalBytes;
  }

  store(value) {
    // Copy caller-owned memory before the first await so the identifier and
    // bytes written to disk cannot diverge if the caller reuses its buffer.
    const bytes = Buffer.isBuffer(value) || value instanceof Uint8Array
      ? Buffer.from(value)
      : null;
    if (!bytes || bytes.length === 0 || bytes.length > this.maxFileBytes) {
      return Promise.reject(new Error('The original DOCX package is empty or exceeds the local retention limit.'));
    }

    const operation = () => this.storeOnce(bytes);
    const pending = this.storeQueue.then(operation, operation);
    this.storeQueue = pending.then(() => undefined, () => undefined);
    return pending;
  }

  async storeOnce(bytes) {
    await this.ensureDirectory();
    const id = packageIdForBytes(bytes);
    const destination = this.packagePath(id);

    try {
      const existing = await this.read(id);
      if (existing.equals(bytes)) return id;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    const usedBytes = await this.readDirectoryUsage();
    if (usedBytes + bytes.length > this.maxTotalBytes) {
      throw new Error('Local DOCX package retention is full. The document can still be opened, but its original package will not be retained.');
    }

    const temporary = path.join(this.directory, `.${id}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`);
    let handle;
    try {
      handle = await fs.open(temporary, 'wx', 0o600);
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = null;
      try {
        await fs.rename(temporary, destination);
      } catch (error) {
        if (error.code !== 'EEXIST' && error.code !== 'EPERM') throw error;
        const existing = await this.read(id);
        if (!existing.equals(bytes)) throw new Error('A retained DOCX package changed during storage.');
        await fs.unlink(temporary).catch(() => {});
      }
      await fs.chmod(destination, 0o600).catch(() => {});
      return id;
    } catch (error) {
      if (handle) await handle.close().catch(() => {});
      await fs.unlink(temporary).catch(() => {});
      throw error;
    }
  }

  async read(id) {
    const destination = this.packagePath(id);
    const beforeOpen = await fs.lstat(destination);
    if (beforeOpen.isSymbolicLink() || !beforeOpen.isFile()) {
      throw new Error('The retained DOCX package must be a regular file, not a symbolic link.');
    }
    if (beforeOpen.size <= 0 || beforeOpen.size > this.maxFileBytes) {
      throw new Error('The retained DOCX package is empty or exceeds its file-size limit.');
    }

    let handle;
    try {
      handle = await fs.open(destination, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
      const opened = await handle.stat();
      if (!opened.isFile() || opened.dev !== beforeOpen.dev || opened.ino !== beforeOpen.ino) {
        throw new Error('The retained DOCX package changed while it was being opened.');
      }
      const bytes = await handle.readFile();
      if (bytes.length !== beforeOpen.size || packageIdForBytes(bytes) !== id) {
        throw new Error('The retained DOCX package failed its integrity check.');
      }
      return bytes;
    } finally {
      if (handle) await handle.close();
    }
  }

  async has(id) {
    try {
      await this.read(id);
      return true;
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }
}

module.exports = {
  DocxPackageStore,
  MAX_DOCX_SOURCE_FILE_BYTES,
  MAX_DOCX_SOURCE_STORAGE_BYTES,
  MAX_DOCX_MODEL_FILE_BYTES,
  MAX_DOCX_MODEL_STORAGE_BYTES,
  PACKAGE_ID_PATTERN,
  assertPackageId,
  packageIdForBytes
};
