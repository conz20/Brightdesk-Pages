'use strict';

// Macros in a real Brightdesk Pages window, with real typing and clicks and with the network off
// (tests/macros/driver.js does the work).
// It needs a display, so it runs with the offline acceptance checks:
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline        (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === '1';

test('a macro is recorded and does the same work again, offline', { skip: !enabled && 'set BRIGHTDESK_OFFLINE_E2E=1 to run it in a real window' }, () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-macros-'));
  try {
    const profile = path.join(folder, 'profile');
    fs.mkdirSync(profile);
    const resultFile = path.join(folder, 'result.json');
    const args = ['--disable-gpu', path.join(__dirname, 'macros', 'driver.js')];
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
    const run = spawnSync(require('electron'), args, {
      encoding: 'utf8',
      timeout: 180000,
      env: {
        ...process.env,
        HOME: profile,
        LANG: 'en_AU.UTF-8',
        LANGUAGE: 'en_AU',
        LC_ALL: 'en_AU.UTF-8',
        BRIGHTDESK_MACROS_PROFILE: profile,
        BRIGHTDESK_MACROS_RESULT: resultFile
      }
    });
    assert.ok(
      fs.existsSync(resultFile),
      `Pages did not finish (exit ${run.status}, signal ${run.signal}).\n${(run.stderr || '').split('\n').slice(-15).join('\n')}`
    );
    const { error, problems, requests, steps } = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
    assert.equal(error, undefined, error);
    assert.deepEqual(problems, []);
    assert.deepEqual(requests, [], 'nothing leaves this computer');
    const work = '<p><b>Weekly report</b></p><p>Done by Connor</p><ul><li>The first&nbsp;</li></ul>';
    assert.equal(steps.recorded.html, work);
    assert.doesNotMatch(steps.emptied.html, /Weekly/);
    // Typing, moving, choosing, corrections, Bold and Bullets come out the same.
    assert.equal(steps.ran.html, work);
    // Track Changes marks what a macro writes.
    assert.match(steps.tracked.html, /<ins [^>]*>tracked<\/ins>/);
    assert.deepEqual(steps.shown.slice(0, 5), ['Text Weekly report', 'Go to ← 1', 'Bold ✓', 'Go to → 1', 'Bold ✗']);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
