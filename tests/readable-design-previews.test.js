"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const styles = fs.readFileSync(
  path.join(__dirname, "..", "src", "styles.css"),
  "utf8",
);

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

test("the sample text in the Design tab previews can be read on every preview", () => {
  const text = /\n\.pages-design-swatch-lines\{[^}]*color:(#[\da-f]{6})/.exec(
    styles,
  )?.[1];
  assert.ok(text, "the colour of the sample text is missing");
  const papers = [
    ...styles.matchAll(
      /\.pages-design-swatch\{[^}]*background:(#[\da-f]{3,6})/g,
    ),
  ].map(([, colour]) =>
    colour.length === 4 ? colour.replace(/[\da-f]/g, "$&$&") : colour,
  );
  assert.ok(papers.length >= 3, "some preview backgrounds are missing");
  for (const paper of papers) {
    const value = contrast(text, paper);
    assert.ok(
      value >= 4.5,
      `${text} on ${paper} has a contrast of only ${value.toFixed(2)}`,
    );
  }
});

const readable = (text, paper) => {
  const value = contrast(text, paper);
  assert.ok(
    value >= 4.5,
    `${text} on ${paper} has a contrast of only ${value.toFixed(2)}`,
  );
};

test("the hint on an empty page can be read on every page colour", () => {
  const { PAGE_COLORS, getPageColor } = require("../src/pages-style-sets.js");
  const hint =
    /\n\.pages-document-page\.is-blank>p::before\{[^}]*color:(#[\da-f]{6})/.exec(
      styles,
    )?.[1];
  assert.ok(hint, "the colour of the hint is missing");
  assert.ok(PAGE_COLORS.length >= 3, "some page colours are missing");
  for (const name of PAGE_COLORS) readable(hint, getPageColor(name));
});

test("the hint on an empty page can be read on every page colour in dark mode", () => {
  const look = fs.readFileSync(
    path.join(__dirname, "..", "src", "pages-look.css"),
    "utf8",
  );
  const hint =
    /\.pages-dark-mode \.pages-document-page\.is-blank > p::before \{ color: (#[\da-f]{6})/.exec(
      look,
    )?.[1];
  assert.ok(hint, "the dark colour of the hint is missing");
  const papers = [
    ...look.matchAll(
      /\.pages-dark-mode [^{\n]*\.pages-document-page(?:\[data-page-color="\w+"\])? \{[^}]*background: (#[\da-f]{6})/g,
    ),
  ].map(([, colour]) => colour);
  assert.ok(papers.length >= 3, "some dark page colours are missing");
  for (const paper of papers) readable(hint, paper);
});
