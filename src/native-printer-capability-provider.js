'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');
const {
  normaliseWindowsPrintCapabilities,
  normaliseMacOSPrinterCapabilities
} = require('./native-printer-capability-normalizer');

const MAX_PRINTERS = 64;
const MAX_PRINTER_NAME_LENGTH = 256;
const MAX_STDOUT_BYTES = 256 * 1024;
const QUERY_TIMEOUT_MS = 8000;

function cleanPrinterNames(values) {
  if (!Array.isArray(values)) return [];
  const names = [];
  const seen = new Set();
  for (const value of values) {
    if (typeof value !== 'string' || value.length < 1 || value.length > MAX_PRINTER_NAME_LENGTH) continue;
    let hasControlCharacter = false;
    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      if (code < 0x20 || code === 0x7f) {
        hasControlCharacter = true;
        break;
      }
    }
    if (hasControlCharacter || seen.has(value)) continue;
    seen.add(value);
    names.push(value);
    if (names.length >= MAX_PRINTERS) break;
  }
  return names;
}

function getPrinterCapabilityHelperPaths(options = {}) {
  const platform = options.platform || process.platform;
  const isPackaged = options.isPackaged === true;
  const resourcesPath = options.resourcesPath || process.resourcesPath || '';
  const sourceRoot = options.sourceRoot || path.resolve(__dirname, '..');
  if (platform === 'win32') {
    return {
      windowsScript: isPackaged
        ? path.join(resourcesPath, 'native', 'windows', 'printer-capabilities.ps1')
        : path.join(sourceRoot, 'src', 'native', 'windows', 'printer-capabilities.ps1')
    };
  }
  if (platform === 'darwin') {
    return {
      macExecutable: isPackaged
        ? path.join(resourcesPath, 'native', 'macos', 'brightdesk-printer-capabilities')
        : path.join(sourceRoot, 'release', 'native', 'macos', 'brightdesk-printer-capabilities')
    };
  }
  return {};
}

function runNativeProcess(executable, args, options = {}) {
  const spawnImpl = options.spawnImpl || spawn;
  const timeoutMs = Number.isSafeInteger(options.timeoutMs) ? options.timeoutMs : QUERY_TIMEOUT_MS;
  const maxBytes = Number.isSafeInteger(options.maxBytes) ? options.maxBytes : MAX_STDOUT_BYTES;
  return new Promise(resolve => {
    let child;
    let settled = false;
    let output = '';
    let outputBytes = 0;
    let timer;
    const finish = value => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(value);
    };
    try {
      child = spawnImpl(executable, args, {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
        env: options.env || process.env
      });
    } catch {
      finish(null);
      return;
    }
    timer = setTimeout(() => {
      try { child.kill(); } catch {}
      finish(null);
    }, timeoutMs);
    child.stdout?.on('data', chunk => {
      const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      outputBytes += Buffer.byteLength(text, 'utf8');
      if (outputBytes > maxBytes) {
        try { child.kill(); } catch {}
        finish(null);
        return;
      }
      output += text;
    });
    child.on('error', () => finish(null));
    child.on('close', code => finish(code === 0 ? output : null));
  });
}

function parseJsonOutput(output) {
  if (typeof output !== 'string' || output.length === 0 || Buffer.byteLength(output, 'utf8') > MAX_STDOUT_BYTES) return null;
  try {
    const value = JSON.parse(output);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function parseWindowsPrinterCapabilitiesResponse(output, requestedNames) {
  const payload = parseJsonOutput(output);
  if (!payload || payload.schema !== 1 || !Array.isArray(payload.printers) || payload.printers.length > MAX_PRINTERS) return new Map();
  const requested = new Set(cleanPrinterNames(requestedNames));
  const results = new Map();
  for (const item of payload.printers) {
    if (!item || typeof item.name !== 'string' || !requested.has(item.name) || results.has(item.name) || !item.capabilities || typeof item.capabilities !== 'object') continue;
    const options = normaliseWindowsPrintCapabilities(item.capabilities);
    if (options && Object.keys(options).length) results.set(item.name, { source: 'windows-print-ticket', options });
  }
  return results;
}

function parseMacOSPrinterCapabilitiesResponse(output, requestedNames) {
  const payload = parseJsonOutput(output);
  if (!payload || !Array.isArray(payload.printers) || payload.printers.length > MAX_PRINTERS) return new Map();
  const requested = new Set(cleanPrinterNames(requestedNames));
  const results = new Map();
  for (const item of payload.printers) {
    if (!item || typeof item.name !== 'string' || !requested.has(item.name) || results.has(item.name)) continue;
    const options = normaliseMacOSPrinterCapabilities(item.capabilities);
    if (options && Object.keys(options).length) results.set(item.name, { source: 'macos-cups', options });
  }
  return results;
}

async function queryNativePrinterCapabilities(printerNames, platform = process.platform, options = {}) {
  const names = cleanPrinterNames(printerNames);
  if (!names.length) return new Map();
  const paths = getPrinterCapabilityHelperPaths({
    platform,
    isPackaged: options.isPackaged,
    resourcesPath: options.resourcesPath,
    sourceRoot: options.sourceRoot
  });
  if (platform === 'win32' && paths.windowsScript) {
    const encodedNames = Buffer.from(JSON.stringify(names), 'utf8').toString('base64');
    const output = await runNativeProcess(options.powershellPath || 'powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned',
      '-File', paths.windowsScript, '-PrinterNamesBase64', encodedNames
    ], options);
    return parseWindowsPrinterCapabilitiesResponse(output, names);
  }
  if (platform === 'darwin' && paths.macExecutable) {
    const output = await runNativeProcess(paths.macExecutable, names, options);
    return parseMacOSPrinterCapabilitiesResponse(output, names);
  }
  return new Map();
}

module.exports = {
  MAX_PRINTERS,
  MAX_PRINTER_NAME_LENGTH,
  getPrinterCapabilityHelperPaths,
  cleanPrinterNames,
  parseWindowsPrinterCapabilitiesResponse,
  parseMacOSPrinterCapabilitiesResponse,
  queryNativePrinterCapabilities
};
