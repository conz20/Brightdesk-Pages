"use strict";

// Opening a long document must not lay the window out again for every page, or Pages stands still.
// It needs a display, so it only runs when asked, with the offline acceptance tests (see README.md).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

test(
  "a long document is not laid out again for every page",
  { skip: !enabled && "Needs a display. Set BRIGHTDESK_OFFLINE_E2E=1." },
  (t) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-long-"));
    t.after(() =>
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }),
    );
    const file = path.join(folder, "result.json");
    const args = [
      "--disable-gpu",
      `--user-data-dir=${path.join(folder, "profile")}`,
      "-r",
      path.join(__dirname, "offline", "long-document.js"),
      path.join(__dirname, ".."),
    ];
    if (process.platform === "linux" && process.getuid?.() === 0)
      args.unshift("--no-sandbox");
    const run = spawnSync(require("electron"), args, {
      encoding: "utf8",
      timeout: 180000,
      env: {
        ...process.env,
        HOME: path.join(folder, "profile"),
        BRIGHTDESK_MANY_RESULT: file,
      },
    });
    assert.ok(
      fs.existsSync(file),
      `Brightdesk Pages did not finish (exit ${run.status}, signal ${run.signal}).\n${run.stderr}`,
    );
    const result = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(result.error, undefined);
    assert.equal(result.kept, result.count, `Only ${result.kept} paragraphs are there, in order.`);
    assert.ok(result.pages > 50, `Only ${result.pages} pages.`);
    // Each paragraph is measured once, on its own. The rest are layouts of the whole window.
    const whole = result.layouts - result.count;
    assert.ok(
      whole < result.pages / 2,
      `${whole} layouts for ${result.pages} pages.`,
    );
  },
);
