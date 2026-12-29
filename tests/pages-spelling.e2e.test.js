'use strict';

// Spelling in the real program: a wrong word is marked and put right from the right-click menu, with no internet.
// It needs a display, so it runs with the offline acceptance checks (BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test(
  'a wrong word gets suggestions on a right click, and one of them puts it right',
  { skip: process.env.BRIGHTDESK_OFFLINE_E2E !== '1' && 'set BRIGHTDESK_OFFLINE_E2E=1 to run it' },
  () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pages-spelling-'));
    const profile = path.join(folder, 'profile');
    fs.mkdirSync(profile);
    const resultFile = path.join(folder, 'result.json');
    const args = ['--disable-gpu', path.join(__dirname, 'spelling', 'driver.js')];
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
    const run = spawnSync(require('electron'), args, {
      encoding: 'utf8',
      timeout: 120000,
      env: { ...process.env, BRIGHTDESK_SPELLING_PROFILE: profile, BRIGHTDESK_SPELLING_RESULT: resultFile }
    });
    assert.ok(fs.existsSync(resultFile), `Pages did not finish (exit ${run.status}): ${String(run.stderr).slice(-800)}`);
    const seen = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    assert.equal(seen.error, undefined, seen.error);

    assert.ok(seen.wrong.includes('sentence'), `suggestions: ${seen.wrong}`);
    assert.match(seen.fixed, /My sentence is here/);
    assert.deepEqual(seen.right, ['Cut', 'Copy', 'Paste'], 'a word that is right has no suggestions');
    assert.deepEqual(seen.opened, ['sentense', 'anuther'], 'the wrong words of an opened document are marked, and only those');
    assert.ok(seen.far.includes('another'), `suggestions: ${seen.far}`);
    assert.deepEqual(seen.off, [], 'no marks when the spelling check is turned off');
    assert.deepEqual(seen.reloaded, ['sentense', 'anuther'], 'still marked after the word list was loaded again');
    assert.ok(seen.tracked.includes('receive'), `suggestions: ${seen.tracked}`);
    assert.match(seen.trackedHtml, /<ins[^>]*>[^<]*receive/, 'the correction is marked as inserted');
    if (process.platform !== 'darwin') {
      assert.equal(seen.languages.length, 1);
      assert.match(seen.languages[0], /^en-(AU|GB|US|CA)$/);
      assert.equal(seen.french.supported, false, 'French has no word list yet, and Pages says so');
    }
    assert.deepEqual(seen.asked, [], 'nothing is asked for on the internet');
  }
);
