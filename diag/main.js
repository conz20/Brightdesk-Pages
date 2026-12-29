// What the spelling checker of Electron answers on this computer. Prints one line of facts.
const { app, BrowserWindow, session } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const language = process.env.DIAG_LANGUAGE;
app.setPath(
  "userData",
  fs.mkdtempSync(path.join(require("node:os").tmpdir(), "diag-")),
);
const folder = path.join(app.getPath("userData"), "Dictionaries");
fs.mkdirSync(folder, { recursive: true });
for (const name of fs
  .readdirSync(process.env.DIAG_LISTS)
  .filter((n) => n.endsWith(".bdic")))
  fs.copyFileSync(
    path.join(process.env.DIAG_LISTS, name),
    path.join(folder, name),
  );
app.whenReady().then(async () => {
  const facts = {
    language,
    switches: process.argv.slice(2),
    events: [],
    asked: [],
  };
  const own = session.defaultSession;
  for (const name of [
    "initialized",
    "download-begin",
    "download-success",
    "download-failure",
  ])
    own.on(`spellcheck-dictionary-${name}`, (_e, code) =>
      facts.events.push(`${name} ${code}`),
    );
  own.webRequest.onBeforeRequest((d, answer) => {
    if (/^https?:/.test(d.url)) facts.asked.push(d.url);
    answer({ cancel: /^https?:/.test(d.url) });
  });
  own.setSpellCheckerLanguages([language]);
  const window = new BrowserWindow({
    webPreferences: {
      spellcheck: true,
      contextIsolation: false,
      nodeIntegration: true,
      sandbox: false,
    },
  });
  const contents = window.webContents;
  contents.on(
    "context-menu",
    (_e, p) => (facts.menu = [p.misspelledWord, p.dictionarySuggestions]),
  );
  await window.loadURL(
    "data:text/html,<div id=e contenteditable style='font:30px sans-serif'></div>",
  );
  await contents.executeJavaScript("e.focus()");
  window.focus();
  for (const ch of "sentense here ")
    contents.sendInputEvent({ type: "char", keyCode: ch });
  await wait(8000);
  facts.text = await contents.executeJavaScript("e.innerText");
  for (const type of ["mouseDown", "mouseUp"])
    contents.sendInputEvent({
      type,
      x: 40,
      y: 25,
      button: "right",
      clickCount: 1,
    });
  await wait(1500);
  facts.words = await contents.executeJavaScript(
    "(() => { const f = require('electron').webFrame; return ['sentense','sentence','colour','zxqvkjw'].map(w => [w, f.isWordMisspelled(w), f.getWordSuggestions(w)]); })()",
  );
  fs.writeFileSync(process.env.DIAG_ANSWER, JSON.stringify(facts));
  app.exit(0);
});
