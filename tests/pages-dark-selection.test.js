"use strict";

// Selected text stays easy to read on the dark page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

// Contrast between two colours, as accessibility guidelines measure it.
function contrast(a, b) {
  const light = ([r, g, b2]) => {
    const part = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b2);
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}
const hex = (value) =>
  [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16));
const mix = (a, b, share) =>
  a.map((part, index) => Math.round(part * share + b[index] * (1 - share)));

test("the dark page gives selected text white letters on a deep highlight", () => {
  const look = read("pages-look.css");
  const rule = look.match(
    /html\.pages-window\.pages-dark-mode ::selection \{([^}]*)\}/,
  );
  assert.ok(rule, "dark page selection rule");
  assert.match(rule[1], /color: #fff;/);
  const shown = rule[1].match(
    /color-mix\(in srgb, var\(--pl-accent\) (\d+)%, (#[0-9a-f]{6})\)/i,
  );
  assert.ok(shown, "highlight mixed from the Pages accent");
  // The dark accent, as the window sets it.
  const accent = look.match(
    /html\.pages-window\.pages-dark-mode \{[^}]*--pl-accent: (#[0-9a-f]{6})/i,
  )[1];
  const highlight = mix(hex(accent), hex(shown[2]), Number(shown[1]) / 100);
  assert.ok(
    contrast([255, 255, 255], highlight) >= 4.5,
    `contrast ${contrast([255, 255, 255], highlight).toFixed(1)}`,
  );
});

test("light pages keep the shared pale highlight", () => {
  assert.match(
    read("design-system.css"),
    /::selection \{ background: color-mix\(in srgb, var\(--bd-accent, var\(--bd-ui-focus\)\) 18%, white\); \}/,
  );
  assert.doesNotMatch(
    read("pages-look.css"),
    /html\.pages-window:not\(\.pages-dark-mode\) ::selection/,
  );
});
