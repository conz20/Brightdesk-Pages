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
  planEdges,
  selectorFor,
  createDarkPage,
  MINIMUM,
  BORDER_MINIMUM,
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
  assert.match(read("app.js"), /pagesDarkPage\?\.setActive\(dark && !pagesAdvancedOptions\?\.is\('whitePage'\)\)/);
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

// A small stand-in for the page: elements with the styles the window would compute for them.
function element(tag, { attrs = {}, style = {}, marker, classes = [] } = {}, children = []) {
  const node = {
    tagName: tag,
    id: attrs.id || "",
    attrs,
    classes,
    computed: {
      backgroundColor: "rgba(0, 0, 0, 0)",
      backgroundImage: "none",
      ...style,
    },
    marker,
    parentElement: null,
    children,
    hasAttribute: (name) => name in attrs,
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    matches: (selector) =>
      selector
        .split(",")
        .map((part) => part.trim())
        .some((part) =>
          part.startsWith(".") ? classes.includes(part.slice(1)) : part === tag,
        ),
    closest(selector) {
      for (let at = node; at; at = at.parentElement)
        if (at.matches(selector)) return at;
      return null;
    },
    querySelectorAll(selector) {
      const found = [];
      const walk = (at) => {
        for (const child of at.children) {
          if (child.matches(selector)) found.push(child);
          walk(child);
        }
      };
      walk(node);
      return found;
    },
  };
  for (const child of children) child.parentElement = node;
  return node;
}
const styleOf = (node) => node.computed;
const markerOf = (node) => ({ color: node.marker });
const solid = (colour) => ({
  ...Object.fromEntries(
    ["Top", "Right", "Bottom", "Left"].flatMap((side) => [
      [`border${side}Style`, "solid"],
      [`border${side}Width`, "2px"],
      [`border${side}Color`, colour],
    ]),
  ),
});
const item = (colour, extra = {}) => ({
  marker: colour,
  style: { display: "list-item", listStyleType: "disc", color: colour, ...extra },
});
function pageWith(background, children) {
  return element(
    "div",
    { attrs: { id: "editor" } },
    [element("div", { classes: ["pages-document-page"], style: { backgroundColor: background } }, children)],
  );
}
const DARK = "rgb(38, 38, 43)";
const LIGHT = "rgb(255, 255, 255)";

test("a dark border written on a table is shown in a lighter shade of its own colour on the dark page", () => {
  const black = element("td", { attrs: { style: "border: 2px solid #000" }, style: solid("rgb(0, 0, 0)") });
  const navy = element("td", { attrs: { style: "border: 2px solid #1f3f7d" }, style: solid("rgb(31, 63, 125)") });
  const gold = element("td", { attrs: { style: "border: 2px solid #ffd666" }, style: solid("rgb(255, 214, 102)") });
  const { borders } = planEdges([pageWith(DARK, [element("table", {}, [element("tr", {}, [black, navy, gold])])])], styleOf, markerOf);
  const shown = new Map(borders.map(({ element: cell, colours }) => [cell, colours]));
  assert.equal(shown.has(gold), false, "a border that already stands out keeps its colour");
  for (const cell of [black, navy]) {
    const colours = shown.get(cell);
    assert.deepEqual(Object.keys(colours).sort(), ["Bottom", "Left", "Right", "Top"]);
    for (const colour of Object.values(colours))
      assert.ok(contrast(asColour(colour), PAGE) >= BORDER_MINIMUM, colour);
  }
  assert.ok(Math.abs(hue(shown.get(navy).Top) - 220) < 6, `hue moved to ${hue(shown.get(navy).Top)}`);
});

