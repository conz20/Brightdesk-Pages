'use strict';

const fs = require('node:fs/promises');
const fsConstants = require('node:fs').constants;
const path = require('node:path');
const crypto = require('node:crypto');
const { normalizePageLayout } = require('./page-layout');
const { normaliseDocxLossReport } = require('./docx-loss-report');
const { normaliseReviewComments } = require('./pages-review-comments');
const { normalizeStyleSet, normalizeWatermark, normalizePageColor, normalizePageBorder } = require('./pages-style-sets');

const MAX_RECOVERY_HTML_BYTES = 10 * 1024 * 1024;
const MAX_RECOVERY_FILE_BYTES = MAX_RECOVERY_HTML_BYTES * 6 + 256 * 1024;
const MAX_RECOVERY_TITLE_BYTES = 1000;
const RECOVERY_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const DOCX_SOURCE_ID_PATTERN = /^[a-f0-9]{64}$/;

function assertRecoveryId(id) {
  if (typeof id !== 'string' || !RECOVERY_ID_PATTERN.test(id)) {
    throw new Error('Recovery snapshot identifier is invalid.');
  }
  return id;
}

function normalizeImportWarnings(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .filter(item => typeof item === 'string')
    .map(item => item.trim().slice(0, 1000))
    .filter(item => item && !seen.has(item) && seen.add(item))
    .slice(0, 20);
}

function validateSnapshot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Recovery snapshot is invalid.');
  }
  const id = assertRecoveryId(value.id);
  if (value.schemaVersion !== 1) throw new Error('Recovery snapshot format is unsupported.');
  if (value.productId !== 'pages') throw new Error('Recovery snapshot product is not supported.');
  if (typeof value.title !== 'string' || !value.title.trim() || Buffer.byteLength(value.title, 'utf8') > MAX_RECOVERY_TITLE_BYTES) {
    throw new Error('Recovery snapshot title is invalid.');
  }
  if (typeof value.html !== 'string') throw new Error('Recovery snapshot HTML must be text.');
  if (Buffer.byteLength(value.html, 'utf8') > MAX_RECOVERY_HTML_BYTES) {
    throw new Error('Recovery snapshot exceeds the 10 MB HTML limit.');
  }
  if (typeof value.savedAt !== 'string' || Number.isNaN(Date.parse(value.savedAt))) {
    throw new Error('Recovery snapshot timestamp is invalid.');
  }
  const hasStrictDocxExport = value.strictDocxExport !== undefined;
  if (hasStrictDocxExport && typeof value.strictDocxExport !== 'boolean') {
    throw new Error('Recovery snapshot strict DOCX export preference is invalid.');
  }
  const hasDocxLossReport = value.docxLossReport !== undefined && value.docxLossReport !== null;
  const docxLossReport = hasDocxLossReport ? normaliseDocxLossReport(value.docxLossReport) : null;
  if (hasDocxLossReport && !docxLossReport) throw new Error('Recovery snapshot structured DOCX loss report is invalid.');
  const hasReviewComments = value.reviewComments !== undefined && value.reviewComments !== null;
  const reviewComments = hasReviewComments ? normaliseReviewComments(value.reviewComments) : null;
  if (hasReviewComments && !reviewComments) throw new Error('Recovery snapshot anchored review comments are invalid.');
  const hasDocxSourceId = value.docxSourceId !== undefined;
  const hasDocxSourceFingerprint = value.docxSourceFingerprint !== undefined;
  const hasDocxSourceLayoutFingerprint = value.docxSourceLayoutFingerprint !== undefined;
  if (
    hasDocxSourceId !== hasDocxSourceFingerprint ||
    (hasDocxSourceId && (typeof value.docxSourceId !== 'string' || !DOCX_SOURCE_ID_PATTERN.test(value.docxSourceId))) ||
    (hasDocxSourceFingerprint && (typeof value.docxSourceFingerprint !== 'string' || !DOCX_SOURCE_ID_PATTERN.test(value.docxSourceFingerprint))) ||
    (hasDocxSourceLayoutFingerprint && (!hasDocxSourceId || !hasDocxSourceFingerprint || typeof value.docxSourceLayoutFingerprint !== 'string' || !DOCX_SOURCE_ID_PATTERN.test(value.docxSourceLayoutFingerprint)))
  ) {
    throw new Error('Recovery snapshot retained DOCX package metadata is invalid.');
  }
  return {
    schemaVersion: 1,
    id,
    productId: 'pages',
    title: value.title,
    html: value.html,
    importWarnings: normalizeImportWarnings(value.importWarnings),
    ...(hasStrictDocxExport ? { strictDocxExport: value.strictDocxExport } : {}),
    ...(hasDocxLossReport ? { docxLossReport } : {}),
    ...(hasReviewComments ? { reviewComments } : {}),
    ...(hasDocxSourceId ? {
      docxSourceId: value.docxSourceId,
      docxSourceFingerprint: value.docxSourceFingerprint,
      ...(hasDocxSourceLayoutFingerprint ? { docxSourceLayoutFingerprint: value.docxSourceLayoutFingerprint } : {})
    } : {}),
    pageSettings: normalizePageLayout(value.pageSettings || {}),
    styleSet: normalizeStyleSet(value.styleSet),
    watermark: normalizeWatermark(value.watermark),
    pageColor: normalizePageColor(value.pageColor),
    pageBorder: normalizePageBorder(value.pageBorder),
    savedAt: new Date(value.savedAt).toISOString()
  };
}

