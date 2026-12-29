// Types a wrong word in a small text box as a person would, right-clicks it, and writes down what the checker says.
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
  const facts = { language, events: [], menus: {} };
  const own = session.defaultSession;
  for (const name of ["initialized", "download-begin", "download-failure"])
    own.on(`spellcheck-dictionary-${name}`, (_e, code) =>
      facts.events.push(`${name} ${code}`),
    );
  own.webRequest.onBeforeRequest((d, answer) =>
    answer({ cancel: /^https?:/.test(d.url) }),
  );
  own.setSpellCheckerLanguages([language]);
  const window = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: { spellcheck: true },
  });
  const contents = window.webContents;
  let menu = null;
  contents.on("context-menu", (event, p) => {
    event.preventDefault();
    menu = [
      p.isEditable,
      p.misspelledWord,
      p.dictionarySuggestions.slice(0, 5),
    ];
  });
  const css =
    "style='display:block;margin:20px;width:600px;height:50px;font:30px sans-serif;padding:0;border:0'";
  await window.loadURL(
    `data:text/html,<body style='margin:0'><textarea id=a ${css}></textarea><input id=b ${css}><div id=c contenteditable ${css}></div>`,
  );
  contents.debugger.attach("1.3");
  const send = (m, p) => contents.debugger.sendCommand(m, p);
  await wait(2000);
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
    for (let i = 0; i < 8; i += 1) {
      menu = null;
      for (const type of ["mousePressed", "mouseReleased"])
        await send("Input.dispatchMouseEvent", {
          type,
          ...at,
          button: "right",
          clickCount: 1,
        });
      await wait(1000);
      if (menu?.[1]) break;
    }
    facts.menus[id] = menu;
  }
  if (facts.menus.a?.[1]) {
    await contents.executeJavaScript("a.focus()");
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", {
        type,
        x: 60,
        y: 38,
        button: "right",
        clickCount: 1,
      });
    await wait(1000);
    contents.replaceMisspelling("sentence");
    await wait(500);
    facts.replaced = await contents.executeJavaScript("a.value");
  }
  fs.writeFileSync(process.env.DIAG_ANSWER, JSON.stringify(facts));
  app.exit(0);
});
