"use strict";

// Initials on comments and the key for links, checked in the real product: both are set under File, Options, a comment shows
// the initials, and a link in the document is followed with the key, or with a plain click when the switch is off.
//
// It needs a display, so it runs with the offline acceptance checks:
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline        (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

function runPages() {
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-pages-initials-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = [
    "--disable-gpu",
    path.join(__dirname, "pages-initials", "driver.js"),
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 240000,
    env: {
      ...process.env,
      HOME: profile,
      BRIGHTDESK_RIBBON_PROFILE: profile,
      BRIGHTDESK_RIBBON_RESULT: resultFile,
    },
  });
  assert.ok(
    fs.existsSync(resultFile),
    `Pages did not finish (exit ${run.status}): ${String(run.stderr || "")
      .split("\n")
      .slice(-10)
      .join("\n")}`,
  );
  const result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
  fs.rmSync(folder, { recursive: true, force: true });
  assert.equal(result.error, undefined, result.error);
  return result;
}

test(
  "initials are on comments, and links follow the choice under Advanced",
  { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  () => {
    const seen = runPages();
    assert.equal(seen.offered, "AO", "the initials of the name are there until somebody writes others");
    assert.deepEqual(seen.fromName, ["AO"]);
    assert.deepEqual(seen.own, ["AO", "AKO"]);
    assert.deepEqual(seen.kept, [null, "AKO"], "only initials that somebody wrote are kept in the document");
    assert.deepEqual([seen.withKey, seen.without, seen.turnedOff], [1, 0, 1]);
    assert.equal(seen.reverse, true);
  },
);
