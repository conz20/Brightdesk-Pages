#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const PAGE_WAIT_MS = 30000;
const MAX_DIAGNOSTIC_BYTES = 12000;

function executableFor(platform, directory) {
  const root = path.resolve(directory);
  const paths = {
    win: path.join(root, 'win-unpacked', 'Brightdesk Pages.exe'),
    mac: path.join(root, 'mac-universal', 'Brightdesk Pages.app', 'Contents', 'MacOS', 'Brightdesk Pages'),
    linux: path.join(root, 'linux-unpacked', 'brightdesk-pages')
  };
  if (!paths[platform] || !fs.existsSync(paths[platform])) throw new Error('Packaged Pages executable is missing for ' + platform + '.');
  return paths[platform];
}

async function port() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const value = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return value;
}

function json(url) {
  return new Promise((resolve, reject) => {
    const request = http.get(url, response => {
      let data = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { data += chunk; });
      response.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (error) { reject(error); }
      });
    });
    request.setTimeout(1200, () => request.destroy(new Error('DevTools timeout')));
    request.on('error', reject);
  });
}

function appendTail(current, chunk) {
  const next = current + String(chunk);
  return next.length > MAX_DIAGNOSTIC_BYTES ? next.slice(-MAX_DIAGNOSTIC_BYTES) : next;
}

function processDiagnostics(child) {
  const status = child.exitCode !== null
    ? 'exitCode=' + child.exitCode
    : child.signalCode !== null ? 'signal=' + child.signalCode : 'running';
  const details = [
    'Electron process: ' + status,
    child.spawnError ? 'spawn error: ' + child.spawnError.message : '',
    child.stdoutTail ? 'stdout tail:\n' + child.stdoutTail : '',
    child.stderrTail ? 'stderr tail:\n' + child.stderrTail : ''
  ].filter(Boolean);
  return details.join('\n');
}

function launch(binary, profile, portNumber) {
  const child = spawn(binary, [
    '--remote-debugging-port=' + portNumber,
    '--remote-allow-origins=*',
    '--enable-logging=stderr',
    '--user-data-dir=' + path.join(profile, 'chromium-profile')
  ], {
    env: {
      ...process.env,
      HOME: profile,
      APPDATA: profile,
      XDG_CONFIG_HOME: path.join(profile, '.config'),
      XDG_CACHE_HOME: path.join(profile, '.cache')
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: false
  });
  child.stdoutTail = '';
  child.stderrTail = '';
  child.stdout?.on('data', chunk => { child.stdoutTail = appendTail(child.stdoutTail, chunk); });
  child.stderr?.on('data', chunk => { child.stderrTail = appendTail(child.stderrTail, chunk); });
  child.on('error', error => { child.spawnError = error; });
  return child;
}

async function targetAt(portNumber, predicate, child, description) {
  const deadline = Date.now() + PAGE_WAIT_MS;
  let lastTargets = [];
  let lastError = '';
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null || child.spawnError) {
      throw new Error((description || 'Packaged Pages window') + ' was not created. ' + processDiagnostics(child));
    }
    try {
      lastTargets = await json('http://127.0.0.1:' + portNumber + '/json/list');
      const found = lastTargets.find(item => item.type === 'page' && predicate(item));
      if (found) return found;
    } catch (error) {
      lastError = error.message;
    }
    await pause(200);
  }
  throw new Error(
    'Timed out waiting for ' + (description || 'a packaged Pages window') +
    '. Last DevTools targets: ' + JSON.stringify(lastTargets) +
    (lastError ? '. Last DevTools error: ' + lastError : '') +
    '. ' + processDiagnostics(child)
  );
}

async function inspect(target, expression) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const entry = pending.get(message.id);
    pending.delete(message.id);
    if (message.error || message.result?.exceptionDetails) {
      entry.reject(new Error(message.error?.message || message.result.exceptionDetails.text));
    } else {
      entry.resolve(message.result?.result?.value);
    }
  });
  try {
    return await new Promise((resolve, reject) => {
      const requestId = ++id;
      pending.set(requestId, { resolve, reject });
      ws.send(JSON.stringify({
        id: requestId,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true, awaitPromise: true, userGesture: true }
      }));
    });
  } finally {
    ws.close();
  }
}

async function waitForPage(target, expression, predicate, child, description) {
  const deadline = Date.now() + PAGE_WAIT_MS;
  let lastValue = null;
  let lastError = '';
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null || child.spawnError) {
      throw new Error((description || 'Packaged Pages page') + ' closed before becoming ready. ' + processDiagnostics(child));
    }
    try {
      lastValue = await inspect(target, expression);
      if (predicate(lastValue)) return lastValue;
    } catch (error) {
      lastError = error.message;
    }
    await pause(200);
  }
  throw new Error(
    (description || 'Packaged Pages page') + ' did not become ready. Last renderer state: ' +
    JSON.stringify(lastValue) + (lastError ? '. Last inspection error: ' + lastError : '') +
    '. ' + processDiagnostics(child)
  );
}

