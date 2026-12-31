"use strict";

// Dark mode for the document page itself, checked in the real product: a template opens on a dark page in
// dark mode and a white page in light mode, every word stays readable, the gallery pictures stay light, and
// the saved document is exactly the same in both modes. Printing and PDFs keep the light look.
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
const WHITE = "rgb(255, 255, 255)";

// One run of Pages per template; every test below reads what it saw.
const runs = new Map();
function runPages(template) {
  if (!runs.has(template)) runs.set(template, startPages(template));
  return runs.get(template);
}

function startPages(template) {
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-pages-dark-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = ["--disable-gpu", path.join(__dirname, "dark", "driver.js")];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 180000,
    env: {
      ...process.env,
      HOME: profile,
      BRIGHTDESK_DARK_PROFILE: profile,
      BRIGHTDESK_DARK_RESULT: resultFile,
      BRIGHTDESK_DARK_TEMPLATE: template,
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

const brightness = (colour) => {
  const [r, g, b] = colour.match(/\d+/g).map(Number);
  return (r + g + b) / 3;
};

for (const template of ["business-report", "event-flyer"]) {
  test(
    `the ${template} template follows light and dark mode on screen only`,
    { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
    () => {
      const {
        light,
        switched,
        printed,
        dark,
        back,
        lightPictures,
        darkPictures,
      } = runPages(template);

      // Light mode: a white page, nothing repainted.
      assert.equal(light.dark, false);
      assert.equal(light.page, WHITE);
      assert.equal(light.highlights, 0);

      // Dark mode: a dark page with light automatic text, like Word.
      for (const [name, look] of Object.entries({ switched, dark })) {
        assert.equal(look.dark, true, name);
        assert.ok(
          brightness(look.page) < 60,
          `${name}: the page should be dark, not ${look.page}`,
        );
        assert.ok(
          brightness(look.text) > 200,
          `${name}: automatic text should be light, not ${look.text}`,
        );
        assert.ok(
          look.adjusted > 0,
          `${name}: some coloured words should be shown lighter`,
        );
        assert.ok(
          look.adjusted < look.words,
          `${name}: words on their own fills keep their colour`,
        );
        assert.ok(
          look.worst >= 4.4,
          `${name}: "${look.worstText}" is hard to read (contrast ${look.worst.toFixed(2)})`,
        );
      }
      assert.ok(
        light.worst >= 3,
        `light mode: "${light.worstText}" (contrast ${light.worst.toFixed(2)})`,
      );

      // The document itself never changes with the mode.
      assert.equal(switched.saved, light.saved);
      assert.equal(dark.saved, light.saved);
      assert.equal(back.saved, light.saved);
      assert.equal(switched.stored, light.stored);
      assert.equal(dark.stored, light.stored);
      assert.doesNotMatch(dark.saved, /data-page-(color|border)|bd-pages-dark/);

      // Printing and PDFs keep the light page.
      assert.equal(printed.page, WHITE);
      assert.ok(
        brightness(printed.text) < 100,
        `printed text should stay dark, not ${printed.text}`,
      );

      // Back in light mode nothing is left behind.
      assert.equal(back.page, WHITE);
      assert.equal(back.highlights, 0);

      // The template pictures you click on stay light in both modes.
      for (const pictures of [lightPictures, darkPictures]) {
        assert.ok(pictures.length > 10);
        assert.deepEqual(
          pictures.filter((src) => /-dark\.webp$/.test(src)),
          [],
        );
      }
    },
  );
}

// What each part of the test table and lists was written with.
const WRITTEN = {
  black: "rgb(0, 0, 0)",
  navy: "rgb(31, 63, 125)",
  gold: "rgb(255, 214, 102)",
  red: "rgb(122, 31, 31)",
};
const byName = (parts) =>
  Object.fromEntries(parts.map((part) => [part.name, part]));
const isBlue = (colour) => {
  const [r, g, b] = colour.match(/\d+/g).map(Number);
  return b > r && b > g;
};

// The table borders and bullets show the colours written on them: light mode and printing.
function assertAsWritten(look, name) {
  const cells = byName(look.cells);
  const markers = byName(look.markers);
  assert.equal(look.cells.length, 4, `${name}: the test table is missing`);
  for (const colour of ["black", "navy", "gold"])
    assert.equal(cells[colour].colour, WRITTEN[colour], `${name}: ${colour} border`);
  for (const colour of ["black", "navy", "red"])
    assert.equal(markers[colour].colour, WRITTEN[colour], `${name}: ${colour} bullet`);
  assert.equal(markers.automatic.colour, markers.automatic.text, name);
}

// Readable on screen in dark mode: borders at 3 to 1 or more, bullets and words at 4.5 to 1 or more.
function assertReadable(look, name) {
  assert.equal(look.cells.length, 4, `${name}: the test table is missing`);
  for (const cell of look.cells.filter((part) => part.name !== "automatic")) {
    assert.ok(cell.same, `${name}: every side of the ${cell.name} border looks the same`);
    assert.ok(
      cell.contrast >= 3,
      `${name}: the ${cell.name} border is hard to see (${cell.colour}, contrast ${cell.contrast.toFixed(2)})`,
    );
  }
  for (const marker of look.markers)
    assert.ok(
      marker.contrast >= 4.5,
      `${name}: the ${marker.name} bullet is hard to see (${marker.colour}, contrast ${marker.contrast.toFixed(2)})`,
    );
  assert.ok(
    look.worst >= 4.4,
    `${name}: "${look.worstText}" is hard to read (contrast ${look.worst.toFixed(2)})`,
  );
  const cells = byName(look.cells);
  const markers = byName(look.markers);
  // Colours chosen on purpose stay recognisable: navy stays blue, and gold, which already reads well, is kept.
  assert.ok(isBlue(cells.navy.colour), `${name}: navy border became ${cells.navy.colour}`);
  assert.ok(isBlue(markers.navy.colour), `${name}: navy bullet became ${markers.navy.colour}`);
  assert.equal(cells.gold.colour, WRITTEN.gold, `${name}: gold border`);
  // The window's own automatic gridlines and bullets are left as they are.
  assert.equal(cells.automatic.colour, "rgb(114, 115, 127)", `${name}: automatic gridline`);
  assert.equal(markers.automatic.colour, markers.automatic.text, `${name}: automatic bullet`);
}

for (const template of ["business-report", "event-flyer"]) {
  test(
    `table borders and list bullets written in dark colours stay visible on the dark page (${template})`,
    { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
    () => {
      const { edgesLight, edgesDark, edgesPrinted, edgesBack, edgesSplitEdited } =
        runPages(template);
      assertAsWritten(edgesLight, "light mode");
      assertReadable(edgesDark, "dark mode");
      // Printing and PDFs, and light mode again, show the colours exactly as written.
      assertAsWritten(edgesPrinted, "printed in dark mode");
      assertAsWritten(edgesBack, "back in light mode");
      // The saved document is identical in both modes.
      assert.equal(edgesDark.saved, edgesLight.saved);
      assert.equal(edgesPrinted.saved, edgesLight.saved);
      // Back in light mode after the split view added one bullet: the same as it was saved in dark mode.
      assert.equal(edgesBack.saved, edgesSplitEdited.saved);
      assert.match(edgesLight.saved, /border: 2px solid #000000/);
      assert.doesNotMatch(edgesDark.saved, /bd-pages-dark|!important/);
    },
  );

  test(
    `a split view opened in dark mode is readable and follows later changes (${template})`,
    { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
    () => {
      const { edgesLight, edgesSplit, edgesSplitEdited } = runPages(template);
      assertReadable(edgesSplit, "split view just opened");
      assertReadable(edgesSplitEdited, "split view after a change");
      const later = byName(edgesSplitEdited.markers).later;
      assert.ok(later, "the change shows in the split view");
      assert.ok(isBlue(later.colour));
      assert.equal(edgesSplit.saved, edgesLight.saved);
    },
  );
}
