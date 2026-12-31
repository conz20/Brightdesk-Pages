// The document page in dark mode, like a dark page in Word.
// The page turns dark and automatic text turns light (pages-look.css does that). Colours that were set on purpose
// keep their look; only text that would be hard to read on its background is shown lighter or darker, keeping
// its hue. This only changes how the screen paints the words (CSS highlights): the document itself, saved files,
// printing and PDFs are never touched.
(() => {
  "use strict";

  const PREFIX = "bd-pages-dark-";
  const MINIMUM = 4.5;
  // Lines and edges only need to stand out, like other shapes: 3 to 1.
  const BORDER_MINIMUM = 3;
  const SIDES = ["Top", "Right", "Bottom", "Left"];
  const TABLE_PARTS = "table, thead, tbody, tfoot, tr, th, td, caption";

  // "rgb(1, 2, 3)" or "rgba(1, 2, 3, 0.5)" as { r, g, b, a } with r, g, b from 0 to 255.
  function parseColour(text) {
    const match =
      /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(
        String(text || "").trim(),
      );
    if (!match) return null;
    let a = match[4] === undefined ? 1 : parseFloat(match[4]);
    if (String(match[4]).endsWith("%")) a /= 100;
    return { r: +match[1], g: +match[2], b: +match[3], a };
  }

  const channel = (value) => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = ({ r, g, b }) =>
    0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  function contrast(one, two) {
    const [light, dark] = [luminance(one), luminance(two)].sort(
      (x, y) => y - x,
    );
    return (light + 0.05) / (dark + 0.05);
  }
  const over = (top, bottom) => ({
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  });

  function toHsl({ r, g, b }) {
    const [R, G, B] = [r / 255, g / 255, b / 255];
    const max = Math.max(R, G, B);
    const min = Math.min(R, G, B);
    const l = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l };
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h =
      max === R
        ? (G - B) / d + (G < B ? 6 : 0)
        : max === G
          ? (B - R) / d + 2
          : (R - G) / d + 4;
    return { h: h / 6, s, l };
  }
  function fromHsl({ h, s, l }) {
    if (!s) return { r: l * 255, g: l * 255, b: l * 255, a: 1 };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const part = (t) => {
      const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
      if (x < 1 / 6) return p + (q - p) * 6 * x;
      if (x < 1 / 2) return q;
      if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
      return p;
    };
    return {
      r: part(h + 1 / 3) * 255,
      g: part(h) * 255,
      b: part(h - 1 / 3) * 255,
      a: 1,
    };
  }
  const hex = ({ r, g, b }) =>
    `#${[r, g, b]
      .map((v) =>
        Math.round(Math.min(255, Math.max(0, v)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;

  // The colour to paint text of `colour` on `background`, or null when it already reads well.
  // The hue and saturation stay; only the lightness moves, as little as needed.
  function readableColour(colour, background, minimum = MINIMUM) {
    if (!colour || !background) return null;
    const text = colour.a < 1 ? over(colour, background) : colour;
    if (contrast(text, background) >= minimum) return null;
    const white = { r: 255, g: 255, b: 255, a: 1 };
    const black = { r: 0, g: 0, b: 0, a: 1 };
    const lighter = contrast(white, background) >= contrast(black, background);
    const { h, s, l } = toHsl(text);
    let [near, far] = lighter ? [l, 1] : [l, 0];
    // A little over the minimum, so rounding to a #rrggbb colour cannot take it under.
    const goal = minimum + 0.05;
    if (contrast(fromHsl({ h, s, l: far }), background) < goal)
      return hex(lighter ? white : black);
    for (let step = 0; step < 24; step += 1) {
      const middle = (near + far) / 2;
      if (contrast(fromHsl({ h, s, l: middle }), background) >= goal)
        far = middle;
      else near = middle;
    }
    return hex(fromHsl({ h, s, l: far }));
  }

  // The colour behind an element, found by walking out to the page. Null when it is a picture or a gradient.
  function backgroundOf(element, stop, styleOf, cache) {
    const seen = [];
    let found = null;
    for (let node = element; node; node = node.parentElement) {
      if (cache.has(node)) {
        found = cache.get(node);
        break;
      }
      seen.push(node);
      const style = styleOf(node);
      const colour = parseColour(style.backgroundColor);
      if (colour && colour.a >= 0.5) {
        found = { ...colour, a: 1 };
        break;
      }
      if (style.backgroundImage && style.backgroundImage !== "none") break;
      if (node === stop) break;
    }
    for (const node of seen) cache.set(node, found);
    return found;
  }

  // Which words need another colour on screen: [{ colour: '#rrggbb', nodes: [Text, ...] }].
  function plan(roots, styleOf = (element) => getComputedStyle(element)) {
    const groups = new Map();
    const backgrounds = new Map();
    const answers = new Map();
    for (const root of roots) {
      const walker = root.ownerDocument.createTreeWalker(
        root,
        NodeFilter.SHOW_TEXT,
      );
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        if (!parent || !node.data.trim() || parent.closest("svg, math"))
          continue;
        if (!answers.has(parent)) {
          const page = parent.closest(".pages-document-page") || root;
          answers.set(
            parent,
            readableColour(
              parseColour(styleOf(parent).color),
              backgroundOf(parent, page, styleOf, backgrounds),
            ),
          );
        }
        const colour = answers.get(parent);
        if (!colour) continue;
        if (!groups.has(colour)) groups.set(colour, []);
        groups.get(colour).push(node);
      }
    }
    return [...groups].map(([colour, nodes]) => ({ colour, nodes }));
  }

  // A CSS selector for exactly this element, counted from the nearest part with its own id (or the top of the
  // window). The screen-only style sheet reaches it this way, so nothing is ever written into the document.
  function selectorFor(element) {
    const steps = [];
    for (let node = element; node; node = node.parentElement) {
      const id = node.id;
      if (
        id &&
        /^[A-Za-z][\w-]*$/.test(id) &&
        node.ownerDocument?.getElementById?.(id) === node
      ) {
        steps.unshift(`#${id}`);
        break;
      }
      if (!node.parentElement) {
        steps.unshift(":root");
        break;
      }
      steps.unshift(
        `:nth-child(${[...node.parentElement.children].indexOf(node) + 1})`,
      );
    }
    return steps.join(" > ");
  }

  // Whether the document chose this table border itself (a table style, or a colour written on the table),
  // rather than the window's own automatic gridlines, which are already made for the dark page.
  const chosenBorder = (element) =>
    element.hasAttribute("data-pages-dressed") ||
    element.hasAttribute("bordercolor") ||
    /border/i.test(element.getAttribute("style") || "");

  // Table borders and list bullets or numbers that would be hard to see, and the colour to show them in:
  // { borders: [{ element, colours: { Top: '#rrggbb', ... } }], markers: [{ element, colour: '#rrggbb' }] }.
  function planEdges(
    roots,
    styleOf = (element) => getComputedStyle(element),
    markerOf = (element) => getComputedStyle(element, "::marker"),
  ) {
    const backgrounds = new Map();
    const borders = [];
    const markers = [];
    for (const root of roots) {
      for (const element of root.querySelectorAll(TABLE_PARTS)) {
        if (element.closest("svg, math") || !chosenBorder(element)) continue;
        const style = styleOf(element);
        const page = element.closest(".pages-document-page") || root;
        const colours = {};
        for (const side of SIDES) {
          if (
            ["none", "hidden"].includes(style[`border${side}Style`]) ||
            !(parseFloat(style[`border${side}Width`]) > 0)
          )
            continue;
          const colour = parseColour(style[`border${side}Color`]);
          if (!colour || colour.a === 0) continue;
          const shown = readableColour(
            colour,
            backgroundOf(element, page, styleOf, backgrounds),
            BORDER_MINIMUM,
          );
          if (shown) colours[side] = shown;
        }
        if (Object.keys(colours).length) borders.push({ element, colours });
      }
      for (const element of root.querySelectorAll("li")) {
        if (element.closest("svg, math")) continue;
        const style = styleOf(element);
        if (
          !/list-item/.test(style.display) ||
          (style.listStyleType === "none" &&
            (!style.listStyleImage || style.listStyleImage === "none"))
        )
          continue;
        const page = element.closest(".pages-document-page") || root;
        const colour = readableColour(
          parseColour(markerOf(element).color),
          backgroundOf(element, page, styleOf, backgrounds),
        );
        if (colour) markers.push({ element, colour });
      }
    }
    return { borders, markers };
  }

  // Keeps the dark page readable while dark mode is on.
  function createDarkPage({ editors, document: doc = window.document }) {
    const sheet = new CSSStyleSheet();
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
    let names = [];
    let edges = 0;
    let active = false;
    let timer = 0;
    let watched = [];
    const watcher = new MutationObserver(() => schedule());
    // A split view (or any other view of the page) opened while dark mode is on is watched from the start.
    const layout = new MutationObserver(() => {
      const now = editors().filter(Boolean);
      if (
        now.length !== watched.length ||
        now.some((editor, index) => editor !== watched[index])
      )
        setActive(true);
    });

    function clear() {
      for (const name of names) CSS.highlights.delete(name);
      names = [];
      edges = 0;
      sheet.replaceSync("");
    }
    function paint() {
      timer = 0;
      clear();
      if (!active || !globalThis.CSS?.highlights) return;
      const roots = editors().filter(Boolean);
      const groups = plan(roots);
      const rules = [];
      groups.forEach(({ colour, nodes }, index) => {
        const name = `${PREFIX}${index}`;
        const ranges = nodes.map((node) => {
          const range = doc.createRange();
          range.selectNodeContents(node);
          return range;
        });
        CSS.highlights.set(name, new Highlight(...ranges));
        names.push(name);
        rules.push(`::highlight(${name}) { color: ${colour}; }`);
      });
      // Table borders and list bullets have no highlight, so they get a rule of their own. Their colour is read
      // above with these rules cleared, so a shade shown on screen is never taken for the document's own.
      const { borders, markers } = planEdges(roots);
      for (const { element, colours } of borders)
        rules.push(
          `${selectorFor(element)} { ${Object.entries(colours)
            .map(
              ([side, colour]) =>
                `border-${side.toLowerCase()}-color: ${colour} !important;`,
            )
            .join(" ")} }`,
        );
      for (const { element, colour } of markers)
        rules.push(
          `${selectorFor(element)}::marker { color: ${colour} !important; }`,
        );
      edges = borders.length + markers.length;
      // Only the screen: printing and PDFs keep the document's own colours.
      sheet.replaceSync(`@media screen { ${rules.join(" ")} }`);
    }
    function schedule() {
      if (!active || timer) return;
      timer = setTimeout(paint, 120);
    }
    function setActive(on) {
      active = Boolean(on);
      watcher.disconnect();
      layout.disconnect();
      watched = [];
      clearTimeout(timer);
      timer = 0;
      if (!active) return clear();
      watched = editors().filter(Boolean);
      for (const editor of watched)
        watcher.observe(editor, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: [
            "style",
            "class",
            "color",
            "bgcolor",
            "bordercolor",
            "data-pages-dressed",
          ],
        });
      layout.observe(doc.body || doc.documentElement, {
        childList: true,
        subtree: true,
      });
      paint();
    }
    return {
      setActive,
      refresh: paint,
      get active() {
        return active;
      },
      get colours() {
        return names.length;
      },
      get edges() {
        return edges;
      },
    };
  }

  const api = {
    PREFIX,
    MINIMUM,
    BORDER_MINIMUM,
    parseColour,
    contrast,
    readableColour,
    plan,
    planEdges,
    selectorFor,
    createDarkPage,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.BrightdeskPagesDarkPage = api;
})();
