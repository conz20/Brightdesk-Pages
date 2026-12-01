import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';

const indexHtml = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const vendorRoot = new URL('../src/vendor/brightdesk-design-system/', import.meta.url);
const upstream = JSON.parse(readFileSync(new URL('../src/vendor/brightdesk-design-system/UPSTREAM.json', import.meta.url), 'utf8'));

function gitBlobSha(content) {
  const bytes = Buffer.from(content);
  return createHash('sha1').update(Buffer.from('blob ' + bytes.length + '\0')).update(bytes).digest('hex');
}

test('local placeholder CSS and browser entry load before the renderer', () => {
  const stylePath = 'vendor/brightdesk-design-system/placeholder.css';
  const scriptPath = 'vendor/brightdesk-design-system/placeholder.browser.js';
  const appPath = 'app.js';
  assert.ok(indexHtml.includes('href="' + stylePath + '"'));
  assert.ok(indexHtml.includes('src="' + scriptPath + '"'));
  assert.ok(indexHtml.indexOf(scriptPath) < indexHtml.indexOf(appPath));
  assert.ok(indexHtml.indexOf(stylePath) < indexHtml.indexOf('</head>'));
});

test('App Centre preview images fall back to the local Brightdesk placeholder', () => {
  assert.match(appSource, /preview\.addEventListener\('error'/);
  assert.match(appSource, /BrightdeskPlaceholder\.createPlaceholder/);
  assert.match(appSource, /preview\.replaceWith\(fallback\)/);
  assert.match(styles, /\.bd-placeholder\.app-preview/);
});

test('all local placeholder files match their pinned Design System source blobs', () => {
  assert.equal(upstream.upstreamRepository, 'conz20/Brightdesk-Design-System');
  assert.equal(upstream.upstreamCommit, '83928a53956d8956ed6cadbeef2cdd519455ed6a');
  for (const [localPath, source] of Object.entries(upstream.files)) {
    const fullPath = new URL(localPath, vendorRoot);
    assert.ok(existsSync(fullPath), 'missing vendored file: ' + localPath);
    const actual = gitBlobSha(readFileSync(fullPath, 'utf8'));
    assert.equal(actual, source.gitBlobSha, 'vendored file differs from upstream: ' + localPath);
  }
  assert.equal(Object.keys(upstream.files).length, 10);
});
