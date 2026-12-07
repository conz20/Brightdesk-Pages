'use strict';

const path = require('node:path');

const SUPPORTED_PAGES_EXTENSIONS = new Set(['.docx', '.txt', '.md', '.html', '.bdesk']);
const DEFAULT_OPEN_REQUEST_LIMIT = 12;
const MAX_EXTERNAL_PATH_LENGTH = 32768;

function pathApiForPlatform(platform) {
  return platform === 'win32' ? path.win32 : path.posix;
}

function normalizeExternalOpenPath(value, productId = 'pages', platform = process.platform) {
  if (productId !== 'pages' || typeof value !== 'string') return null;
  if (!value || value.length > MAX_EXTERNAL_PATH_LENGTH || value !== value.trim()) return null;
  if (value.includes(String.fromCharCode(0)) || value.startsWith('--') || /^file:/i.test(value)) return null;
  const pathApi = pathApiForPlatform(platform);
  if (platform === 'win32') {
    // Pages accepts local drive paths only. Reject UNC shares and device paths.
    const separator = String.fromCharCode(92);
    const hasLocalDrive = value.length > 2 &&
      /^[a-z]:$/i.test(value.slice(0, 2)) &&
      (value.charAt(2) === separator || value.charAt(2) === '/');
    if (!hasLocalDrive) return null;
  }
  if (!pathApi.isAbsolute(value)) return null;
  const normalized = pathApi.normalize(value);
  if (!normalized || normalized === pathApi.parse(normalized).root) return null;
  const extension = pathApi.extname(normalized).toLowerCase();
  if (!SUPPORTED_PAGES_EXTENSIONS.has(extension)) return null;
  return normalized;
}

function extractExternalOpenPaths(argumentsList, options = {}) {
  if (!Array.isArray(argumentsList)) return [];
  const productId = options.productId || 'pages';
  const platform = options.platform || process.platform;
  const pathApi = pathApiForPlatform(platform);
  const maxPaths = Number.isSafeInteger(options.maxPaths) && options.maxPaths > 0
    ? Math.min(options.maxPaths, DEFAULT_OPEN_REQUEST_LIMIT)
    : DEFAULT_OPEN_REQUEST_LIMIT;
  const output = [];
  const seen = new Set();
  for (const argument of argumentsList) {
    const normalized = normalizeExternalOpenPath(argument, productId, platform);
    if (!normalized) continue;
    const key = platform === 'win32' ? normalized.toLowerCase() : normalized;
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(normalized);
    if (output.length >= maxPaths) break;
  }
  return output;
}

function createOpenFileRequestQueue(limit = DEFAULT_OPEN_REQUEST_LIMIT, platform = process.platform) {
  const capacity = Number.isSafeInteger(limit) && limit > 0
    ? Math.min(limit, 100)
    : DEFAULT_OPEN_REQUEST_LIMIT;
  const pending = [];
  const seen = new Set();
  return {
    enqueue(filePath) {
      if (typeof filePath !== 'string' || !filePath) return false;
      const key = platform === 'win32' ? filePath.toLowerCase() : filePath;
      if (seen.has(key) || pending.length >= capacity) return false;
      pending.push(filePath);
      seen.add(key);
      return true;
    },
    drain() {
      const result = pending.splice(0, pending.length);
      seen.clear();
      return result;
    },
    clear() {
      pending.length = 0;
      seen.clear();
    },
    get size() {
      return pending.length;
    }
  };
}

module.exports = {
  SUPPORTED_PAGES_EXTENSIONS,
  DEFAULT_OPEN_REQUEST_LIMIT,
  normalizeExternalOpenPath,
  extractExternalOpenPaths,
  createOpenFileRequestQueue
};
