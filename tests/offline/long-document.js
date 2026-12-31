"use strict";

// Loaded into the real Brightdesk Pages before it starts (electron -r). It opens a long document
// and counts how often the window is laid out.
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
const steps = require("./product-steps");

const COUNT = 900;
const result = { count: COUNT };
app.commandLine.appendSwitch("proxy-server", "127.0.0.1:9");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${what}.`);
}
const showing = (file) =>
  BrowserWindow.getAllWindows().find(
    (w) =>
      !w.isDestroyed() &&
      !w.webContents.isLoading() &&
      w.webContents.getURL().endsWith(file),
  );
const run = (win, code) =>
  win.webContents.executeJavaScript(
    `(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); ${code} })()`,
    true,
  );
const ready = `for (let i = 0; i < 100 && !document.getElementById('${steps.editorId}'); i += 1) await wait(200);`;
async function openLongDocument() {
  const terms = await until(() => showing("terms.html"), "the agreement");
  await run(
    terms,
    `
    for (const e of document.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight) { e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event('scroll')); }
    const tick = document.querySelector('input[type=checkbox]'); if (tick && !tick.checked) tick.click();
    await wait(300); setTimeout(() => document.getElementById('accept').click(), 100);`,
  );
  const product = await until(() => showing("index.html"), "the window");
  await run(product, `${ready} await wait(1500);`);
  const { debugger: page } = product.webContents;
  page.attach("1.3");
  await page.sendCommand("Performance.enable");
  const layouts = async () =>
    (await page.sendCommand("Performance.getMetrics")).metrics.find(
      ({ name }) => name === "LayoutCount",
    ).value;
  const before = await layouts();
  // Opened the way a file is, with paragraphs that fill about a hundred pages.
  result.pages = await run(
    product,
    `
    const words = 'The quick brown fox jumps over the lazy dog while the council reviews the annual plan. '.repeat(4);
    const html = Array.from({ length: ${COUNT} }, (_, n) => '<p>' + n + ' ' + words + '</p>').join('');
    await openFile(async () => ({ kind: 'pages', title: 'Long', html }));
    return document.querySelectorAll('.pages-document-page').length;`,
  );
  result.layouts = (await layouts()) - before;
  result.kept = await run(
    product,
    `return [...document.querySelectorAll('.pages-document-page p')].filter((line, n) => line.textContent.startsWith(n + ' ')).length;`,
  );
}

app.whenReady().then(async () => {
  try {
    await openLongDocument();
  } catch (error) {
    result.error = String(error?.stack || error);
  }
  fs.writeFileSync(
    process.env.BRIGHTDESK_MANY_RESULT,
    JSON.stringify(result, null, 2),
  );
  app.exit(0);
});
