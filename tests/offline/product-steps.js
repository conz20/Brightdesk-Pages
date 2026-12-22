"use strict";

// Brightdesk Pages' own steps for the shared offline acceptance recorder (./network-recorder.js).
// Each step is page code run inside the Pages window.

module.exports = {
  // Where Pages keeps documents on this device.
  storageKey: "brightdesk-docs-v3",
  // The page you type into. Pages opens a blank document, so there is nothing to start first.
  editorId: "editor",
  startNewWork: "",
  // Uses Find in the navigation pane and returns how many matches it reports.
  search: (word) => `
    const box = document.getElementById('pages-find-query');
    box.value = ${JSON.stringify(word)};
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(800);
    const status = document.getElementById('pages-find-status').textContent || '';
    const found = status.match(/(\\d+) match/);
    return found ? Number(found[1]) : 0;`,
};
