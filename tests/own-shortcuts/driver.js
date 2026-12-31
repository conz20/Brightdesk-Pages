// Runs Brightdesk Pages and changes the Bold shortcut in the list of shortcuts, pressing real keys. Started by
// tests/pages-own-shortcuts.e2e.test.js; it writes what it saw to BRIGHTDESK_KEYS_RESULT.
"use strict";

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_KEYS_PROFILE;
const resultFile = process.env.BRIGHTDESK_KEYS_RESULT;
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
  const line = does => [...document.querySelectorAll('dialog.bd-keys dl > div')].find(row => row.querySelector('dt')?.textContent === does);
  window.__keys = {
    async open() {
      (await soon('The keyboard shortcuts button', () => document.querySelector('.bd-keys-button'))).click();
      await soon('The list of shortcuts', () => line('Bold'));
      return 1;
    },
    async change(does) {
      line(does).querySelector('.bd-keys-own button').click();
      await new Promise(r => setTimeout(r, 100));
      return 1;
    },
    look(does) {
      const row = line(does);
      return {
        keys: [...row.querySelectorAll('kbd')].map(k => k.textContent),
        waiting: row.classList.contains('bd-keys-waiting'),
        buttons: [...row.querySelectorAll('.bd-keys-own button')].map(b => b.textContent),
        focused: row.contains(document.activeElement),
        said: document.querySelector('dialog.bd-keys .bd-keys-said').textContent,
        resetAll: !document.querySelector('dialog.bd-keys .bd-keys-bar button').hidden,
        saved: localStorage.getItem('brightdesk-pages-shortcuts'),
        open: Boolean(document.querySelector('dialog.bd-keys[open]')),
      };
    },
    reset(does) {
      [...line(does).querySelectorAll('.bd-keys-own button')].find(b => b.textContent === 'Reset').click();
      return 1;
    },
    // A new paragraph of words, all chosen, with the keyboard in the document.
    write() {
      editor.focus();
      const page = editor.querySelector('.pages-document-page') || editor;
      const words = document.createElement('p');
      words.id = 'keys-test';
      words.textContent = 'Words to make bold';
      page.append(words);
      const range = document.createRange();
      range.selectNodeContents(words);
      const chosen = getSelection();
      chosen.removeAllRanges();
      chosen.addRange(range);
      return 1;
    },
    bold() {
      const words = document.getElementById('keys-test');
      const inside = words.querySelector('b, strong, [style*="font-weight"]');
      return Boolean(inside) || Number(getComputedStyle(words.firstChild?.nodeType === 1 ? words.firstChild : words).fontWeight) >= 600;
    },
    tip() {
      const button = [...document.querySelectorAll('#toolbar button')].find(b => (b.getAttribute('aria-label') || b.textContent).trim() === 'Bold');
      return button ? { title: button.title, keys: button.getAttribute('aria-keyshortcuts') } : null;
    },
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
  const ctrl = process.platform === "darwin" ? "meta" : "control";
  window.setContentSize(1400, 1000);
  await wait(1500);
  await run(helpers);
  const result = {};
  // Pages opens on its start page; Esc goes to the document, as a person would.
  await key("Escape");
  result.startClosed = await run("[...document.querySelectorAll('.bd-file-area')].every(a => !a.getClientRects().length)");
  await run("__keys.open()");
  result.before = await run("__keys.look('Bold')");
  await run("__keys.change('Bold')");
  result.waiting = await run("__keys.look('Bold')");
  // A plain letter would stop a person typing it.
  await key("K");
  result.plain = await run("__keys.look('Bold')");
  // Save already has these keys.
  await key("S", [ctrl]);
  result.taken = await run("__keys.look('Bold')");
  await key("K", [ctrl, "shift"]);
  result.changed = await run("__keys.look('Bold')");
  // Esc closes the list once nothing is waiting.
  await key("Escape");
  result.closed = await run(
    "Boolean(document.querySelector('dialog.bd-keys[open]'))",
  );
  result.tip = await run("__keys.tip()");
  await run("__keys.write()");
  await key("K", [ctrl, "shift"]);
  result.boldByNewKeys = await run("__keys.bold()");
  // The choice is still there after the window is loaded again.
  contents.reload();
  await new Promise((resolve) => contents.once("did-finish-load", resolve));
  await wait(2500);
  await run(helpers);
  await key("Escape");
  await run("__keys.write()");
  await key("K", [ctrl, "shift"]);
  result.boldAfterReload = await run("__keys.bold()");
  await run("__keys.open()");
  result.reloaded = await run("__keys.look('Bold')");
  await run("__keys.reset('Bold')");
  result.reset = await run("__keys.look('Bold')");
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
