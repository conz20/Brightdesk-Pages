'use strict';

// Runs in its own process, because a very long paragraph can take many seconds to check. Nothing is kept.
const { checkGrammar } = require('./words-service');

process.parentPort.on('message', async ({ data }) => {
  try {
    process.parentPort.postMessage({ id: data.id, problems: await checkGrammar(data.paragraphs, data.locale) });
  } catch (error) {
    process.parentPort.postMessage({ id: data.id, error: String(error?.message || error) });
  }
});
