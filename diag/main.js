// What the spelling checker of macOS answers in Electron: by itself, for typed words, and with the program in front or not.
const { app, BrowserWindow, session } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const home = fs.mkdtempSync(path.join(os.tmpdir(), "diag-"));
app.setPath("userData", home);
const preload = path.join(home, "preload.js");
fs.writeFileSync(
  preload,
  "const {contextBridge,webFrame}=require('electron');contextBridge.exposeInMainWorld('ask',{wrong:w=>webFrame.isWordMisspelled(w),fixes:w=>webFrame.getWordSuggestions(w)});",
);
app.whenReady().then(async () => {
  const facts = {
    languages: app.getPreferredSystemLanguages(),
    enabled: session.defaultSession.isSpellCheckerEnabled(),
    rounds: [],
  };
  try {
    if (process.env.DIAG_STEAL) app.focus({ steal: true });
    const window = new BrowserWindow({
      width: 800,
      height: 600,
      webPreferences: { spellcheck: true, preload },
    });
    const contents = window.webContents;
    let menu = null;
    contents.on("context-menu", (event, p) => {
      event.preventDefault();
      menu = [
        p.isEditable,
        p.spellcheckEnabled,
        p.selectionText,
        p.misspelledWord,
        p.dictionarySuggestions.slice(0, 5),
      ];
    });
    const css =
      "style='display:block;margin:20px;width:600px;height:50px;font:30px sans-serif;padding:0;border:0'";
    await window.loadURL(
      `data:text/html,<body style='margin:0'><textarea id=a ${css}></textarea><input id=b ${css}><div id=c contenteditable ${css}></div>`,
    );
    if (process.env.DIAG_STEAL) {
      window.show();
      window.focus();
      app.focus({ steal: true });
    }
    await wait(2000);
    facts.focused = window.isFocused();
    facts.version = process.versions.electron;
    if (process.env.DIAG_TOGGLE) {
      session.defaultSession.setSpellCheckerEnabled(false);
      await wait(1000);
      session.defaultSession.setSpellCheckerEnabled(true);
      await wait(1000);
    }
    facts.wake = [];
    for (let i = 0; i < 10; i += 1) {
      const wrong = await contents.executeJavaScript("ask.wrong('sentense')");
      facts.wake.push(wrong);
      if (wrong) break;
      await wait(2000);
    }
    facts.sync = await contents
      .executeJavaScript(
        "['sentense','sentence','colour'].map(w=>[w,ask.wrong(w),ask.fixes(w)])",
      )
      .catch(String);
    contents.debugger.attach("1.3");
    const send = (m, p) => contents.debugger.sendCommand(m, p);
    for (const id of ["a", "b", "c"]) {
      const at = JSON.parse(
        await contents.executeJavaScript(
          `${id}.focus(); JSON.stringify({ x: ${id}.getBoundingClientRect().x + 40, y: ${id}.getBoundingClientRect().y + 18 })`,
        ),
      );
      for (const ch of "sentense here ") {
        await send("Input.dispatchKeyEvent", {
          type: "keyDown",
          key: ch,
          text: ch,
        });
        await send("Input.dispatchKeyEvent", { type: "keyUp", key: ch });
        await wait(30);
      }
      for (let i = 0; i < 5; i += 1) {
        menu = null;
        for (const type of ["mousePressed", "mouseReleased"])
          await send("Input.dispatchMouseEvent", {
            type,
            ...at,
            button: "right",
            clickCount: 1,
          });
        await wait(1200);
        if (menu?.[3]) break;
      }
      facts.rounds.push([id, menu]);
    }
  } catch (error) {
    facts.error = String(error);
  }
  fs.writeFileSync(process.env.DIAG_ANSWER, JSON.stringify(facts));
  app.exit(0);
});
