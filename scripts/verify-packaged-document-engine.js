#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PLATFORMS = Object.freeze({
  win: Object.freeze({
    directory: 'windows-x64',
    binary: 'brightdesk-document-engine.exe'
  }),
  mac: Object.freeze({
    directory: 'macos-universal',
    binary: 'brightdesk-document-engine'
  }),
  linux: Object.freeze({
    directory: 'linux-x64',
    binary: 'brightdesk-document-engine'
  })
});

const MAX_SCAN_DEPTH = 24;
const MAX_SCAN_ENTRIES = 200_000;

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function hasPathSuffix(relativePath, expectedParts) {
  const parts = relativePath.split(path.sep).map(part => part.toLowerCase());
  if (parts.length < expectedParts.length) return false;
  const offset = parts.length - expectedParts.length;
  return expectedParts.every((part, index) => parts[offset + index] === part.toLowerCase());
}

function findPackagedFiles(root, plan) {
  const engineSuffix = ['resources', 'document-engine', plan.directory, plan.binary];
  const archiveSuffix = ['resources', 'app.asar'];
  const engines = [];
  const expectedEngines = [];
  const archives = [];
  let scannedEntries = 0;

  function visit(directory, depth) {
    if (depth > MAX_SCAN_DEPTH) {
      throw new Error('The packaged Pages application directory is nested too deeply to verify safely.');
    }
    let entries;
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      throw new Error('The packaged Pages application could not be read for sidecar verification.');
    }

    for (const entry of entries) {
      scannedEntries += 1;
      if (scannedEntries > MAX_SCAN_ENTRIES) {
        throw new Error('The packaged Pages application contains too many entries to verify safely.');
      }
      if (entry.isSymbolicLink()) continue;

      const candidate = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(candidate, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;

      const relativePath = path.relative(root, candidate);
      const parts = relativePath.split(path.sep).map(part => part.toLowerCase());
      const engineDirectoryIndex = parts.findIndex((part, index) =>
        part === 'document-engine' && parts[index - 1] === 'resources'
      );
      const isEngineBinary = engineDirectoryIndex >= 0
        && parts[parts.length - 1] === plan.binary.toLowerCase();
      if (isEngineBinary) {
        engines.push(candidate);
        if (hasPathSuffix(relativePath, engineSuffix)) expectedEngines.push(candidate);
      }
      if (hasPathSuffix(relativePath, archiveSuffix)) archives.push(candidate);
    }
  }

  visit(root, 0);
  return { engines, expectedEngines, archives };
}

function verifyPackagedDocumentEngine({ directory, platform } = {}) {
  const plan = PLATFORMS[platform];
  if (!plan) throw new Error('Choose win, mac or linux.');

  if (typeof directory !== 'string' || !directory.trim()) {
    throw new Error('A packaged Pages application directory is required.');
  }
  const root = path.resolve(directory);
  let rootInfo;
  try {
    rootInfo = fs.lstatSync(root);
  } catch {
    throw new Error('The packaged Pages application directory does not exist.');
  }
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) {
    throw new Error('The packaged Pages application path must be a real directory.');
  }

  const { engines, expectedEngines, archives } = findPackagedFiles(root, plan);
  if (engines.length !== 1 || expectedEngines.length !== 1 || engines[0] !== expectedEngines[0]) {
    throw new Error('The packaged Pages app must contain exactly one native document-engine binary for ' + platform + '.');
  }
  if (archives.length !== 1) {
    throw new Error('The packaged Pages app must contain exactly one Electron app.asar archive.');
  }

  const engineResourcesPath = path.resolve(engines[0], '..', '..', '..');
  const archiveResourcesPath = path.dirname(archives[0]);
  if (engineResourcesPath !== archiveResourcesPath) {
    throw new Error('The native document-engine sidecar and Electron archive must belong to the same Electron app bundle.');
  }

  const enginePath = engines[0];
  const info = fs.lstatSync(enginePath);
  if (!info.isFile() || info.isSymbolicLink() || info.size < 1024) {
    throw new Error('The packaged native document-engine binary is missing, invalid or too small.');
  }
  if (platform !== 'win' && (info.mode & 0o111) === 0) {
    throw new Error('The packaged Unix native document-engine binary is missing executable permission.');
  }

  return {
    platform,
    enginePath: path.relative(root, enginePath).split(path.sep).join('/'),
    appArchivePath: path.relative(root, archives[0]).split(path.sep).join('/'),
    bytes: info.size,
    sha256: sha256File(enginePath)
  };
}

if (require.main === module) {
  const [platform, directory] = process.argv.slice(2);
  try {
    const result = verifyPackagedDocumentEngine({ directory, platform });
    console.log('Verified the Brightdesk Pages ' + result.platform + ' app bundle.');
    console.log('Native sidecar: ' + result.enginePath);
    console.log('Electron archive: ' + result.appArchivePath);
    console.log('Native sidecar: ' + result.bytes + ' bytes; SHA-256 ' + result.sha256);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { PLATFORMS, verifyPackagedDocumentEngine };
