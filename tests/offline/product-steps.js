"use strict";

// Brightdesk Pages' own steps for the shared offline acceptance recorder (./network-recorder.js).
// Each step is page code run inside the Pages window.

module.exports = {
  // Opening and saving Word and other files.
  phases: { "word-files": require("./word-file-steps") },
  // Where Pages keeps documents on this device.
  storageKey: "brightdesk-docs-v3",
  // The page you type into. Pages opens a blank document, so there is nothing to start first.
  editorId: "editor",
  startNewWork: "",
  // Uses Find in the navigation pane and returns how many matches it reports.
  search: (word) => `
    // Pages shows the saved document at the end of its start-up, and Find looks once, when the words are
    // typed. So wait for the document to be on the page before typing, as a person would.
    const page = document.getElementById('editor');
    for (let waited = 0; waited < 20000 && !page.textContent.includes(${JSON.stringify(word)}); waited += 200) await wait(200);
    const box = document.getElementById('pages-find-query');
    box.value = ${JSON.stringify(word)};
    box.dispatchEvent(new Event('input', { bubbles: true }));
    // A slow computer can take longer than a moment to answer, so wait up to 6 seconds for a count.
    let count = 0;
    for (let waited = 0; waited < 6000 && count === 0; waited += 200) {
      await wait(200);
      const status = document.getElementById('pages-find-status').textContent || '';
      const found = status.match(/(\\d+) match/);
      count = found ? Number(found[1]) : 0;
    }
    return count;`,
};