async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill();
  await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    pause(7000).then(() => child.kill('SIGKILL'))
  ]);
}

const TERMS_STATE = "(() => ({ state: document.readyState, heading: document.querySelector('h1')?.textContent?.trim(), hasCheckbox: !!document.querySelector('#agree'), hasAccept: !!document.querySelector('#accept') }))()";
const MAIN_STATE = "(() => ({ title: document.querySelector('#app-title')?.textContent?.trim(), state: document.readyState, text: document.body?.innerText?.slice(0,8000) || '' }))()";
const MAIN_IS_READY = value => value?.title === 'Brightdesk Pages'
  && value?.state === 'complete'
  && value?.text?.includes('Brightdesk Pages');

async function assertNativeDocumentEngineReady(target, child, phase) {
  const requiredOperations = ['document.create', 'document.importDocx.start', 'document.exportDocx.start'];
  const capabilities = await waitForPage(
    target,
    'window.brightdesk.getDocumentEngineCapabilities()',
    value => value?.protocolVersion === 1
      && value?.enabled === true
      && value?.state === 'ready'
      && Array.isArray(value.operations)
      && requiredOperations.every(operation => value.operations.includes(operation)),
    child,
    phase
  );
  if (!capabilities || capabilities.enabled !== true || capabilities.state !== 'ready') {
    throw new Error('The packaged Pages app did not activate its bundled Rust document engine. ' + JSON.stringify(capabilities));
  }
  return capabilities;
}

async function run() {
  const [platform, directory] = process.argv.slice(2);
  if (!platform || !directory) {
    throw new Error('Usage: node scripts/smoke-packaged-pages-app.js <win|mac|linux> <release/apps/pages>');
  }
  const binary = executableFor(platform, directory);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pages-launch-'));
  try {
    let debugPort = await port();
    let child = launch(binary, profile, debugPort);
    try {
      const terms = await targetAt(
        debugPort,
        item => item.url.toLowerCase().includes('terms.html'),
        child,
        'the first-run Terms window'
      );
      const firstRun = await waitForPage(
        terms,
        TERMS_STATE,
        value => value?.state === 'complete'
          && value?.heading === 'Welcome to Brightdesk'
          && value?.hasCheckbox
          && value?.hasAccept,
        child,
        'The first-run Terms window'
      );
      if (firstRun.heading !== 'Welcome to Brightdesk' || !firstRun.hasCheckbox || !firstRun.hasAccept) {
        throw new Error('First-run Terms window did not render correctly: ' + JSON.stringify(firstRun) + '. ' + processDiagnostics(child));
      }
      await inspect(
        terms,
        "(() => { const box=document.querySelector('#agree'); box.checked=true; box.dispatchEvent(new Event('change',{bubbles:true})); document.querySelector('#accept').click(); return true; })()"
      );
      const main = await targetAt(
        debugPort,
        item => /index\.html/i.test(item.url),
        child,
        'the main Pages window after Terms acceptance'
      );
      await waitForPage(main, MAIN_STATE, MAIN_IS_READY, child, 'The main Pages renderer after Terms acceptance');
      await assertNativeDocumentEngineReady(main, child, 'The packaged Pages Rust engine after first-run Terms acceptance');
    } finally {
      await stop(child);
    }

    debugPort = await port();
    child = launch(binary, profile, debugPort);
    try {
      const main = await targetAt(
        debugPort,
        item => /index\.html/i.test(item.url),
        child,
        'the main Pages window after restart'
      );
      await waitForPage(main, MAIN_STATE, MAIN_IS_READY, child, 'The main Pages renderer after restart');
      await assertNativeDocumentEngineReady(main, child, 'The packaged Pages Rust engine after accepted restart');
      const targets = await json('http://127.0.0.1:' + debugPort + '/json/list');
      if (targets.some(item => item.url.toLowerCase().includes('terms.html'))) {
        throw new Error('Terms prompt reappeared after acceptance. ' + processDiagnostics(child));
      }
    } finally {
      await stop(child);
    }
    console.log('Packaged Brightdesk Pages first launch, Terms acceptance, main-window startup and accepted restart passed (' + platform + ').');
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

if (require.main === module) {
  run().catch(error => {
    console.error('Packaged Pages launch smoke test failed: ' + error.message);
    process.exitCode = 1;
  });
}
