// Runs Brightdesk Pages and sets initials and the key for links under File, Options. Started by
// tests/pages-initials.e2e.test.js; it writes what it saw to BRIGHTDESK_RIBBON_RESULT.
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
// The same language on every computer: Windows and macOS do not listen to LANG.
app.getPreferredSystemLanguages = () => ['en-AU'];
app.getSystemLocale = () => 'en-AU';
app.getLocale = () => 'en-AU';
app.getLocaleCountryCode = () => 'AU';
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

const steps = `(async () => {
  const pause = time => new Promise(r => setTimeout(r, time));
  const soon = async (what, find) => {
    for (const end = Date.now() + 30000; ; await pause(50)) {
      const found = find();
      if (found) return found;
      if (Date.now() > end) throw new Error(what + ' did not appear in 30 seconds');
    }
  };
  const openOptions = async page => {
    (await soon('File', () => [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === 'File'))).click();
    (await soon('Options', () => document.querySelector('.bd-file-rail button[data-page="options"]'))).click();
    (await soon(page, () => [...document.querySelectorAll('.bd-options-list button')].find(b => b.textContent === page))).click();
    await pause(200);
  };
  const ok = async () => {
    [...document.querySelectorAll('.bd-options-foot button')].find(b => b.textContent === 'OK').click();
    await pause(300);
  };
  const line = caption => [...document.querySelectorAll('.bd-options label')].find(l => l.checkVisibility() && l.textContent.trim().startsWith(caption));
  const write = async (caption, value) => {
    const field = (await soon(caption, () => line(caption))).querySelector('input');
    const before = field.value;
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    return before;
  };
  const say = async (id, text) => {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById(id));
    editor.focus();
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    rememberPagesEditorSelection();
    startPagesComment();
    const box = await soon('The comment', () => document.querySelector('.pages-comment-card.is-new textarea'));
    box.value = text;
    [...document.querySelectorAll('.pages-comment-card.is-new button')].find(b => b.textContent === 'Comment').click();
    await pause(300);
  };
  const badges = () => [...document.querySelectorAll('.pages-comment-card:not(.is-new)')].map(card => card.querySelector('.pages-comment-initials')?.textContent);
  const seen = {};
  const page = editor.querySelector('.pages-document-page') || editor;
  page.innerHTML = '<p id="one">First words</p><p id="two">Second words</p><p><a class="pages-ref" id="link" href="#pages-heading-x">Chapter</a></p><h1 id="pages-heading-x">Chapter</h1>';
  await openOptions('General options');
  await write('Name on comments and changes', 'Amara Okafor');
  await ok();
  await openOptions('General options');
  seen.offered = await write('Initials', '');
  await ok();
  await say('one', 'From the name');
  seen.fromName = badges();
  await openOptions('General options');
  await write('Initials', 'AKO');
  await ok();
  await say('two', 'With my own');
  seen.own = badges();
  seen.kept = [...editor.querySelectorAll('[data-pages-comment]')].map(s => JSON.parse(s.dataset.pagesComment).initials ?? null);
  let followed = 0;
  Element.prototype.scrollIntoView = function () { if (this.id === 'pages-heading-x') followed += 1; };
  const click = keys => {
    getSelection().collapse(document.getElementById('link').firstChild, 1);
    document.getElementById('link').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...keys }));
    const was = followed;
    followed = 0;
    return was;
  };
  seen.withKey = click({ ctrlKey: true });
  seen.without = click({});
  await openOptions('Advanced');
  (await soon('The switch', () => line('Hold Ctrl or Command to follow a link'))).querySelector('input').click();
  await ok();
  seen.turnedOff = click({});
  await openOptions('Print');
  (await soon('The order', () => line('Print pages in reverse order'))).querySelector('input').click();
  await ok();
  seen.reverse = JSON.parse(localStorage.getItem('brightdesk-pages-advanced')).reverse;
  return seen;
})()`;

async function work(window) {
  const contents = window.webContents;
  window.setContentSize(1400, 1000);
  await wait(1500);
  contents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
  contents.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
  await wait(300);
  const seen = await contents.executeJavaScript(steps, true);
  if (process.env.BRIGHTDESK_RIBBON_SHOT)
    fs.writeFileSync(path.join(process.env.BRIGHTDESK_RIBBON_SHOT, "initials.png"), (await contents.capturePage()).toPNG());
  fs.writeFileSync(resultFile, JSON.stringify(seen));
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
