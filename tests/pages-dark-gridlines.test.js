"use strict";

// The faint automatic gridlines on a table with no borders of its own stay visible in dark mode: at least
// 3:1 against the dark page (WCAG non-text contrast). They are a screen-only guide, so light mode keeps its
// usual gridlines, and printing, PDFs, saved documents and exports never carry the dark colour.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  parseColour,
  contrast,
  BORDER_MINIMUM,
} = require("../src/pages-dark-page");

const SRC = path.join(__dirname, "..", "src");
const read = (name) => fs.readFileSync(path.join(SRC, name), "utf8");
const look = read("pages-look.css");
const styles = read("styles.css");

const hex = (text) =>
  parseColour(
    `rgb(${text
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16))
      .join(",")})`,
  );
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The block of CSS inside the first "@media screen { ... }" of pages-look.css.
function screenBlock() {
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
}

const GRIDLINE_RULE =
  /html\.pages-window:not\(\.pages-white-page\)\.pages-dark-mode \.editor :is\(td, th\):not\(\[data-pages-dressed\]\) \{ border-color: (#[0-9a-f]{6}); \}/i;

function darkGridline() {
  const match = screenBlock().match(GRIDLINE_RULE);
  assert.ok(
    match,
    "dark mode must set the automatic gridline colour inside @media screen",
  );
  return match[1].toLowerCase();
}

// Every dark page colour: the plain dark page and the warm and mist page colours.
function darkPages() {
  const block = screenBlock();
  const plain = block.match(
    /\.pages-document-page \{ color: #e8e8ee; background: (#[0-9a-f]{6}) !important;/i,
  );
  const warm = block.match(
    /\[data-page-color="warm"\] \{ background: (#[0-9a-f]{6}) !important; \}/i,
  );
  const mist = block.match(
    /\[data-page-color="mist"\] \{ background: (#[0-9a-f]{6}) !important; \}/i,
  );
  assert.ok(plain && warm && mist, "the dark page colours must be found");
  return { plain: plain[1], warm: warm[1], mist: mist[1] };
}

test("automatic table gridlines have at least 3:1 contrast against every dark page colour", () => {
  assert.equal(BORDER_MINIMUM, 3);
  const line = darkGridline();
  for (const [name, page] of Object.entries(darkPages())) {
    const ratio = contrast(hex(line), hex(page));
    assert.ok(
      ratio >= BORDER_MINIMUM,
      `dark gridline ${line} on the ${name} dark page (${page}) has contrast ${ratio.toFixed(2)}, below 3:1`,
    );
  }
});

test("light mode keeps its usual automatic gridlines", () => {
  // The light page's automatic gridline is exactly as before.
  assert.match(
    styles,
    /\.editor td\{border:1px solid #bfc3d1;padding:8px;min-width:70px\}/,
  );
  // The dark colour only applies while dark mode is on.
  const line = darkGridline();
  const uses = [...look.matchAll(new RegExp(escape(line), "gi"))].length;
  assert.equal(
    uses,
    1,
    "the dark gridline colour is used by the dark mode rule only",
  );
  assert.doesNotMatch(styles, new RegExp(escape(line), "i"));
  // No rule outside dark mode recolours automatic cell borders in pages-look.css.
  for (const rule of look.match(/[^{}]*\{[^{}]*\}/g) || []) {
    if (
      /(^|[\s,(])(td|th)\b/.test(rule.split("{")[0]) &&
      /border(-color)?\s*:/.test(rule)
    )
      assert.match(
        rule,
        /pages-dark-mode/,
        `rule outside dark mode changes cell borders: ${rule.trim()}`,
      );
  }
});

test("the dark gridlines are screen-only: never printed, saved or exported", () => {
  const block = screenBlock();
  const outside = look.replace(block, "");
  // Printing and PDFs use the print media, which the screen-only block does not reach.
  assert.doesNotMatch(outside, /pages-dark-mode[^{]*:is\(td, th\)/);
  assert.doesNotMatch(outside, new RegExp(escape(darkGridline()), "i"));
  // Saving and exporting write the document from the program's own code, never from pages-look.css, and no
  // writer carries the dark gridline colour, so it can never end up in a document or export.
  const line = new RegExp(escape(darkGridline()), "i");
  const sources = fs
    .readdirSync(SRC, { recursive: true })
    .filter(
      (name) =>
        /\.(c|m)?js$/.test(name) &&
        !/^(vendor|frame[\\/]pdfjs)[\\/]/.test(name),
    );
  assert.ok(sources.length > 10, "the program's own code must be found");
  for (const name of sources) {
    const source = read(name);
    assert.doesNotMatch(
      source,
      line,
      `${name} must not write the dark gridline colour`,
    );
    assert.doesNotMatch(
      source,
      /readFileSync\([^)]*pages-look\.css/,
      `${name} must not copy pages-look.css`,
    );
  }
});
