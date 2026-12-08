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

test('all local Design System vendor files match their pinned source blobs', () => {
  assert.equal(upstream.upstreamRepository, 'conz20/Brightdesk-Design-System');
  assert.equal(upstream.upstreamCommit, '83928a53956d8956ed6cadbeef2cdd519455ed6a');
  for (const [localPath, source] of Object.entries(upstream.files)) {
    const fullPath = new URL(localPath, vendorRoot);
    assert.ok(existsSync(fullPath), 'missing vendored file: ' + localPath);
    const actual = gitBlobSha(readFileSync(fullPath, 'utf8'));
    assert.equal(actual, source.gitBlobSha, 'vendored file differs from upstream: ' + localPath);
  }
  const placeholderFiles = Object.keys(upstream.files).filter(localPath =>
    localPath !== 'email.js' && localPath !== 'email.css'
  );
  assert.equal(placeholderFiles.length, 10);
  assert.ok(upstream.files['email.js'], 'Email composer source must have a pinned vendor record');
  assert.ok(upstream.files['email.css'], 'Email composer stylesheet must have a pinned vendor record');
  assert.equal(upstream.files['email.js'].testedSnapshotCommit, '0d238c4645876450d30c942fbbbaa894455242dd');
  assert.equal(upstream.files['email.js'].gitBlobSha, 'c66337b1178e5812cc88f5328f17d21952fa1c23');
  assert.equal(upstream.files['email.css'].gitBlobSha, '85405f69ba66e2bae5b6638adf84582f2e26683a');
  assert.equal(Object.keys(upstream.files).length, 12);
});
