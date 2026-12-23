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

function runPages(template) {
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
