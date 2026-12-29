"use strict";

// Loaded before Pages by tests/open-from-computer.e2e.test.js. The test leaves a question for the window
// in a file, and the answer is written beside it.

const { BrowserWindow, dialog } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const folder = process.env.BRIGHTDESK_ASK_FOLDER;
const question = path.join(folder, "question.json");
const answer = path.join(folder, "answer.json");

// A message would wait for a person.
dialog.showMessageBox = async () => ({ response: 1 });

async function reply() {
  const windows = BrowserWindow.getAllWindows();
  if (!windows.length || windows[0].webContents.isLoading()) return;
  if (!fs.existsSync(question)) return;
  const { id, script } = JSON.parse(fs.readFileSync(question, "utf8"));
  fs.rmSync(question);
  let value;
  let problem;
  try {
    value = await windows[0].webContents.executeJavaScript(
      `(async () => { ${script} })()`,
    );
  } catch (error) {
    problem = String(error?.message || error);
  }
  const text = JSON.stringify({ id, value, problem, windows: windows.length });
  fs.writeFileSync(`${answer}.new`, text);
  fs.renameSync(`${answer}.new`, answer);
}

if (process.env.BRIGHTDESK_DIAG_NOSPELL) {
  const { app } = require("electron");
  app.on("browser-window-created", (_event, window) => {
    window.webContents.session.setSpellCheckerEnabled(false);
    console.log("DIAG spelling off");
  });
}

let busy = false;
setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    await reply();
  } finally {
    busy = false;
  }
}, 100);
