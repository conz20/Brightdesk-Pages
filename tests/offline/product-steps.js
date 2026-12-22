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
    // Find counts when you type in it, so the document has to be on the screen first, as it is for a person.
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
