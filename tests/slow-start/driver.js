// Runs Brightdesk Pages with a computer that is slow to list its fonts, and types before that list is ready.
// Started by tests/pages-slow-start.e2e.test.js; it writes what it saw to BRIGHTDESK_SLOW_START_RESULT.
"use strict";

const { app, dialog, ipcMain } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_SLOW_START_PROFILE;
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

// The list of fonts is held back until the test lets it go.
let letFontsGo;
const fontsMayGo = new Promise((resolve) => {
  letFontsGo = resolve;
});
let fontListsWaiting = 0;
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (channel, answer) =>
  handle(channel, async (event, ...values) => {
    if (channel === "brightdesk-fonts:getLibrary") {
      fontListsWaiting += 1;
      await fontsMayGo;
    }
    return answer(event, ...values);
  });

async function work(window) {
  const contents = window.webContents;
  const run = (code) => contents.executeJavaScript(code, true);
  contents.debugger.attach("1.3");
  const send = (method, values) =>
    contents.debugger.sendCommand(method, values);
  const until = async (check, what) => {
    const end = Date.now() + 30000;
    while (!(await check())) {
      if (Date.now() > end)
        throw new Error(`${what} did not happen in 30 seconds`);
      await wait(100);
    }
  };
  const press = async (key, more = {}) => {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        key,
        ...(type === "keyDown" ? more : {}),
      });
  };
  const typeKeys = async (text) => {
    for (const key of text) await press(key, { text: key });
  };
  const words = () => run("editor.innerText.trim()");

  await until(() => fontListsWaiting > 0, "Asking for the fonts");
  if (waitingFile) {
    // A file opened from the computer is shown while the list of fonts is still held back.
    const isOpen = () => run(`JSON.stringify(state.docs.pages).includes("Waiting words")`);
    const end = Date.now() + 15000;
    while (!(await isOpen()) && Date.now() < end) await wait(100);
    const openedBeforeFonts = await isOpen();
    letFontsGo();
    await until(() => run("state.fontFamilies.length > 0"), "Reading the fonts");
    await wait(1500);
    return { openedBeforeFonts, stillOpen: await isOpen() };
  }
  await wait(1500);
  // The window opens on Home. Esc goes straight to the work.
  const home = `[...document.querySelectorAll('[data-page="home"][aria-current="page"]')].some(item => item.getClientRects().length > 0)`;
  await until(async () => {
    if (!(await run(home))) return true;
    await press("Escape", { code: "Escape", windowsVirtualKeyCode: 27 });
    return false;
  }, "Closing Home");

  const result = {};
  await run("editor.focus(); 1");
  // All at once, as dictation and input methods put words in, and then key by key.
  await send("Input.insertText", { text: "Early " });
  await typeKeys("wor");
  await wait(300);
  result.whileFontsWait = await words();

  // The page that is on screen now. Drawing it again would close an open font list and forget a picked font.
  await run("window.pageBeforeFonts = editor.firstElementChild; 1");
  letFontsGo();
  await until(() => run("state.fontFamilies.length > 0"), "Reading the fonts");
  await wait(1500);
  await typeKeys("ds");
  await wait(500);
  result.afterFonts = await words();
  result.samePage = await run("Boolean(window.pageBeforeFonts?.isConnected)");
  result.menu = await run('state.displayLanguage');
  result.saved = await run("state.docs.pages.html");
  contents.debugger.detach();
  return result;
}

// Windows and Linux start the program with the name of a file that was double-clicked.
const waitingFile = process.env.BRIGHTDESK_SLOW_START_FILE;
if (waitingFile) process.argv.push(waitingFile);

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () =>
    work(window)
      .catch((error) => ({ error: String(error?.stack || error) }))
      .then((result) =>
        fs.writeFileSync(
          process.env.BRIGHTDESK_SLOW_START_RESULT,
          JSON.stringify(result),
        ),
      )
      .finally(() => app.exit(0)),
  );
});
// A computer set to another language than Brightdesk's own, so the menus change while the product starts.
const language = process.env.BRIGHTDESK_SLOW_START_LANGUAGE;
if (language) {
  app.getPreferredSystemLanguages = () => [language];
  app.getSystemLocale = () => language;
  app.getLocaleCountryCode = () => language.split("-")[1];
}
require(path.join(root, "src", "main.js"));