class RecoveryService {
  constructor(userDataDirectory) {
    if (typeof userDataDirectory !== 'string' || !userDataDirectory.trim()) {
      throw new Error('A local user-data directory is required for document recovery.');
    }
    this.directory = path.join(userDataDirectory, 'recovery');
  }

  snapshotPath(id) {
    return path.join(this.directory, `${assertRecoveryId(id)}.json`);
  }

  async ensureDirectory() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    const info = await fs.lstat(this.directory);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new Error('The local recovery folder must be a real directory.');
    }
    await fs.chmod(this.directory, 0o700).catch(() => {});
    return this.directory;
  }

  async readSnapshotFile(filePath) {
    const beforeOpen = await fs.lstat(filePath);
    if (beforeOpen.isSymbolicLink() || !beforeOpen.isFile()) {
      throw new Error('Recovery snapshot must be a regular file, not a symbolic link.');
    }
    if (beforeOpen.size <= 0 || beforeOpen.size > MAX_RECOVERY_FILE_BYTES) {
      throw new Error('Recovery snapshot is empty or exceeds its file-size limit.');
    }

    let handle;
    try {
      handle = await fs.open(filePath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
      const opened = await handle.stat();
      if (!opened.isFile() || opened.dev !== beforeOpen.dev || opened.ino !== beforeOpen.ino) {
        throw new Error('Recovery snapshot changed while it was being opened.');
      }
      const text = await handle.readFile('utf8');
      let parsed;
      try { parsed = JSON.parse(text); }
      catch { throw new Error('Recovery snapshot contains invalid JSON.'); }
      return validateSnapshot(parsed);
    } finally {
      if (handle) await handle.close();
    }
  }

  async saveSnapshot(payload) {
    await this.ensureDirectory();
    const record = validateSnapshot({
      schemaVersion: 1,
      id: payload?.id,
      productId: payload?.productId,
      title: payload?.title,
      html: payload?.html,
      importWarnings: payload?.importWarnings,
      docxLossReport: payload?.docxLossReport,
      reviewComments: payload?.reviewComments,
      strictDocxExport: payload?.strictDocxExport,
      docxSourceId: payload?.docxSourceId,
      docxSourceFingerprint: payload?.docxSourceFingerprint,
      docxSourceLayoutFingerprint: payload?.docxSourceLayoutFingerprint,
      pageSettings: payload?.pageSettings || {},
      styleSet: payload?.styleSet,
      watermark: payload?.watermark,
      pageColor: payload?.pageColor,
      pageBorder: payload?.pageBorder,
      savedAt: new Date().toISOString()
    });
    const destination = this.snapshotPath(record.id);
    const temporary = `${destination}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`;
    let handle;
    try {
      handle = await fs.open(temporary, 'wx', 0o600);
      await handle.writeFile(`${JSON.stringify(record)}\n`, 'utf8');
      await handle.sync();
      await handle.close();
      handle = null;
      await fs.rename(temporary, destination);
      await fs.chmod(destination, 0o600).catch(() => {});
      return record;
    } catch (error) {
      if (handle) await handle.close().catch(() => {});
      await fs.unlink(temporary).catch(() => {});
      throw error;
    }
  }

  async listSnapshots() {
    await this.ensureDirectory();
    const entries = await fs.readdir(this.directory, { withFileTypes: true });
    const snapshots = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const id = entry.name.slice(0, -5);
      if (!RECOVERY_ID_PATTERN.test(id)) continue;
      try {
        const record = await this.readSnapshotFile(path.join(this.directory, entry.name));
        snapshots.push({ id: record.id, productId: record.productId, title: record.title, savedAt: record.savedAt });
      } catch {
        // Corrupt or replaced entries are not offered for recovery.
      }
    }
    return snapshots.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
  }

  async readSnapshot(id) {
    await this.ensureDirectory();
    const filePath = this.snapshotPath(id);
    try { return await this.readSnapshotFile(filePath); }
    catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  async deleteSnapshot(id) {
    await this.ensureDirectory();
    const filePath = this.snapshotPath(id);
    let info;
    try { info = await fs.lstat(filePath); }
    catch (error) { if (error.code === 'ENOENT') return false; throw error; }
    if (info.isSymbolicLink() || !info.isFile()) {
      throw new Error('Recovery snapshot must be a regular file, not a symbolic link.');
    }
    await fs.unlink(filePath);
    return true;
  }
}

module.exports = { RecoveryService, MAX_RECOVERY_HTML_BYTES, MAX_RECOVERY_FILE_BYTES, assertRecoveryId, validateSnapshot };
