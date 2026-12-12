'use strict';

const path = require('node:path');
const { fileURLToPath } = require('node:url');

const PAGES_OPEN_FILE_EXTENSIONS = Object.freeze([
  '.docx',
  '.txt',
  '.md',
  '.html',
  '.bdesk'
]);
const supportedExtensions = new Set(PAGES_OPEN_FILE_EXTENSIONS);
const MAX_OPEN_FILE_PATH_LENGTH = 4096;
const MAX_OPEN_FILE_REQUESTS = 16;

function normalisePagesOpenPath(candidate, workingDirectory = process.cwd()) {
  if (
    typeof candidate !== 'string' ||
    candidate.length === 0 ||
    candidate.length > MAX_OPEN_FILE_PATH_LENGTH ||
    candidate.includes('\0') ||
    candidate.startsWith('--')
  ) {
    return null;
  }

  let localPath = candidate;
  if (/^file:/i.test(localPath)) {
    try {
      localPath = fileURLToPath(localPath);
    } catch {
      return null;
    }
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(localPath)) {
    return null;
  }

  let resolved;
  try {
    resolved = path.resolve(workingDirectory, localPath);
  } catch {
    return null;
  }

  const extension = path.extname(resolved).toLowerCase();
  if (!supportedExtensions.has(extension)) return null;
  return resolved;
}

function extractPagesOpenPaths(argv, workingDirectory = process.cwd()) {
  if (!Array.isArray(argv)) return [];

  const paths = [];
  const seen = new Set();
  for (const argument of argv) {
    const filePath = normalisePagesOpenPath(argument, workingDirectory);
    if (!filePath || seen.has(filePath)) continue;
    seen.add(filePath);
    paths.push(filePath);
    if (paths.length >= MAX_OPEN_FILE_REQUESTS) break;
  }
  return paths;
}

module.exports = {
  PAGES_OPEN_FILE_EXTENSIONS,
  MAX_OPEN_FILE_PATH_LENGTH,
  MAX_OPEN_FILE_REQUESTS,
  normalisePagesOpenPath,
  extractPagesOpenPaths
};
