"use strict";

// Shortcuts a person chooses, checked in the real product with real key presses: the Bold shortcut is changed in
// the list of shortcuts, keys that are already used are refused, the new keys make words bold, the choice is kept
// when the window loads again, and Reset gives Bold its usual keys back.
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
const mac = process.platform === "darwin";
const usual = mac ? "⌘B" : "Ctrl+B";
const chosen = mac ? "⇧⌘K" : "Ctrl+Shift+K";

function runPages() {
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-pages-keys-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = [
    "--disable-gpu",
    path.join(__dirname, "own-shortcuts", "driver.js"),
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 180000,
    env: {
      ...process.env,
      HOME: profile,
      BRIGHTDESK_KEYS_PROFILE: profile,
      BRIGHTDESK_KEYS_RESULT: resultFile,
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
  "a person can give Bold new keys, and Reset gives it the usual ones back",
  { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  () => {
    const seen = runPages();
    assert.equal(seen.startClosed, true, "Esc leaves the start page");
    assert.deepEqual(seen.before.keys, [usual]);
    assert.deepEqual(seen.before.buttons, ["Change"]);
    assert.equal(seen.before.resetAll, false);

    assert.equal(seen.waiting.waiting, true);
    assert.equal(
      seen.waiting.focused,
      true,
      "the keyboard stays on the line being changed",
    );
    assert.equal(seen.waiting.said, "Press the new keys, or Esc to stop");

    assert.equal(
      seen.plain.waiting,
      true,
      "a plain letter is not taken as a shortcut",
    );
    assert.equal(
      seen.plain.said,
      "Hold Ctrl, Alt or Command with a key, or use a function key",
    );

    assert.equal(seen.taken.said, "Those keys already do Save");
    assert.deepEqual(seen.taken.keys, [usual]);
    assert.equal(
      seen.taken.saved,
      null,
      "nothing is saved for keys that are already used",
    );

    assert.equal(seen.changed.waiting, false);
    assert.deepEqual(seen.changed.keys, [chosen]);
    assert.deepEqual(seen.changed.buttons, ["Change", "Reset"]);
    assert.equal(seen.changed.said, "Shortcut changed");
    assert.equal(seen.changed.focused, true);
    assert.equal(seen.changed.resetAll, true);
    assert.deepEqual(JSON.parse(seen.changed.saved), {
      "Text/Bold": "Mod+Shift+K",
    });

    assert.equal(
      seen.closed,
      false,
      "Esc closes the list once nothing is waiting",
    );
    if (seen.tip) {
      assert.match(
        seen.tip.title,
        new RegExp(`\\(${chosen.replace(/[+]/g, "\\+")}\\)$`),
      );
      assert.doesNotMatch(
        seen.tip.title,
        new RegExp(`\\(${usual.replace(/[+]/g, "\\+")}\\)`),
      );
    }
    assert.equal(
      seen.boldByNewKeys,
      true,
      "the new keys make the chosen words bold",
    );

    assert.equal(
      seen.boldAfterReload,
      true,
      "the new keys still work after the window loads again",
    );
    assert.deepEqual(seen.reloaded.keys, [chosen]);

    assert.deepEqual(seen.reset.keys, [usual]);
    assert.deepEqual(seen.reset.buttons, ["Change"]);
    assert.equal(seen.reset.resetAll, false);
    assert.deepEqual(JSON.parse(seen.reset.saved), {});
  },
);
