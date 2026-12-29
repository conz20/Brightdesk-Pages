// Runs Brightdesk Pages and checks the document page in light and dark mode. Started by
// tests/pages-dark-page.e2e.test.js; it writes what it saw to BRIGHTDESK_DARK_RESULT.
"use strict";

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_DARK_PROFILE;
const resultFile = process.env.BRIGHTDESK_DARK_RESULT;
const template = process.env.BRIGHTDESK_DARK_TEMPLATE || "business-report";
app.setPath("userData", profile);
app.setAppPath(root);
const terms = fs.readFileSync(
  path.join(root, "TERMS_AND_CONDITIONS.txt"),
  "utf8",
);
fs.writeFileSync(
  path.join(profile, "terms-acceptance.json"),
  JSON.stringify({
    accepted: true,
    termsSha256: crypto.createHash("sha256").update(terms).digest("hex"),
  }),
);
dialog.showMessageBox = async () => ({ response: 1 });
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

// Everything below runs inside the window.
const helpers = `
  window.confirm = () => true;
  // A slow computer may still be drawing the window, so wait for a button before pressing it.
  const press = async (what, find) => {
    const end = Date.now() + 30000;
    for (let button = find(); ; button = find()) {
      if (button) return button.click();
      if (Date.now() > end) throw new Error(what + ' did not appear in 30 seconds');
      await new Promise(r => setTimeout(r, 50));
    }
  };
  window.__dark = {
    async open(id) {
      await press('File', () => [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === 'File'));
      await new Promise(r => setTimeout(r, 200));
      await press('New', () => [...document.querySelectorAll('.bd-file-rail button')].find(b => b.dataset.page === 'new'));
      const card = () => document.querySelector('.bd-tpl .bd-tpl-card[data-template="' + id + '"]');
      for (let i = 0; !card() && i < 600; i++) await new Promise(r => setTimeout(r, 50));
      const pictures = [...document.querySelectorAll('.bd-tpl img')].map(img => img.getAttribute('src'));
      await press('The template', card);
      const go = () => document.querySelector('.bd-tpl-look .bd-tpl-go');
      for (let i = 0; !go() && i < 600; i++) await new Promise(r => setTimeout(r, 50));
      pictures.push(...[...document.querySelectorAll('.bd-tpl-look img')].map(img => img.getAttribute('src')));
      await press('The button that opens the template', go);
      await document.fonts.ready;
      await new Promise(r => setTimeout(r, 900));
      return pictures;
    },
    async look() {
      await new Promise(r => setTimeout(r, 400));
      const api = window.BrightdeskPagesDarkPage;
      const page = document.querySelector('#editor .pages-document-page');
      const style = getComputedStyle(page);
      // The colour each word is painted in: a dark-page highlight, if it has one, or its own colour.
      const painted = new Map();
      for (const name of CSS.highlights.keys()) {
        if (!name.startsWith(api.PREFIX)) continue;
        const rule = [...document.adoptedStyleSheets].flatMap(s => [...s.cssRules]).flatMap(r => r.cssRules ? [...r.cssRules] : [r])
          .find(r => r.selectorText === '::highlight(' + name + ')');
        for (const range of CSS.highlights.get(name)) painted.set(range.startContainer, rule.style.color);
      }
      const pageColour = api.parseColour(style.backgroundColor);
      let worst = Infinity, worstText = '', adjusted = 0, words = 0;
      const walker = document.createTreeWalker(document.querySelector('#editor'), NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.data.trim() || node.parentElement.closest('svg, math') || !node.parentElement.checkVisibility()) continue;
        words += 1;
        let behind = null;
        for (let el = node.parentElement; el && !behind; el = el.parentElement) {
          const fill = api.parseColour(getComputedStyle(el).backgroundColor);
          if (fill && fill.a >= 0.5) behind = fill;
          if (el.classList.contains('pages-document-page')) break;
        }
        if (painted.has(node)) adjusted += 1;
        const ink = api.parseColour(painted.get(node) || getComputedStyle(node.parentElement).color);
        const score = api.contrast(ink, behind || pageColour);
        if (score < worst) { worst = score; worstText = node.data.trim().slice(0, 40); }
      }
      return {
        dark: document.documentElement.classList.contains('pages-dark-mode'),
        page: style.backgroundColor,
        text: style.color,
        highlights: [...CSS.highlights.keys()].filter(name => name.startsWith(api.PREFIX)).length,
        adjusted, words, worst, worstText,
        saved: serializePagesDocument(),
        stored: JSON.stringify(activeDoc().html),
      };
    },
    // A table with colours written on its borders, and lists with coloured bullets and numbers.
    addEdges() {
      const pages = document.querySelectorAll('#editor .pages-document-page');
      pages[pages.length - 1].insertAdjacentHTML('beforeend',
        '<table data-edge-test="" style="border-collapse: collapse"><tbody><tr>' +
        '<td data-edge="black" style="border: 2px solid #000000">Black lines</td>' +
        '<td data-edge="navy" style="border: 2px solid #1f3f7d">Navy lines</td>' +
        '<td data-edge="gold" style="border: 2px solid #ffd666">Gold lines</td>' +
        '<td data-edge="automatic">Automatic lines</td>' +
        '</tr></tbody></table>' +
        '<ul data-edge-test=""><li data-edge="navy" style="color: #1f3f7d">Navy bullet</li>' +
        '<li data-edge="black" style="color: #000000">Black bullet</li>' +
        '<li data-edge="automatic">Automatic bullet</li></ul>' +
        '<ol data-edge-test=""><li data-edge="red" style="color: #7a1f1f">Dark red number</li></ol>');
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      return 1;
    },
    // A change on the page while a split view is open.
    editEdges() {
      document.querySelector('#editor ul[data-edge-test]').insertAdjacentHTML('beforeend',
        '<li data-edge="later" style="color: #1f3f7d">Added later</li>');
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      return 1;
    },
    // How the borders, bullets and words of that table and those lists look in one view of the page.
    async edges(where = '#editor') {
      await new Promise(r => setTimeout(r, 900));
      const api = window.BrightdeskPagesDarkPage;
      const root = document.querySelector(where);
      const page = root.querySelector('.pages-document-page');
      const pageColour = api.parseColour(getComputedStyle(page).backgroundColor);
      const painted = new Map();
      for (const name of CSS.highlights.keys()) {
        if (!name.startsWith(api.PREFIX)) continue;
        const rule = [...document.adoptedStyleSheets].flatMap(s => [...s.cssRules]).flatMap(r => r.cssRules ? [...r.cssRules] : [r])
          .find(r => r.selectorText === '::highlight(' + name + ')');
        for (const range of CSS.highlights.get(name)) painted.set(range.startContainer, rule.style.color);
      }
      const behind = element => {
        for (let el = element; el; el = el.parentElement) {
          const fill = api.parseColour(getComputedStyle(el).backgroundColor);
          if (fill && fill.a >= 0.5) return { ...fill, a: 1 };
          if (el.classList.contains('pages-document-page')) break;
        }
        return pageColour;
      };
      const cells = [...root.querySelectorAll('table[data-edge-test] td')].map(cell => {
        const style = getComputedStyle(cell);
        const sides = [style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor];
        return {
          name: cell.dataset.edge, colour: sides[0], same: sides.every(side => side === sides[0]),
          contrast: Math.min(...sides.map(side => api.contrast(api.parseColour(side), behind(cell))))
        };
      });
      const markers = [...root.querySelectorAll('[data-edge-test] li')].map(item => {
        const colour = getComputedStyle(item, '::marker').color;
        return { name: item.dataset.edge, colour, text: getComputedStyle(item).color, contrast: api.contrast(api.parseColour(colour), behind(item)) };
      });
      let worst = Infinity, worstText = '';
      for (const part of root.querySelectorAll('[data-edge-test] :is(td, li)')) {
        for (const node of part.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.data.trim()) continue;
          const ink = api.parseColour(painted.get(node) || getComputedStyle(part).color);
          const score = api.contrast(ink, behind(part));
          if (score < worst) { worst = score; worstText = node.data.trim(); }
        }
      }
      return { cells, markers, worst, worstText, saved: serializePagesDocument() };
    },
  };
  1`;

