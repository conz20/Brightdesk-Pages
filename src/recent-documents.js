'use strict';

const fs = require('node:fs/promises');
const fsConstants = require('node:fs').constants;
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_RECENT_DOCUMENTS = 40;
const MAX_PINNED_DOCUMENTS = 12;
const MAX_RECENT_FILE_BYTES = 512 * 1024;
const RECENT_ID_PATTERN = /^[a-f0-9]{64}$/;
const MAX_PATH_BYTES = 4096;

function assertRecentId(id) {
  if (typeof id !== 'string' || !RECENT_ID_PATTERN.test(id)) {
    throw new Error('Recent document identifier is invalid.');
  }
  return id;
}

function normalisePath(value) {
  if (typeof value !== 'string' || !value.trim() || Buffer.byteLength(value, 'utf8') > MAX_PATH_BYTES || !path.isAbsolute(value)) {
    throw new Error('Recent document path is invalid.');
  }
  return path.normalize(value);
}

function recentId(filePath) {
  const identity = process.platform === 'win32' ? filePath.toLowerCase() : filePath;
  return crypto.createHash('sha256').update(identity).digest('hex');
}

function normaliseRecentRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Recent document record is invalid.');
  const filePath = normalisePath(value.filePath);
  const id = recentId(filePath);
  if (value.id !== id) throw new Error('Recent document identity does not match its path.');
  if (typeof value.openedAt !== 'string' || Number.isNaN(Date.parse(value.openedAt))) {
    throw new Error('Recent document timestamp is invalid.');
  }
  return { id, filePath, openedAt: new Date(value.openedAt).toISOString(), pinned: value.pinned === true };
}

function sortRecentRecords(records) {
  return [...records].sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.openedAt) - Date.parse(a.openedAt));
}

class RecentDocumentsService {
  constructor(userDataDirectory, options = {}) {
    if (typeof userDataDirectory !== 'string' || !userDataDirectory.trim()) {
      throw new Error('A local user-data directory is required for recent documents.');
    }
    this.directory = path.join(userDataDirectory, 'recent-documents');
    this.filePath = path.join(this.directory, 'index.json');
    this.maxEntries = Number.isInteger(options.maxEntries) ? Math.max(1, Math.min(MAX_RECENT_DOCUMENTS, options.maxEntries)) : MAX_RECENT_DOCUMENTS;
    this.maxPinned = Number.isInteger(options.maxPinned) ? Math.max(0, Math.min(MAX_PINNED_DOCUMENTS, options.maxPinned)) : MAX_PINNED_DOCUMENTS;
    this.now = typeof options.now === 'function' ? options.now : () => new Date();
    this.mutationQueue = Promise.resolve();
  }

  runMutation(operation) {
    const next = this.mutationQueue.then(operation, operation);
    this.mutationQueue = next.catch(() => {});
    return next;
  }

