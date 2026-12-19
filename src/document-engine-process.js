'use strict';

const fs = require('node:fs/promises');
const { constants: fsConstants } = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const {
  DOCUMENT_ENGINE_PROTOCOL_VERSION,
  DOCUMENT_ENGINE_MAX_REQUEST_BYTES,
  DOCUMENT_ENGINE_MAX_RESPONSE_BYTES,
  DOCUMENT_ENGINE_OPERATIONS,
  createDocumentEngineRequest,
  validateDocumentEngineRequest,
  validateDocumentEngineResponse
} = require('./document-engine-contract');

const MAX_PENDING_REQUESTS = 32;
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const ENGINE_OPERATIONS = new Set(DOCUMENT_ENGINE_OPERATIONS.filter(operation => operation !== 'engine.capabilities'));

function documentEngineDirectory(platform, arch) {
  if (platform === 'darwin') return 'macos-universal';
  if (platform === 'win32' && arch === 'x64') return 'windows-x64';
  if (platform === 'linux' && arch === 'x64') return 'linux-x64';
  throw new Error('The Brightdesk document-engine binary is not available for this platform.');
}

function shouldEnableDocumentEngine(options = {}) {
  if (options.productId !== 'pages') return false;
  if (options.isPackaged === true) return true;
  return options.developmentOptIn === true;
}

function resolveDocumentEnginePath(options = {}) {
  const platform = options.platform || process.platform;
  const arch = options.arch || process.arch;
  const directory = documentEngineDirectory(platform, arch);
  const executable = platform === 'win32' ? 'brightdesk-document-engine.exe' : 'brightdesk-document-engine';
  const root = options.isPackaged === true
    ? options.resourcesPath
    : path.resolve(options.projectRoot || path.join(__dirname, '..'), 'release');
  if (typeof root !== 'string' || !root) {
    throw new Error('The Brightdesk application resource directory is unavailable.');
  }
  return path.join(root, 'document-engine', directory, executable);
}

