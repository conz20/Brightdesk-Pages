"use strict";

// Typing in the real product while the computer is still listing its fonts, which can take many seconds on a Mac.
// The page must be there to type in, and the words must stay, in order, when the fonts arrive.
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

const seen = {};
function runPages(language = "") {
  if (seen[language]) return seen[language];
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-pages-slow-start-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = [
    "--disable-gpu",
    path.join(__dirname, "slow-start", "driver.js"),
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 180000,
    env: {
      ...process.env,
      BRIGHTDESK_SLOW_START_LANGUAGE: language,
      BRIGHTDESK_SLOW_START_PROFILE: profile,
      BRIGHTDESK_SLOW_START_RESULT: resultFile,
    },
  });
  assert.ok(
    fs.existsSync(resultFile),
    `Pages did not finish (exit ${run.status}): ${String(run.stderr).slice(-800)}`,
  );
  seen[language] = JSON.parse(fs.readFileSync(resultFile, "utf8"));
  fs.rmSync(folder, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 300,
  });
  return seen[language];
}

test(
  "words typed before the fonts are listed go into the page",
  options,
  () => {
    const { error, whileFontsWait } = runPages();
    assert.equal(error, undefined, error);
    assert.equal(whileFontsWait, "Early wor");
  },
);

test(
  "the words and the cursor stay where they are when the fonts arrive",
  options,
  () => {
    const { error, afterFonts, saved } = runPages();
    assert.equal(error, undefined, error);
    assert.equal(afterFonts, "Early words");
    assert.match(saved, /Early words/, "and they are in the saved document");
  },
);

test("the page is not drawn again when the fonts arrive, so an open font list stays open", options, () => {
  const { error, samePage } = runPages();
  assert.equal(error, undefined, error);
  assert.equal(samePage, true);
});

test("the cursor stays where it is when the menus change to the language of the computer", options, () => {
  const { error, menu, whileFontsWait, afterFonts } = runPages("de-DE");
  assert.equal(error, undefined, error);
  assert.equal(menu, "de-DE");
  assert.equal(whileFontsWait, "Early wor");
  assert.equal(afterFonts, "Early words");
});

test("a file opened from the computer does not wait for the fonts", options, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-slow-open-"));
  try {
    const profile = path.join(folder, "profile");
    fs.mkdirSync(profile);
    const resultFile = path.join(folder, "result.json");
    const file = path.join(folder, "Waiting.docx");
    const { exportOfficeFile } = require("../src/file-service");
    await exportOfficeFile({ kind: 'pages', title: 'Waiting', html: '<p>Waiting words</p>' }, file);
    const args = ["--disable-gpu", path.join(__dirname, "slow-start", "driver.js")];
    if (process.platform === "linux" && process.getuid?.() === 0) args.unshift("--no-sandbox");
    const run = spawnSync(require("electron"), args, {
      encoding: "utf8",
      timeout: 120000,
      env: { ...process.env, BRIGHTDESK_SLOW_START_PROFILE: profile, BRIGHTDESK_SLOW_START_RESULT: resultFile, BRIGHTDESK_SLOW_START_FILE: file },
    });
    assert.ok(fs.existsSync(resultFile), `Pages did not finish (exit ${run.status}): ${String(run.stderr).slice(-800)}`);
    const { error, openedBeforeFonts, stillOpen } = JSON.parse(fs.readFileSync(resultFile, "utf8"));
    assert.equal(error, undefined, error);
    assert.equal(openedBeforeFonts, true, "opened while the fonts were still being listed");
    assert.equal(stillOpen, true, "and still open when they arrived");
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
});
