"use strict";

// Opening and saving files in the real Pages window with the network turned off.
// Only the system's own file windows are answered for the customer, because a test cannot click them.
// Everything else goes through the product's own buttons and code.

const fs = require("node:fs");
const path = require("node:path");
const { dialog } = require("electron");

const OTHER_FORMATS = ["odt", "rtf", "tex", "md", "txt"];

module.exports = async function wordFiles(
  result,
  { until, windowShowing, run, ready, text },
) {
  const folder = process.env.BRIGHTDESK_OFFLINE_FILES;
  const marker = process.env.BRIGHTDESK_OFFLINE_MARKER;
  const at = (name) => path.join(folder, name);
  const product = await until(
    () => windowShowing("index.html"),
    "the product window",
  );

  let answer = "";
  result.questions = [];
  dialog.showOpenDialog = async () => ({
    canceled: false,
    filePaths: [answer],
  });
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: answer });
  dialog.showMessageBox = async (owner, options) => {
    result.questions.push((options || owner).message);
    return { response: 1 };
  };

  // Browser questions would stop the test, so they are answered and written down.
  await run(
    product,
    `${ready}
    window.offlineAlerts = [];
    window.alert = message => { window.offlineAlerts.push(String(message)); };
    window.confirm = () => true;`,
  );
  const alerts = () => run(product, "return window.offlineAlerts;");
  const shows = (words) =>
    run(
      product,
      `return document.getElementById('editor').textContent.includes(${text(words)});`,
    );
  const click = (id) =>
    run(product, `document.getElementById(${text(id)}).click();`);
  const failOnAlert = async () => {
    const said = await alerts();
    if (said.length) throw new Error(`Pages said: ${said.join(" / ")}`);
  };
  const open = async (name, expected) => {
    answer = at(name);
    await click("open-button");
    await until(async () => {
      await failOnAlert();
      return shows(expected);
    }, `${name} to open`);
  };
  const save = async (name, start) => {
    answer = at(name);
    await start();
    await until(async () => {
      await failOnAlert();
      return fs.existsSync(answer) && fs.statSync(answer).size > 0;
    }, `${name} to be saved`);
  };
  const look = () =>
    run(
      product,
      `
      const editor = document.getElementById('editor');
      const bold = [...editor.querySelectorAll('*')].some(e => e.children.length === 0 &&
        e.textContent.includes('Important') && Number(getComputedStyle(e).fontWeight) >= 600);
      return { heading: editor.querySelector('h1')?.textContent.trim() || '', bold,
        cells: [...editor.querySelectorAll('td, th')].map(cell => cell.textContent.trim()) };`,
    );

  // A Word document opens, keeps its look, and is changed.
  await open("from-word.docx", `${marker}-word`);
  result.opened = await look();
  const edited = await run(
    product,
    `
    const editor = document.getElementById('editor');
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let node = null;
    while ((node = walker.nextNode()) && !node.data.includes(${text(`${marker}-word`)}));
    if (!node) return false;
    node.data = node.data + ' and changed offline';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(1500);
    return true;`,
  );
  if (!edited) throw new Error("The opened words could not be changed.");

  // It is saved as a Word document, then as each other format.
  await save("saved.docx", () => click("export-button"));
  for (const format of OTHER_FORMATS)
    await save(`saved.${format}`, () =>
      run(product, `await exportPagesAs(${text(format)});`),
    );
  await save("saved.bdesk", () => click("save-project"));

  // Changing which letters are bold is more than changing words, so saving to Word has to ask.
  const asked = result.questions.length;
  const moved = await run(
    product,
    `
    const editor = document.getElementById('editor');
    const bold = [...editor.querySelectorAll('strong, b')].find(e => e.textContent.includes('Important'));
    const next = bold?.nextSibling;
    if (next?.nodeType !== Node.TEXT_NODE) return false;
    const words = bold.textContent;
    bold.textContent = words.slice(0, -1);
    next.data = words.slice(-1) + next.data;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(1500);
    return true;`,
  );
  if (!moved) throw new Error("The bold words could not be changed.");
  await save("look-changed.docx", () => click("export-button"));
  result.questionsForNewLook = result.questions.splice(asked).length;

  // A damaged file is refused, and the open work stays as it was.
  answer = at("damaged.docx");
  await click("open-button");
  result.damagedAnswer = await until(
    async () => (await alerts())[0],
    "an answer about the damaged file",
  );
  result.workKeptAfterDamaged = await shows("and changed offline");
  await run(product, "window.offlineAlerts = [];");

  // Both saved files open again. Other words are typed first, so old work cannot pass for the file.
  result.reopened = {};
  for (const name of ["saved.docx", "saved.bdesk"]) {
    await run(
      product,
      `
      const editor = document.getElementById('editor');
      editor.innerHTML = '<p>Something else</p>';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(1000);`,
    );
    if (await shows(marker)) throw new Error("The old words were still open.");
    await open(name, `${marker}-word and changed offline`);
    result.reopened[name] = await look();
  }

  // Someone can type the moment a Word document appears, before Pages has finished looking at it.
  // Those words have to be in the saved Word file.
  result.typedAtOnce = {};
  for (const name of ["from-word.docx", "plain.docx"]) {
    await run(
      product,
      `
      const editor = document.getElementById('editor');
      editor.innerHTML = '<p>Something else</p>';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(1000);
      window.offlineTyped = false;
      const watcher = new MutationObserver(() => {
        const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
        let node = null;
        while ((node = walker.nextNode()) && !node.data.includes(${text(`${marker}-word`)}));
        if (!node) return;
        watcher.disconnect();
        node.data = node.data + ' typed at once';
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        window.offlineTyped = true;
      });
      watcher.observe(editor, { childList: true, subtree: true });`,
    );
    await open(name, `${marker}-word typed at once`);
    if (!(await run(product, "await wait(3000); return window.offlineTyped;")))
      throw new Error(`Nothing was typed into ${name}.`);
    const saved = `at-once-${name}`;
    await save(saved, () => click("export-button"));
    await run(
      product,
      `
      const editor = document.getElementById('editor');
      editor.innerHTML = '<p>Something else</p>';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(1000);`,
    );
    await open(saved, `${marker}-word`);
    result.typedAtOnce[name] = await shows(`${marker}-word typed at once`);
  }

  // Without such typing, a plain letter is matched to its Word file paragraph by paragraph.
  await open("plain.docx", `${marker}-word`);
  result.plainMatched = await until(
    () =>
      run(
        product,
        "return Boolean(state.docs.pages.docxSourceFingerprint && state.docs.pages.docxSourceLayoutFingerprint);",
      ),
    "the plain letter to be matched to its Word file",
  );
};
