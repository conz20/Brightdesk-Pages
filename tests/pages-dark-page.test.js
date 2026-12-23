"use strict";

// Dark mode shows the document on a dark page, like Word: automatic text turns light, colours set on purpose
// keep their look, and only words that would be hard to read are shown in a lighter or darker shade of their
// own colour. tests/pages-dark-page.e2e.test.js checks the same in the running product.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  parseColour,
  contrast,
  readableColour,
  MINIMUM,
} = require("../src/pages-dark-page");

const read = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "src", name), "utf8");
const look = read("pages-look.css");
const PAGE = parseColour("rgb(38, 38, 43)");
const asColour = (text) =>
  parseColour(
    `rgb(${text
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16))
      .join(",")})`,
  );
const hue = (text) => {
  const { r, g, b } = asColour(text);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === r) return (((g - b) / (max - min)) * 60 + 360) % 360;
  if (max === g) return ((b - r) / (max - min)) * 60 + 120;
  return ((r - g) / (max - min)) * 60 + 240;
};

// The block of CSS inside the first "@media screen { ... }" of pages-look.css.
const screenBlock = () => {
  const start = look.indexOf("@media screen {");
  assert.notEqual(
    start,
    -1,
    "the dark page rules must sit inside @media screen",
  );
  let depth = 0;
  for (let i = look.indexOf("{", start); i < look.length; i += 1) {
    if (look[i] === "{") depth += 1;
    if (look[i] === "}" && --depth === 0) return look.slice(start, i + 1);
  }
  throw new Error("unclosed @media screen block");
};

test("dark mode shows the document on a dark page with light automatic text, on screen only", () => {
  const block = screenBlock();
  assert.match(
    block,
    /pages-dark-mode :is\(#editor, \.pages-split-view > \.editor\) \.pages-document-page \{ color: #e8e8ee; background: #26262b !important;/,
  );
  // No more turning the whole page inside out: fills and pictures keep their real colours.
  assert.doesNotMatch(look, /filter:\s*invert/);
  const outside = look.replace(block, "");
  assert.doesNotMatch(
    outside,
    /pages-dark-mode[^{]*\.pages-document-page[^{]*\{[^}]*background/,
  );
});

test("the window turns the dark page on and off with dark mode", () => {
  assert.match(
    read("index.html"),
    /<script src="pages-dark-page\.js"><\/script>/,
  );
  assert.match(read("app.js"), /pagesDarkPage\?\.setActive\(dark\)/);
  assert.doesNotMatch(read("app.js"), /Document pages remain light/);
});

test("colours are read from the window's own CSS values", () => {
  assert.deepEqual(parseColour("rgb(1, 2, 3)"), { r: 1, g: 2, b: 3, a: 1 });
  assert.deepEqual(parseColour("rgba(10, 20, 30, 0.5)"), {
    r: 10,
    g: 20,
    b: 30,
    a: 0.5,
  });
  assert.equal(parseColour("transparent"), null);
});

test("words that read well keep their own colour", () => {
  assert.equal(readableColour(parseColour("rgb(232, 232, 238)"), PAGE), null);
  assert.equal(readableColour(parseColour("rgb(255, 214, 102)"), PAGE), null);
  // White words on a navy cover are left alone.
  assert.equal(
    readableColour(
      parseColour("rgb(255, 255, 255)"),
      parseColour("rgb(31, 63, 125)"),
    ),
    null,
  );
});

test("a dark coloured heading is shown in a lighter shade of the same colour on the dark page", () => {
  const navy = parseColour("rgb(31, 63, 125)");
  const shown = readableColour(navy, PAGE);
  assert.match(shown, /^#[0-9a-f]{6}$/);
  assert.ok(contrast(asColour(shown), PAGE) >= MINIMUM);
  assert.ok(Math.abs(hue(shown) - 220) < 6, `hue moved to ${hue(shown)}`);
});

test("automatic light text on a light fill is shown dark, like Word", () => {
  const fill = parseColour("rgb(232, 239, 251)");
  const shown = readableColour(parseColour("rgb(232, 232, 238)"), fill);
  assert.ok(contrast(asColour(shown), fill) >= MINIMUM);
  assert.ok(asColour(shown).r < 120);
});

test("see-through text is judged as it looks on its background", () => {
  const shown = readableColour(parseColour("rgba(0, 0, 0, 0.6)"), PAGE);
  assert.ok(shown && contrast(asColour(shown), PAGE) >= MINIMUM);
});
