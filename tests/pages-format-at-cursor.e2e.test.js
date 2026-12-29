"use strict";

// Choosing a font or size with nothing selected, checked in the real product: as in Word, the next
// text typed at the cursor uses it, the font boxes show it until the cursor moves, the saved document
// keeps it after reopening, moving the cursor away leaves nothing waiting, and Undo takes the typing out.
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
    path.join(os.tmpdir(), "brightdesk-pages-cursor-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = [
    "--disable-gpu",
    path.join(__dirname, "format-at-cursor", "driver.js"),
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 180000,
    env: {
      ...process.env,
      HOME: profile,
      BRIGHTDESK_CURSOR_PROFILE: profile,
      BRIGHTDESK_CURSOR_RESULT: resultFile,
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

// The styles on the span that holds these words, in the saved document.
function stylesAround(html, words) {
  const at = html.indexOf(words);
  assert.ok(at >= 0, `"${words}" is not in ${html.slice(0, 400)}`);
  // Follow the spans as they open and close, so only those still open around the words count.
  const open = [];
  for (const [tag, style] of html.slice(0, at).matchAll(/<span style="([^"]*)">|<\/span>/g)) {
    if (tag === "</span>") open.pop();
    else open.push(style.replace(/&quot;/g, '"'));
  }
  return open.join(" ");
}

test(
  "a font and size chosen with nothing selected are used for the next text typed",
  { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  () => {
    const { start, chosen, typed, sized, big, moved, elsewhere, kept, stepped, composed, bolded, tracked, undone } = runPages();

    // The font box shows the chosen font straight away, before anything is typed.
    assert.notEqual(start.boxes[0], "Roboto");
    assert.equal(chosen.boxes[0], "Roboto");
    assert.match(chosen.status, /used for what you type next/);
    assert.equal(
      chosen.saved,
      start.saved,
      "choosing alone changes nothing in the document",
    );

    // The words typed next are in that font, and stay so after reopening.
    assert.match(stylesAround(typed.saved, "Hello"), /font-family: "?Roboto/);
    assert.match(
      stylesAround(typed.reopened, "Hello"),
      /font-family: "?Roboto/,
    );
    assert.doesNotMatch(
      stylesAround(typed.saved, "Plain"),
      /Roboto/,
      "earlier words keep their font",
    );

    // A size chosen next adds to the font already there, as Word does.
    assert.equal(sized.boxes[1], "24");
    for (const html of [big.saved, big.reopened]) {
      const around = stylesAround(html, "Big");
      assert.match(around, /font-family: "?Roboto/);
      assert.match(around, /font-size: 24pt/);
    }
    assert.match(big.text, /Hello Big$/, "the space typed first is kept");

    // Moving the cursor away leaves nothing waiting: the box shows what is there, and typing there is plain.
    assert.notEqual(moved.boxes[0], "Open Sans");
    assert.match(elsewhere.text, /^Plx/);
    assert.doesNotMatch(stylesAround(elsewhere.saved, "Plx"), /Open Sans/);

    // At the end of the words, the font chosen there is used.
    assert.match(stylesAround(kept.saved, "KK"), /font-family: "?Open Sans/);
    assert.match(stylesAround(kept.saved, "KK"), /font-size: 24pt/, "the size of the words before is kept");

    // Stepping away and back again leaves nothing waiting.
    assert.match(stepped.text, /ZZ$/);
    assert.doesNotMatch(stylesAround(stepped.saved, "ZZ"), /IBM Plex Sans/);

    // Words committed from an input method take the chosen font too, with no composing text left behind.
    assert.match(composed.text, /ZZ日本$/);
    assert.match(stylesAround(composed.saved, "日本"), /font-family: "?IBM Plex Sans/);
    assert.match(stylesAround(composed.reopened, "日本"), /font-family: "?IBM Plex Sans/);

    // Bold turned on after choosing a font adds to it.
    assert.match(stylesAround(bolded.saved, "QQ"), /font-family: "?Roboto/);
    // macOS writes the bold tag with a style of its own.
    assert.match(bolded.saved, /<(b|strong)(\s[^>]*)?>(<span[^>]*>)*QQ/, "Q should be bold");

    // Track Changes keeps marking what is typed; the waiting font does not take typing over.
    assert.match(tracked.text, /TT/);
    assert.doesNotMatch(stylesAround(tracked.saved, "TT"), /IBM Plex Sans/);
    assert.match(tracked.saved.slice(0, tracked.saved.indexOf("TT")), /<ins[^>]*>(?:(?!<\/ins>).)*$/s, "TT should be marked as inserted");

    // Undo takes typing back out.
    assert.ok(
      undone.text.length < bolded.text.length,
      `Undo should remove typing: ${undone.text}`,
    );
  },
);