  async ensureDirectory() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    const info = await fs.lstat(this.directory);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new Error('The recent documents folder must be a real directory.');
    }
    await fs.chmod(this.directory, 0o700).catch(() => {});
    return this.directory;
  }

  async readStore() {
    await this.ensureDirectory();
    let beforeOpen;
    try { beforeOpen = await fs.lstat(this.filePath); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    if (beforeOpen.isSymbolicLink() || !beforeOpen.isFile()) {
      throw new Error('Recent document history must be a regular file, not a symbolic link.');
    }
    if (beforeOpen.size < 2 || beforeOpen.size > MAX_RECENT_FILE_BYTES) {
      throw new Error('Recent document history is empty or exceeds its size limit.');
    }

    let handle;
    try {
      handle = await fs.open(this.filePath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
      const opened = await handle.stat();
      if (!opened.isFile() || opened.dev !== beforeOpen.dev || opened.ino !== beforeOpen.ino) {
        throw new Error('Recent document history changed while it was being opened.');
      }
      let parsed;
      try { parsed = JSON.parse(await handle.readFile('utf8')); }
      catch { throw new Error('Recent document history contains invalid JSON.'); }
      if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.entries) || parsed.entries.length > this.maxEntries) {
        throw new Error('Recent document history format is unsupported.');
      }
      const seen = new Set();
      const entries = parsed.entries.map(normaliseRecentRecord).filter(record => {
        if (seen.has(record.id)) return false;
        seen.add(record.id);
        return true;
      });
      if (entries.filter(record => record.pinned).length > this.maxPinned) {
        throw new Error('Recent document history contains too many pinned files.');
      }
      return sortRecentRecords(entries);
    } finally {
      if (handle) await handle.close();
    }
  }

  async writeStore(entries) {
    await this.ensureDirectory();
    const bounded = sortRecentRecords(entries).slice(0, this.maxEntries);
    const temporary = `${this.filePath}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`;
    let handle;
    try {
      handle = await fs.open(temporary, 'wx', 0o600);
      await handle.writeFile(`${JSON.stringify({ schemaVersion: 1, entries: bounded })}\n`, 'utf8');
      await handle.sync();
      await handle.close();
      handle = null;
      await fs.rename(temporary, this.filePath);
      await fs.chmod(this.filePath, 0o600).catch(() => {});
    } catch (error) {
      if (handle) await handle.close().catch(() => {});
      await fs.unlink(temporary).catch(() => {});
      throw error;
    }
    return bounded;
  }

  addRecent(filePath) {
    return this.runMutation(async () => {
      const canonicalPath = await fs.realpath(normalisePath(filePath));
      const info = await fs.stat(canonicalPath);
      if (!info.isFile()) throw new Error('Recent documents must point to a regular file.');
      const id = recentId(canonicalPath);
      const records = await this.readStore();
      const existing = records.find(record => record.id === id);
      const record = {
        id,
        filePath: canonicalPath,
        openedAt: this.now().toISOString(),
        pinned: existing?.pinned === true
      };
      await this.writeStore([record, ...records.filter(item => item.id !== id)]);
      return { id, displayName: path.basename(canonicalPath) };
    });
  }

  async isCanonicalRegularFile(filePath) {
    try {
      const resolved = await fs.realpath(filePath);
      const expected = path.normalize(filePath);
      const matches = process.platform === 'win32'
        ? resolved.toLowerCase() === expected.toLowerCase()
        : resolved === expected;
      if (!matches) return false;
      return (await fs.stat(resolved)).isFile();
    } catch { return false; }
  }

  async listRecent() {
    const records = await this.readStore();
    const results = [];
    for (const record of records) {
      const available = await this.isCanonicalRegularFile(record.filePath);
      const extension = path.extname(record.filePath).replace(/^\./, '').toUpperCase().slice(0, 12);
      results.push({
        id: record.id,
        displayName: path.basename(record.filePath).slice(0, 255),
        fileType: extension || 'FILE',
        openedAt: record.openedAt,
        pinned: record.pinned,
        available
      });
    }
    return results;
  }

  async resolvePath(id) {
    const validId = assertRecentId(id);
    const record = (await this.readStore()).find(item => item.id === validId);
    if (!record || !(await this.isCanonicalRegularFile(record.filePath))) return null;
    return record.filePath;
  }

  setPinned(id, pinned) {
    return this.runMutation(async () => {
      const validId = assertRecentId(id);
      if (typeof pinned !== 'boolean') throw new Error('Recent document pin state must be true or false.');
      const records = await this.readStore();
      const index = records.findIndex(item => item.id === validId);
      if (index < 0) return false;
      if (pinned && !records[index].pinned && records.filter(item => item.pinned).length >= this.maxPinned) {
        throw new Error(`You can pin up to ${this.maxPinned} recent documents.`);
      }
      records[index] = { ...records[index], pinned };
      await this.writeStore(records);
      return true;
    });
  }

  removeRecent(id) {
    return this.runMutation(async () => {
      const validId = assertRecentId(id);
      const records = await this.readStore();
      const remaining = records.filter(item => item.id !== validId);
      if (remaining.length === records.length) return false;
      await this.writeStore(remaining);
      return true;
    });
  }

  clearRecent() {
    return this.runMutation(async () => {
      await this.writeStore([]);
      return true;
    });
  }
}

module.exports = {
  RecentDocumentsService,
  MAX_RECENT_DOCUMENTS,
  MAX_PINNED_DOCUMENTS,
  assertRecentId,
  normaliseRecentRecord
};