test("table borders are left alone in light mode and where the window draws its own gridlines", () => {
  const black = element("td", { attrs: { style: "border: 2px solid #000" }, style: solid("rgb(0, 0, 0)") });
  assert.deepEqual(planEdges([pageWith(LIGHT, [black])], styleOf, markerOf).borders, []);
  // An automatic gridline has no colour written on it: the dark page CSS already chose it.
  const automatic = element("td", { style: solid("rgb(114, 115, 127)") });
  assert.deepEqual(planEdges([pageWith(DARK, [automatic])], styleOf, markerOf).borders, []);
  // A table style (a dressed cell) is a colour chosen on purpose, so it is checked too.
  const dressed = element("td", { attrs: { "data-pages-dressed": "" }, style: solid("rgb(0, 0, 0)") });
  assert.equal(planEdges([pageWith(DARK, [dressed])], styleOf, markerOf).borders.length, 1);
  // A side with no line is not painted.
  const top = element("td", { attrs: { style: "border-top: 2px solid #000" }, style: { ...solid("rgb(0, 0, 0)"), borderLeftStyle: "none", borderRightWidth: "0px", borderBottomStyle: "hidden" } });
  assert.deepEqual(Object.keys(planEdges([pageWith(DARK, [top])], styleOf, markerOf).borders[0].colours), ["Top"]);
});

test("dark bullets and numbers are shown lighter on the dark page and left alone in light mode", () => {
  const navy = element("li", item("rgb(31, 63, 125)"));
  const automatic = element("li", item("rgb(232, 232, 238)"));
  const hidden = element("li", item("rgb(0, 0, 0)", { listStyleType: "none" }));
  const list = () => [element("ul", {}, [navy, automatic, hidden])];
  const { markers } = planEdges([pageWith(DARK, list())], styleOf, markerOf);
  assert.deepEqual(markers.map((m) => m.element), [navy]);
  assert.ok(contrast(asColour(markers[0].colour), PAGE) >= MINIMUM);
  assert.ok(Math.abs(hue(markers[0].colour) - 220) < 6);
  // In light mode the same navy bullet reads well on the white page.
  const light = element("li", item("rgb(31, 63, 125)"));
  assert.deepEqual(planEdges([pageWith(LIGHT, [element("ul", {}, [light])])], styleOf, markerOf).markers, []);
  // A bullet on a light fill stays dark.
  const onFill = element("li", item("rgb(31, 63, 125)"));
  const fill = element("td", { style: { backgroundColor: "rgb(232, 239, 251)" } }, [element("ul", {}, [onFill])]);
  assert.deepEqual(planEdges([pageWith(DARK, [fill])], styleOf, markerOf).markers, []);
});

test("the screen-only rules reach a table part by its place, without marking the document", () => {
  const cell = element("td");
  const root = pageWith(DARK, [element("p"), element("table", {}, [element("tr", {}, [element("td"), cell])])]);
  root.ownerDocument = { getElementById: (id) => (id === "editor" ? root : null) };
  for (let at = cell; at; at = at.parentElement) at.ownerDocument = root.ownerDocument;
  assert.equal(selectorFor(cell), "#editor > :nth-child(1) > :nth-child(2) > :nth-child(1) > :nth-child(2)");
  // Without an id on the way up (a split view copy), the path starts at the top of the window.
  const copy = element("td");
  element("div", {}, [element("p"), copy]);
  assert.equal(selectorFor(copy), ":root > :nth-child(2)");
});

test("table borders and bullets are painted on screen only, and a split view opened later is watched", () => {
  const source = read("pages-dark-page.js");
  assert.match(source, /@media screen \{ \$\{rules\.join\(" "\)\} \}/);
  assert.match(source, /border-\$\{side\.toLowerCase\(\)\}-color: \$\{colour\} !important;/);
  assert.match(source, /::marker \{ color: \$\{colour\} !important; \}/);
  assert.equal(typeof createDarkPage, "function");
  // The views of the page are looked up again whenever the window's layout changes.
  assert.match(source, /layout\.observe\(doc\.body \|\| doc\.documentElement, \{\s*childList: true,\s*subtree: true,?\s*\}\)/);
});
