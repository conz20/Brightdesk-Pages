"use strict";

// A ribbon of your own, checked in the real product: under File, Options, Customise the ribbon a new tab is made with
// Bold and Page break, the Insert tab is hidden, the new buttons work (Page break even though Insert is hidden), the
// choices are kept when the window loads again, and Reset the ribbon gives back the usual tabs.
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
const usual = [
  "home",
  "insert",
  "design",
  "layout",
  "references",
  "mailings",
  "review",
  "view",
  "help",
];
const keys = (tabs) => tabs.map((tab) => tab.split(":")[0]);

function runPages() {
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-pages-ribbon-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = [
    "--disable-gpu",
    path.join(__dirname, "own-ribbon", "driver.js"),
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
  "a person can make a ribbon tab of their own, hide a usual one, and reset it all",
  { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  () => {
    const seen = runPages();
    assert.deepEqual(keys(seen.tabsBefore), usual);
    for (const command of [
      "Bold",
      "Page break",
      "Track changes",
      "Table of contents",
    ]) {
      assert.ok(
        seen.commands.some((line) => line.level === 3 && line.name === command),
        `${command} is not offered`,
      );
    }
    assert.deepEqual(
      [...seen.commands, ...seen.tree].filter((line) => !line.hasPicture),
      [],
      "every line has a picture",
    );
    assert.deepEqual(
      seen.commands.filter((line) => line.level === 1).map((line) => line.key),
      [...usual.slice(0, -1), "developer", "help"],
    );
    const names = (lines) => lines.map((line) => line.name);

    // Everything is closed at first. The arrows open a tab to its groups and a group to its buttons.
    assert.equal(seen.closed.length, usual.length + 1);
    assert.deepEqual(seen.homeOpen.slice(0, 2), ["Home", "Clipboard"]);
    assert.ok(!seen.homeOpen.includes("Paste"));
    assert.deepEqual(seen.groupOpen.slice(0, 4), [
      "Home",
      "Clipboard",
      "Paste",
      "Cut",
    ]);
    assert.deepEqual(
      seen.usualGroup,
      ["New tab"],
      "a group of a usual tab stays as it is",
    );
    assert.equal(seen.found[0], "Insert");
    assert.ok(seen.found.includes("Page break"));

    assert.deepEqual(names(seen.newTab).slice(-2), ["New tab", "New group"]);
    assert.equal(seen.again, "Bold is already in this group");
    const tabs = seen.tree.filter((line) => line.level === 1);
    assert.deepEqual(
      tabs.filter((line) => !line.ticked).map((line) => line.key),
      ["insert", "developer"],
      "a tab without its tick is hidden, and every other tab is ticked",
    );
    assert.deepEqual(
      tabs.filter((line) => line.isFixed).map((line) => line.key),
      ["home"],
      "only Home cannot be hidden",
    );
    assert.deepEqual(names(tabs).slice(0, 2), ["Home", "Insert"]);
    assert.deepEqual(
      seen.tree.map((line) => line.key),
      seen.placesBefore.map((line) => line.key),
      "a tick moves nothing",
    );
    assert.deepEqual(
      seen.buttons.filter((name) => /^(Move|Hide|Show)/.test(name)),
      [],
    );
    assert.deepEqual(
      keys(seen.withoutOwn),
      usual.filter((tab) => tab !== "insert"),
    );
    assert.deepEqual(names(seen.tree).slice(-4), [
      "New tab",
      "New group",
      "Bold",
      "Page break",
    ]);

    assert.deepEqual(keys(seen.tabsAfter), [
      ...usual.filter((tab) => tab !== "insert"),
      "own-t1",
    ]);
    assert.equal(seen.tabsAfter.at(-1), "own-t1:New tab");
    assert.deepEqual(seen.ownTab, [
      { name: "New group", buttons: ["Bold", "Page break"] },
    ]);
    assert.equal(
      seen.bold,
      true,
      "Bold on the tab of your own makes the words bold",
    );
    assert.equal(
      seen.breaksAfter,
      seen.breaksBefore + 1,
      "Page break works although Insert is hidden",
    );
    assert.deepEqual(
      seen.tabsAfterPress,
      seen.tabsAfter,
      "pressing a button from a hidden tab leaves the tabs as they were",
    );
    assert.deepEqual(JSON.parse(seen.saved).hidden, ["insert"]);

    assert.deepEqual(
      seen.tabsReloaded,
      seen.tabsAfter,
      "the ribbon is the same after the window loads again",
    );
    assert.deepEqual(keys(seen.tabsReset), usual);
    assert.deepEqual(JSON.parse(seen.savedReset), {
      version: 1,
      hidden: [],
      tabs: [],
    });
  },
);
