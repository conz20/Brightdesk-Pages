#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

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
async function targetAt(portNumber, predicate) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const targets = await json('http://127.0.0.1:' + portNumber + '/json/list');
      const found = targets.find(item => item.type === 'page' && predicate(item));
      if (found) return found;
    } catch {}
    await pause(200);
  }
  throw new Error('Timed out waiting for a packaged Pages window.');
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
    if (message.error || message.result?.exceptionDetails) entry.reject(new Error(message.error?.message || message.result.exceptionDetails.text));
    else entry.resolve(message.result?.result?.value);
  });
  try {
    const result = await new Promise((resolve, reject) => {
      const requestId = ++id;
      pending.set(requestId, { resolve, reject });
      ws.send(JSON.stringify({ id: requestId, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true, userGesture: true } }));
    });
    return result;
  } finally { ws.close(); }
}
function launch(binary, profile, portNumber) {
  const child = spawn(binary, [
    '--remote-debugging-port=' + portNumber,
    '--remote-allow-origins=*',
    '--user-data-dir=' + path.join(profile, 'chromium-profile')
  ], {
    env: { ...process.env, HOME: profile, APPDATA: profile, XDG_CONFIG_HOME: path.join(profile, '.config'), XDG_CACHE_HOME: path.join(profile, '.cache') },
    stdio: 'ignore',
    windowsHide: false
  });
  return child;
}
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill();
  await Promise.race([new Promise(resolve => child.once('exit', resolve)), pause(7000).then(() => child.kill('SIGKILL'))]);
}
async function run() {
  const [platform, directory] = process.argv.slice(2);
  if (!platform || !directory) throw new Error('Usage: node scripts/smoke-packaged-pages-app.js <win|mac|linux> <release/apps/pages>');
  const binary = executableFor(platform, directory);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pages-launch-'));
  try {
    let p = await port();
    let child = launch(binary, profile, p);
    try {
      const terms = await targetAt(p, item => item.url.toLowerCase().includes('terms.html'));
      const firstRun = await inspect(terms, "(() => ({ heading: document.querySelector('h1')?.textContent?.trim(), hasCheckbox: !!document.querySelector('#agree') }))()");
      if (firstRun.heading !== 'Welcome to Brightdesk' || !firstRun.hasCheckbox) throw new Error('First-run Terms window did not render.');
      await inspect(terms, "(() => { const box=document.querySelector('#agree'); box.checked=true; box.dispatchEvent(new Event('change',{bubbles:true})); document.querySelector('#accept').click(); return true; })()");
      const main = await targetAt(p, item => /index\.html/i.test(item.url));
      const ready = await inspect(main, "(() => ({ title: document.querySelector('#app-title')?.textContent?.trim(), state: document.readyState, text: document.body.innerText.slice(0,8000) }))()");
      if (ready.title !== 'Brightdesk Pages' || ready.state !== 'complete' || !ready.text.includes('Brightdesk Pages')) throw new Error('Main Pages renderer did not become ready.');
    } finally { await stop(child); }

    p = await port();
    child = launch(binary, profile, p);
    try {
      const main = await targetAt(p, item => /index\.html/i.test(item.url));
      const ready = await inspect(main, "(() => ({ title: document.querySelector('#app-title')?.textContent?.trim(), text: document.body.innerText.slice(0,8000) }))()");
      if (ready.title !== 'Brightdesk Pages' || !ready.text.includes('Brightdesk Pages')) throw new Error('Pages did not reopen after restart.');
      const targets = await json('http://127.0.0.1:' + p + '/json/list');
      if (targets.some(item => item.url.toLowerCase().includes('terms.html'))) throw new Error('Terms prompt reappeared after acceptance.');
    } finally { await stop(child); }
    console.log('Packaged Brightdesk Pages first launch, Terms acceptance, main-window startup and accepted restart passed (' + platform + ').');
  } finally { fs.rmSync(profile, { recursive: true, force: true }); }
}
if (require.main === module) run().catch(error => { console.error('Packaged Pages launch smoke test failed: ' + error.message); process.exitCode = 1; });