async function work(window) {
  const contents = window.webContents;
  const run = (code) => contents.executeJavaScript(code, true);
  window.setContentSize(1400, 1000);
  await wait(1500);
  await run(helpers);
  const result = {};
  // Light mode: the template opens on a white page.
  await run("setPagesTheme('light'); 1");
  result.lightPictures = await run(`__dark.open(${JSON.stringify(template)})`);
  result.light = await run("__dark.look()");
  // The same document, switched to dark.
  await run("setPagesTheme('dark'); 1");
  result.switched = await run("__dark.look()");
  // Printing and PDFs use the print look, which stays light.
  contents.debugger.attach("1.3");
  await contents.debugger.sendCommand("Emulation.setEmulatedMedia", {
    media: "print",
  });
  result.printed = await run("__dark.look()");
  await contents.debugger.sendCommand("Emulation.setEmulatedMedia", {
    media: "",
  });
  contents.debugger.detach();
  // A fresh copy of the template, opened in dark mode.
  result.darkPictures = await run(`__dark.open(${JSON.stringify(template)})`);
  result.dark = await run("__dark.look()");
  // Back to light: nothing is left behind.
  await run("setPagesTheme('light'); 1");
  result.back = await run("__dark.look()");
  // Table borders and list bullets: written in light mode, then shown in dark mode, printed, and in a split view
  // that is opened while dark mode is on.
  await run("__dark.addEdges()");
  result.edgesLight = await run("__dark.edges()");
  await run("setPagesTheme('dark'); 1");
  result.edgesDark = await run("__dark.edges()");
  contents.debugger.attach("1.3");
  await contents.debugger.sendCommand("Emulation.setEmulatedMedia", {
    media: "print",
  });
  result.edgesPrinted = await run("__dark.edges()");
  await contents.debugger.sendCommand("Emulation.setEmulatedMedia", {
    media: "",
  });
  contents.debugger.detach();
  await run("togglePagesSplit(); 1");
  result.edgesSplit = await run("__dark.edges('.pages-split-view > .editor')");
  await run("__dark.editEdges()");
  result.edgesSplitEdited = await run(
    "__dark.edges('.pages-split-view > .editor')",
  );
  await run("togglePagesSplit(); setPagesTheme('light'); 1");
  result.edgesBack = await run("__dark.edges()");
  fs.writeFileSync(resultFile, JSON.stringify(result));
}

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () =>
    work(window)
      .catch((error) =>
        fs.writeFileSync(
          resultFile,
          JSON.stringify({ error: String(error?.stack || error) }),
        ),
      )
      .finally(() => app.exit(0)),
  );
});
require(path.join(root, "src", "main.js"));
