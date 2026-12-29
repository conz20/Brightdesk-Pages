'use strict';

// Runs in its own process, because a very long paragraph can take many seconds to check. Nothing is kept.
const { checkGrammar, checkWords } = require('./words-service');

process.parentPort.on('message', async ({ data }) => {
  try {
    const problems = data.words ? await checkWords(data.words, data.locale) : await checkGrammar(data.paragraphs, data.locale);
    process.parentPort.postMessage({ id: data.id, problems });
  } catch (error) {
    process.parentPort.postMessage({ id: data.id, error: String(error?.message || error) });
  }
});
