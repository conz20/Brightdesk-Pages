// Runs Brightdesk Pages and chooses a font and size with nothing selected, then types, as Word allows.
// Started by tests/pages-format-at-cursor.e2e.test.js; it writes what it saw to BRIGHTDESK_CURSOR_RESULT.
"use strict";

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_CURSOR_PROFILE;
const resultFile = process.env.BRIGHTDESK_CURSOR_RESULT;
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

// What the document and the font boxes show, read inside the window.
const LOOK = `(() => {
  const boxes = [...document.querySelectorAll('.bd-font-menu [role=combobox]')].map(box => box.value);
  const saved = serializePagesDocument();
  return { boxes, saved, reopened: safeHtml(saved), text: editor.innerText.replace(/\\s+/g, ' ').trim(), status: $('save-status')?.textContent || '' };
})()`;

async function work(window) {
  const contents = window.webContents;
  const notes = [];
  contents.on("console-message", (event) => notes.push(String(event.message).slice(0, 300)));
  const began = Date.now();
  const run = (code) =>
    contents.executeJavaScript(code, true).catch(async (error) => {
      const page = await contents.executeJavaScript(`JSON.stringify({ ready: document.readyState, visible: document.visibilityState, focus: document.hasFocus(), editor: typeof editor, boxes: document.querySelectorAll('.bd-font-menu').length, home: document.querySelector('[aria-current="page"][data-page]')?.dataset.page, blank: [...document.querySelectorAll('button')].filter(b => b.textContent.includes('Blank document')).map(b => b.checkVisibility()), paragraph: editor.querySelector('.pages-document-page p')?.outerHTML.slice(0, 200) })`).catch(String);
      throw new Error(`DIAG after ${Date.now() - began} ms: ${error.message}\nscript: ${code.slice(0, 250)}\npage: ${page}\nconsole: ${notes.slice(-8).join(" | ")}`);
    });
  contents.debugger.attach("1.3");
  const send = (method, params) =>
    contents.debugger.sendCommand(method, params);
  const centre = (selector) =>
    run(
      `(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; })()`,
    );
  const click = async (selector) => {
    const at = await centre(selector);
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", {
        type,
        ...at,
        button: "left",
        clickCount: 1,
      });
    await wait(300);
  };
  const press = async (key, code) => {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        key,
        code: key,
        windowsVirtualKeyCode: code,
        ...(key === "Enter" && type === "keyDown" ? { text: "\r" } : {}),
      });
    await wait(150);
  };
  // Real key presses, so the document sees ordinary typing.
  const typeKeys = async (text) => {
    for (const ch of text)
      for (const type of ["keyDown", "keyUp"])
        await send("Input.dispatchKeyEvent", {
          type,
          key: ch,
          ...(type === "keyDown" ? { text: ch } : {}),
        });
    await wait(400);
  };
  // Choose from a font box the way a person does: type in it, then pick from the list.
  const choose = async (kind, value) => {
    const box = `.bd-font-menu[data-kind=${kind}] [role=combobox]`;
    // The font boxes are added after the window has loaded, which takes longer on a slow computer.
    const end = Date.now() + 30000;
    while (!(await run(`Boolean(document.querySelector(${JSON.stringify(box)}))`))) {
      if (Date.now() > end) throw new Error(`The ${kind} box did not appear in 30 seconds`);
      await wait(50);
    }
    await click(box);
    await run(`document.querySelector(${JSON.stringify(box)}).select(); 1`);
    await send("Input.insertText", { text: value });
    await wait(800);
    if (kind === "font") {
      // Click the row with exactly this name: the list also offers fonts whose names start the same way.
      const at = await run(`(() => {
        const row = [...document.querySelectorAll(':popover-open .bd-list-row')].find(r => r.querySelector('.bd-list-name')?.textContent === ${JSON.stringify(value)});
        if (!row) return null;
        const box = row.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      })()`);
      if (!at) throw new Error(`${value} is not in the font list`);
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    } else await press("Enter", 13);
    await wait(600);
  };

  window.setContentSize(1400, 1000);
  await wait(1500);
  await run(`window.confirm = () => true;
    ([...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.includes('Blank document')) || { click: () => showPagesDocument(clone(defaults.pages)) }).click();
    1`);
  await wait(1500);
  await run("editor.focus(); 1");
  const result = {};
  await typeKeys("Plain ");
  result.start = await run(LOOK);
  await choose("font", "Roboto");
  result.chosen = await run(LOOK);
  await typeKeys("Hello");
  result.typed = await run(LOOK);
  await choose("size", "24");
  result.sized = await run(LOOK);
  await typeKeys(" Big");
  result.big = await run(LOOK);
  // Choose a font, then move the cursor into the plain words before typing: nothing is left waiting.
  await choose("font", "Open Sans");
  await run(
    "(() => { const text = editor.querySelector('.pages-document-page p').firstChild; editor.focus(); getSelection().collapse(text, 2); return 1; })()",
  );
  await wait(400);
  result.moved = await run(LOOK);
  await typeKeys("x");
  result.elsewhere = await run(LOOK);
  // Choose a font, step away and back with the arrow keys, then type: nothing is waiting any more.
  const toEnd = "(() => { editor.focus(); const p = editor.querySelector('.pages-document-page p'); getSelection().selectAllChildren(p); getSelection().collapseToEnd(); return 1; })()";
  await run(toEnd);
  await wait(300);
  // First, at the end of the words with nothing moved, the chosen font is used.
  await choose("font", "Open Sans");
  await typeKeys("KK");
  result.kept = await run(LOOK);
  await choose("font", "IBM Plex Sans");
  // Away into the plain words and back to exactly the same spot, as a click there would do.
  await run("(() => { const sel = getSelection(); window.__spot = [sel.anchorNode, sel.anchorOffset]; sel.collapse(editor.querySelector('.pages-document-page p').firstChild, 1); return 1; })()");
  await wait(300);
  await run("getSelection().collapse(...window.__spot); 1");
  await wait(300);
  await typeKeys("ZZ");
  result.stepped = await run(LOOK);
  // Words from an input method, as used for Japanese, take the chosen font once they are committed.
  await choose("font", "IBM Plex Sans");
  await send("Input.imeSetComposition", { text: "に", selectionStart: 1, selectionEnd: 1 });
  await wait(200);
  await send("Input.imeSetComposition", { text: "日本", selectionStart: 2, selectionEnd: 2 });
  await wait(200);
  await send("Input.insertText", { text: "日本" });
  await wait(500);
  result.composed = await run(LOOK);
  // Choose a font, then turn on bold before typing: the words are in both, as in Word.
  await choose("font", "Roboto");
  await run("document.execCommand('bold'); 1");
  await typeKeys("QQ");
  result.bolded = await run(LOOK);
  await run("document.execCommand('bold'); 1");

  // With Track Changes on, typing stays tracked: a font chosen with nothing selected does not take it over.
  await run(toEnd);
  await run("setPagesTracking(true); 1");
  await wait(300);
  await run(toEnd);
  await choose("font", "IBM Plex Sans");
  await typeKeys("TT");
  result.tracked = await run(LOOK);
  await run("setPagesTracking(false); 1");
  await wait(300);

  // Undo takes the typing back out.
  await run(
    "editor.focus(); document.execCommand('undo'); document.execCommand('undo'); 1",
  );
  await wait(400);
  result.undone = await run(LOOK);
  contents.debugger.detach();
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
