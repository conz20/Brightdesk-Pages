"use strict";

// Runs the real Pages window and takes each Word file through opening, saving and opening again.
// Started by scripts/check-word-files.js, which passes the work in a file. One line is written for
// every finished file, so the files after one that stops Pages can still be checked.

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { differences } = require("./compare");
const { readContents, missingAfterOpening } = require("./contents");

const root = path.join(__dirname, "..", "..");
const job = JSON.parse(
  fs.readFileSync(process.env.BRIGHTDESK_WORD_FILES_JOB, "utf8"),
);
const MARK = "Brightdeskcheck";

app.setPath("userData", job.profile);
app.setAppPath(root);
const terms = fs.readFileSync(
  path.join(root, "TERMS_AND_CONDITIONS.txt"),
  "utf8",
);
fs.writeFileSync(
  path.join(job.profile, "terms-acceptance.json"),
  JSON.stringify({
    accepted: true,
    termsSha256: crypto.createHash("sha256").update(terms).digest("hex"),
  }),
);

// Only the computer's own file windows and questions are answered, because nobody is there to click.
let answer = "";
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [answer] });
dialog.showSaveDialog = async () => ({ canceled: false, filePath: answer });
dialog.showMessageBox = async () => ({ response: 1 });

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

// What the document holds, read from what Pages would keep.
const LOOK = `(() => {
  const html = serializePagesDocument();
  const holder = document.createElement('template');
  holder.innerHTML = html;
  const all = selector => [...holder.content.querySelectorAll(selector)];
  const letters = selector => all(selector)
    .filter(element => !element.parentElement?.closest(selector))
    .reduce((total, element) => total + element.textContent.replace(/\\s+/g, '').length, 0);
  return {
    words: window.BrightdeskPagesDocxText.pieces(html).map(piece => piece.join('')),
    headings: all('h1, h2, h3, h4, h5, h6').length,
    listItems: all('li').length,
    cells: all('td, th').length,
    pictures: all('img').length,
    links: all('a[href]').length,
    notes: all('.pages-footnote').length,
    comments: [...new Set(all('[data-pages-comment]').map(mark => mark.getAttribute('data-pages-comment')))]
      .reduce((total, words) => total + 1 + JSON.parse(words).replies.length, 0),
    bold: letters('b, strong'),
    italic: letters('i, em'),
    underline: letters('u'),
    struck: letters('s, strike, del'),
  };
})()`;

const ADD_WORD = `(() => {
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.data.trim() && node.parentElement.closest('p, li, td, th, h1, h2, h3, h4, h5, h6')
      && !node.parentElement.closest('[contenteditable=false], .pages-footnote')) break;
  }
  if (!node) return false;
  node.data = node.data.replace(/(\\S)(\\s*)$/, '$1${MARK}$2');
  editor.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`;

async function work(window) {
  const run = (code) => window.webContents.executeJavaScript(code, true);
  const said = () => run("window.wordFileAlerts.splice(0).join(' / ')");
  await run(
    `window.wordFileAlerts = [];
     window.alert = message => { window.wordFileAlerts.push(String(message)); };
     window.confirm = () => true; 1`,
  );
  const end = Date.now() + 30000;
  while (
    !(await run(
      "typeof openFile === 'function' && Boolean(window.BrightdeskPagesDocxText && window.BrightdeskPagesRichText)",
    ))
  ) {
    if (Date.now() > end) throw new Error("Pages did not become ready.");
    await wait(100);
  }

  const open = async (file) => {
    answer = file;
    const opened = await run("openFile()");
    const message = await said();
    if (!opened) throw new Error(message || "Pages did not open the file.");
    await wait(150);
    return run(LOOK);
  };
  const save = async (file, code) => {
    fs.rmSync(file, { force: true });
    answer = file;
    await run(code);
    const message = await said();
    if (message) throw new Error(message);
    if (!fs.existsSync(file)) throw new Error("No Word file was saved.");
    return run("document.getElementById('save-status')?.textContent || ''");
  };

  async function check(file) {
    const result = { name: file.name };
    let before;
    try {
      before = await open(file.path);
    } catch (error) {
      return { ...result, refused: error.message };
    }
    result.opened = before;
    result.opening = { differences: missingAfterOpening(await readContents(fs.readFileSync(file.path)), before) };
    const saved = path.join(job.folder, "saved.docx");
    try {
      await save(saved, "exportCurrent()");
      result.untouched = {
        sameBytes: fs.readFileSync(saved).equals(fs.readFileSync(file.path)),
        differences: differences(before, await open(saved)),
      };

      await open(file.path);
      if (await run(ADD_WORD)) {
        await wait(150);
        const expected = await run(LOOK);
        const status = await save(saved, "exportCurrent()");
        result.edited = {
          originalKept: /other Word content preserved/.test(status),
          differences: differences(expected, await open(saved)),
        };
      }

      await open(file.path);
      // Without its link to the original file, the document is written anew, as after a larger change.
      await save(
        saved,
        `(() => {
          for (const name of ['docxSourceId', 'docxSourceFingerprint', 'docxSourceLayoutFingerprint'])
            delete state.docs.pages[name];
          return exportCurrent();
        })()`,
      );
      result.rewritten = {
        differences: differences(before, await open(saved)),
      };
    } catch (error) {
      result.problem = error.message;
    }
    return result;
  }

  for (const file of job.files) {
    fs.writeFileSync(job.current, file.name);
    const result = await check(file);
    fs.appendFileSync(job.results, `${JSON.stringify(result)}\n`);
  }
  fs.writeFileSync(job.current, "");
}

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () =>
    work(window).then(
      () => app.exit(0),
      (error) => {
        console.error(error);
        app.exit(1);
      },
    ),
  );
});
require(path.join(root, "src", "main.js"));