function minimalChildEnvironment(overrides = {}) {
  const allowed = ['PATH', 'HOME', 'USERPROFILE', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR'];
  const env = {};
  for (const key of allowed) {
    if (typeof process.env[key] === 'string') env[key] = process.env[key];
  }
  for (const [key, value] of Object.entries(overrides || {})) {
    if (/^[A-Z_][A-Z0-9_]{0,63}$/i.test(key) && typeof value === 'string' && value.length <= 4096) env[key] = value;
  }
  return env;
}

function protocolError(message, code = 'DOCUMENT_ENGINE_PROTOCOL_ERROR') {
  const error = new Error(message);
  error.code = code;
  return error;
}

class DocumentEngineProcess {
  constructor(options = {}) {
    this.executablePath = options.executablePath;
    this.spawnArgs = Array.isArray(options.spawnArgs) ? options.spawnArgs.slice(0, 16) : [];
    this.spawnImpl = options.spawnImpl || spawn;
    this.spawnEnv = minimalChildEnvironment(options.env || {});
    this.timeoutMs = Number.isInteger(options.timeoutMs)
      ? Math.max(100, Math.min(options.timeoutMs, 120_000))
      : DEFAULT_REQUEST_TIMEOUT_MS;
    this.child = null;
    this.state = 'stopped';
    this.startPromise = null;
    this.capabilities = null;
    this.stdoutBuffer = Buffer.alloc(0);
    this.pending = new Map();
  }

  async start() {
    if (this.state === 'ready' && this.capabilities) return this.capabilities;
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.startProcess();
    try {
      return await this.startPromise;
    } finally {
      this.startPromise = null;
    }
  }

  async startProcess() {
    if (typeof this.executablePath !== 'string' || !path.isAbsolute(this.executablePath)) {
      throw protocolError('A fixed absolute native adapter path is required.', 'ADAPTER_PATH_INVALID');
    }
    const stat = await fs.lstat(this.executablePath).catch(() => null);
    if (!stat || !stat.isFile() || stat.isSymbolicLink()) {
      throw protocolError('The Brightdesk document-engine executable is missing or invalid.', 'ADAPTER_BINARY_MISSING');
    }
    if (process.platform !== 'win32') {
      await fs.access(this.executablePath, fsConstants.X_OK).catch(() => {
        throw protocolError('The Brightdesk document-engine executable is not permitted to run.', 'ADAPTER_BINARY_NOT_EXECUTABLE');
      });
    }

    this.state = 'starting';
    this.stdoutBuffer = Buffer.alloc(0);
    const child = this.spawnImpl(this.executablePath, this.spawnArgs, {
      cwd: path.dirname(this.executablePath),
      env: this.spawnEnv,
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
      shell: false
    });
    this.child = child;
    child.stdout.on('data', chunk => this.onStdout(chunk));
    child.on('error', error => this.onProcessFailure(protocolError('The document-engine process could not start.', 'ADAPTER_START_FAILED'), error));
    child.stdin.on('error', error => this.onProcessFailure(protocolError('The document-engine input channel failed.', 'ADAPTER_CHANNEL_FAILED'), error));
    child.on('exit', (code, signal) => {
      if (this.child !== child) return;
      this.child = null;
      this.state = 'stopped';
      this.capabilities = null;
      this.rejectPending(protocolError(
        code === 0 ? 'The document-engine process exited.' : 'The document-engine process stopped unexpectedly.',
        'ADAPTER_PROCESS_EXITED'
      ));
      this.stdoutBuffer = Buffer.alloc(0);
      if (signal) this.lastExitSignal = signal;
    });

    try {
      const response = await this.sendRequest('engine.capabilities', {});
      const operations = response?.operations;
      if (response?.protocolVersion !== DOCUMENT_ENGINE_PROTOCOL_VERSION
          || response?.networkAccess !== false
          || !Array.isArray(operations)
          || operations.some(operation => typeof operation !== 'string' || !DOCUMENT_ENGINE_OPERATIONS.includes(operation))
          || !operations.includes('document.create')
          || !operations.includes('document.open')
          || !operations.includes('document.snapshot')
          || !operations.includes('document.layout')
          || !operations.includes('document.render')
          || !operations.includes('document.replaceText')
          || !operations.includes('document.undo')
          || !operations.includes('document.redo')
          || !operations.includes('document.close')
          || !operations.includes('document.importDocx.start')
          || !operations.includes('document.importDocx.chunk')
          || !operations.includes('document.importDocx.finish')
          || !operations.includes('document.importDocx.cancel')
          || !operations.includes('document.importHtml')
          || !operations.includes('document.exportHtml')
          || !operations.includes('document.exportDocx')
          || !operations.includes('document.exportDocx.start')
          || !operations.includes('document.exportDocx.chunk')
          || !operations.includes('document.exportDocx.finish')
          || !operations.includes('document.exportDocx.cancel')) {
        throw protocolError('The native adapter did not return the required Brightdesk capabilities.', 'ADAPTER_CAPABILITIES_INVALID');
      }
      this.capabilities = {
        protocolVersion: response.protocolVersion,
        networkAccess: false,
        operations: operations.slice()
      };
      this.state = 'ready';
      return this.capabilities;
    } catch (error) {
      this.close();
      throw error;
    }
  }

  request(operation, payload) {
    if (this.state !== 'ready') {
      return Promise.reject(protocolError('The native document engine is not ready.', 'ADAPTER_NOT_READY'));
    }
    if (!ENGINE_OPERATIONS.has(operation) || !this.capabilities?.operations.includes(operation)) {
      return Promise.reject(protocolError('The requested document-engine operation is not available.', 'OPERATION_NOT_SUPPORTED'));
    }
    return this.sendRequest(operation, payload);
  }

  sendRequest(operation, payload) {
    if (!this.child || !this.child.stdin || this.child.stdin.destroyed) {
      return Promise.reject(protocolError('The document-engine input channel is unavailable.', 'ADAPTER_CHANNEL_FAILED'));
    }
    if (this.pending.size >= MAX_PENDING_REQUESTS) {
      return Promise.reject(protocolError('The document engine has too many requests in progress.', 'ADAPTER_BUSY'));
    }

    const request = createDocumentEngineRequest(operation, payload, { requestId: crypto.randomUUID() });
    const validation = validateDocumentEngineRequest(request);
    if (!validation.ok) return Promise.reject(protocolError(validation.message, validation.code));
    let line;
    try {
      line = JSON.stringify(request);
    } catch {
      return Promise.reject(protocolError('The request payload is not serialisable.', 'PAYLOAD_INVALID'));
    }
    if (Buffer.byteLength(line, 'utf8') + 1 > DOCUMENT_ENGINE_MAX_REQUEST_BYTES) {
      return Promise.reject(protocolError('The request line exceeds the adapter message limit.', 'PAYLOAD_TOO_LARGE'));
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(request.requestId);
        reject(protocolError('The document-engine operation timed out.', 'ADAPTER_REQUEST_TIMEOUT'));
        this.onProcessFailure(protocolError('A document-engine operation exceeded its execution time limit.', 'ADAPTER_REQUEST_TIMEOUT'));
      }, this.timeoutMs);
      this.pending.set(request.requestId, { resolve, reject, timer });
      this.child.stdin.write(line + '\n', error => {
        if (!error) return;
        const pending = this.pending.get(request.requestId);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(request.requestId);
        pending.reject(protocolError('The document-engine request could not be sent.', 'ADAPTER_CHANNEL_FAILED'));
      });
    });
  }

  onStdout(chunk) {
    if (!Buffer.isBuffer(chunk)) chunk = Buffer.from(chunk);
    this.stdoutBuffer = Buffer.concat([this.stdoutBuffer, chunk]);
    if (this.stdoutBuffer.length > DOCUMENT_ENGINE_MAX_RESPONSE_BYTES) {
      this.onProcessFailure(protocolError('The document-engine response exceeded the message limit.', 'RESPONSE_TOO_LARGE'));
      return;
    }

    while (true) {
      const newline = this.stdoutBuffer.indexOf(0x0a);
      if (newline < 0) break;
      let line = this.stdoutBuffer.subarray(0, newline);
      this.stdoutBuffer = this.stdoutBuffer.subarray(newline + 1);
      if (line.length && line[line.length - 1] === 0x0d) line = line.subarray(0, line.length - 1);
      if (!line.length) continue;
      if (line.length > DOCUMENT_ENGINE_MAX_RESPONSE_BYTES) {
        this.onProcessFailure(protocolError('The document-engine response exceeded the message limit.', 'RESPONSE_TOO_LARGE'));
        return;
      }
      let response;
      try {
        response = JSON.parse(line.toString('utf8'));
      } catch {
        this.onProcessFailure(protocolError('The document-engine returned invalid JSON.', 'RESPONSE_INVALID'));
        return;
      }
      const validation = validateDocumentEngineResponse(response);
      if (!validation.ok) {
        this.onProcessFailure(protocolError(validation.message, validation.code));
        return;
      }
      const pending = this.pending.get(response.requestId);
      if (!pending) {
        this.onProcessFailure(protocolError('The document-engine returned an unknown request identifier.', 'RESPONSE_ID_UNKNOWN'));
        return;
      }
      clearTimeout(pending.timer);
      this.pending.delete(response.requestId);
      if (response.ok) pending.resolve(response.result);
      else {
        const error = protocolError(response.error.message, response.error.code);
        error.retryable = response.error.retryable;
        pending.reject(error);
      }
    }
    if (this.stdoutBuffer.length > DOCUMENT_ENGINE_MAX_RESPONSE_BYTES) {
      this.onProcessFailure(protocolError('The document-engine response exceeded the message limit.', 'RESPONSE_TOO_LARGE'));
    }
  }

  onProcessFailure(error) {
    this.state = 'failed';
    this.capabilities = null;
    this.rejectPending(error);
    const child = this.child;
    this.child = null;
    if (child && !child.killed) child.kill();
  }

  rejectPending(error) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  close() {
    this.state = 'stopped';
    this.capabilities = null;
    this.stdoutBuffer = Buffer.alloc(0);
    this.rejectPending(protocolError('The document-engine process was closed.', 'ADAPTER_CLOSED'));
    const child = this.child;
    this.child = null;
    if (child && !child.killed) child.kill();
  }
}

module.exports = {
  DocumentEngineProcess,
  documentEngineDirectory,
  resolveDocumentEnginePath,
  shouldEnableDocumentEngine
};
