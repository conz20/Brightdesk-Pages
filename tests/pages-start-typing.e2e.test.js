"use strict";

// Starting a document in the real program: the cursor is in the page, so the first words typed are kept.
// It needs a display, so it runs with the offline acceptance checks (BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const options = {
  skip:
    process.env.BRIGHTDESK_OFFLINE_E2E !== "1" &&
    "set BRIGHTDESK_OFFLINE_E2E=1 to run it",
};

let seen;
function runPages() {
  if (seen) return seen;
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-pages-start-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = [
    "--disable-gpu",
    path.join(__dirname, "start-typing", "driver.js"),
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 120000,
    env: {
      ...process.env,
      BRIGHTDESK_START_PROFILE: profile,
      BRIGHTDESK_START_RESULT: resultFile,
    },
  });
  assert.ok(
    fs.existsSync(resultFile),
    `Pages did not finish (exit ${run.status}): ${String(run.stderr).slice(-800)}`,
  );
  seen = JSON.parse(fs.readFileSync(resultFile, "utf8"));
  fs.rmSync(folder, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 300,
  });
  return seen;
}

test(
  "words typed right after choosing a blank document go into the page",
  options,
  () => {
    const { error, fromHome, fromFile, afterBack } = runPages();
    assert.equal(error, undefined, error);
    assert.match(fromHome, /First words/, "from Home, when the window opens");
    assert.match(fromFile, /Second words/, "from File and New");
    assert.equal(
      afterBack,
      "pages-file-button",
      "Back returns to what was in use before",
    );
  },
);

test('the last drawing of the start-up does not move the cursor of someone who is typing', options, () => {
  const { error, midWord } = runPages();
  assert.equal(error, undefined, error);
  assert.match(midWord, /Second words and more/);
});

test(
  "changing to the language of the computer does not move the cursor of someone who is typing",
  options,
  () => {
    const { error, otherLanguage, languageMidWord } = runPages();
    assert.equal(error, undefined, error);
    assert.ok(otherLanguage, "a second installed language to change to");
    assert.match(languageMidWord, /Second words and more and then/);
  },
);

test(
  "the Save button on Save as has its own look before the Print page was ever opened",
  options,
  () => {
    const { error, save } = runPages();
    assert.equal(error, undefined, error);
    assert.deepEqual(save, { display: "grid", width: "84px", height: "84px" });
  },
);
