"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const look = fs.readFileSync(
  path.join(__dirname, "..", "src", "pages-look.css"),
  "utf8",
);

// The block of CSS inside the first "@media screen { ... }" that turns the document dark.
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

test("dark mode shows the document page dark on screen", () => {
  const block = screenBlock();
  assert.match(
    block,
    /html\.pages-window\.pages-dark-mode \.editor \{ filter: invert\(\.9\) hue-rotate\(180deg\); \}/,
  );
});

test("pictures in a dark document are swapped back so photos keep their colours", () => {
  assert.match(
    screenBlock(),
    /pages-dark-mode \.editor :is\(img, video, canvas, picture, iframe\) \{ filter: invert\(1\) hue-rotate\(180deg\); \}/,
  );
});

test("light mode, printing and PDFs never get the dark filter", () => {
  const outside = look.replace(screenBlock(), "");
  assert.doesNotMatch(
    outside,
    /\.editor[^{]*\{[^}]*filter:\s*invert/,
    "the editor may only be inverted inside @media screen",
  );
  assert.doesNotMatch(screenBlock(), /:not\(\.pages-dark-mode\)/);
});
