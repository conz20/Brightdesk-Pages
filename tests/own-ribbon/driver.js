// Runs Brightdesk Pages and makes a ribbon tab of its own through File, Options, Customise the ribbon. Started by
// tests/pages-own-ribbon.e2e.test.js; it writes what it saw to BRIGHTDESK_RIBBON_RESULT.
"use strict";

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_RIBBON_PROFILE;
const resultFile = process.env.BRIGHTDESK_RIBBON_RESULT;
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
  const soon = async (what, find) => {
    const end = Date.now() + 30000;
    for (let found = find(); ; found = find()) {
      if (found) return found;
      if (Date.now() > end) throw new Error(what + ' did not appear in 30 seconds');
      await new Promise(r => setTimeout(r, 50));
    }
  };
  const pause = time => new Promise(r => setTimeout(r, time));
  const box = () => document.querySelector('dialog.pages-own-ribbon-dialog');
  const tool = words => [...box().querySelectorAll('button')].find(b => b.textContent === words);
  const pick = (list, test) => {
    const option = [...list.options].find(test);
    if (!option) throw new Error('No line to choose');
    list.value = option.value;
    list.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const english = part => window.BrightdeskShortcuts.captionOf(part);
  window.__ribbon = {
    async open() {
      (await soon('File', () => [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === 'File'))).click();
      await pause(200);
      (await soon('Options', () => document.querySelector('.bd-file-rail button[data-page="options"]'))).click();
      (await soon('Customise the ribbon', () => [...document.querySelectorAll('.bd-file-row')].find(b => b.textContent.includes('Customise the ribbon')))).click();
      await soon('The ribbon window', box);
      return 1;
    },
    commands() {
      return [...box().querySelectorAll('.pages-own-ribbon-list')[0].options].map(o => o.value);
    },
    choose(caption) {
      pick(box().querySelectorAll('.pages-own-ribbon-list')[0], o => o.value === caption);
      return 1;
    },
    mark(test) {
      pick(box().querySelectorAll('.pages-own-ribbon-list')[1], o => test(JSON.parse(o.value), o.textContent));
      return 1;
    },
    press(words) {
      const button = tool(words);
      if (!button || button.disabled) throw new Error(words + ' cannot be pressed');
      button.click();
      return 1;
    },
    tree() {
      return [...box().querySelectorAll('.pages-own-ribbon-list')[1].options].map(o => o.textContent);
    },
    said() {
      return box().querySelector('.pages-own-ribbon-said').textContent;
    },
    close() {
      [...box().querySelectorAll('button')].find(b => b.textContent === 'Close').click();
      return 1;
    },
    tabs() {
      return [...document.querySelectorAll('#ribbon-tabs [data-ribbon-tab]')].map(b => b.dataset.ribbonTab + ':' + b.textContent);
    },
    async openTab(key) {
      document.querySelector('#ribbon-tabs [data-ribbon-tab="' + key + '"]').click();
      await pause(300);
      return [...document.querySelectorAll('#toolbar .ribbon-group')].map(g => ({
        name: g.querySelector('.ribbon-group-label')?.textContent,
        buttons: [...g.querySelectorAll('button')].map(english)
      }));
    },
    write() {
      editor.focus();
      const page = editor.querySelector('.pages-document-page') || editor;
      const words = document.createElement('p');
      words.id = 'ribbon-test';
      words.textContent = 'Words for the ribbon';
      page.append(words);
      const range = document.createRange();
      range.selectNodeContents(words);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      return 1;
    },
    async click(caption) {
      const button = [...document.querySelectorAll('#toolbar button.bd-own-command')].find(b => english(b) === caption);
      if (!button) throw new Error(caption + ' is not on the tab');
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      button.click();
      await pause(400);
      return 1;
    },
    bold() {
      const words = document.getElementById('ribbon-test');
      return Boolean(words && words.querySelector('b, strong, [style*="font-weight"]'));
    },
    breaks() {
      return editor.querySelectorAll('[data-pages-page-break], .pages-document-page').length;
    },
    saved() {
      return localStorage.getItem('brightdesk-pages-ribbon');
    }
  };
  1`;

async function work(window) {
  const contents = window.webContents;
  const run = (code) => contents.executeJavaScript(code, true);
  const key = async (keyCode, modifiers = []) => {
    contents.sendInputEvent({ type: "keyDown", keyCode, modifiers });
    contents.sendInputEvent({ type: "keyUp", keyCode, modifiers });
    await wait(200);
  };
  window.setContentSize(1400, 1000);
  await wait(1500);
  await run(helpers);
  await key("Escape");
  const result = {};
  result.tabsBefore = await run("__ribbon.tabs()");
  await run("__ribbon.open()");
  result.commands = await run("__ribbon.commands()");
  if (process.env.BRIGHTDESK_RIBBON_PROBE) {
    fs.writeFileSync(resultFile, JSON.stringify(result));
    return;
  }
  await run("__ribbon.press('New tab')");
  result.newTab = await run("__ribbon.tree()");
  await run("__ribbon.choose('Bold')");
  await run("__ribbon.press('Add')");
  await run("__ribbon.press('Add')");
  result.again = await run("__ribbon.said()");
  await run("__ribbon.choose('Page break')");
  await run("__ribbon.press('Add')");
  // Insert is hidden, but its Page break button still works from the tab of your own.
  await run("__ribbon.mark(place => place.tab === 'insert' && !place.group)");
  await run("__ribbon.press('Hide')");
  await run("__ribbon.mark(place => place.tab === 'home' && !place.group)");
  result.homeHide = await run(
    "[...document.querySelectorAll('dialog.pages-own-ribbon-dialog button')].find(b => b.textContent === 'Hide').disabled",
  );
  result.tree = await run("__ribbon.tree()");
  // A picture of the window, only when one is asked for.
  const shots = process.env.BRIGHTDESK_RIBBON_SHOT;
  const shoot = async (name) => {
    if (shots) fs.writeFileSync(path.join(shots, name), (await contents.capturePage()).toPNG());
  };
  await shoot("editor.png");
  await run("__ribbon.close()");
  result.tabsAfter = await run("__ribbon.tabs()");
  result.ownTab = await run("__ribbon.openTab('own-t1')");
  await shoot("tab.png");
  await run("__ribbon.write()");
  await run("__ribbon.click('Bold')");
  result.bold = await run("__ribbon.bold()");
  result.breaksBefore = await run("__ribbon.breaks()");
  await run("__ribbon.click('Page break')");
  result.breaksAfter = await run("__ribbon.breaks()");
  result.tabsAfterPress = await run("__ribbon.tabs()");
  result.saved = await run("__ribbon.saved()");
  // The choices are still there after the window is loaded again.
  contents.reload();
  await new Promise((resolve) => contents.once("did-finish-load", resolve));
  await wait(2500);
  await run(helpers);
  await key("Escape");
  result.tabsReloaded = await run("__ribbon.tabs()");
  await run("__ribbon.open()");
  await run("__ribbon.press('Reset the ribbon')");
  await run("__ribbon.close()");
  result.tabsReset = await run("__ribbon.tabs()");
  result.savedReset = await run("__ribbon.saved()");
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
