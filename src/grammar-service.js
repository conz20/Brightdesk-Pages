'use strict';

const path = require('node:path');

// Checking grammar inside the main process would stop Pages from answering until it is done. A second copy of
// Pages closes one that does not answer, so work could be lost. fork starts the process that does the checking.
function createGrammarService({ fork }) {
  let worker = null;
  let nextId = 1;
  const waiting = new Map();

  function start() {
    const started = fork(path.join(__dirname, 'grammar-worker.js'));
    started.on('message', ({ id, problems, error }) => {
      const request = waiting.get(id);
      waiting.delete(id);
      if (error) request?.reject(new Error(error));
      else request?.resolve(problems);
    });
    // The next check starts it again.
    started.on('exit', () => {
      worker = null;
      waiting.forEach(({ reject }) => reject(new Error('The grammar check stopped.')));
      waiting.clear();
    });
    return started;
  }

  const ask = question =>
    new Promise((resolve, reject) => {
      worker ||= start();
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, ...question });
    });

  return {
    check: (paragraphs, locale) => ask({ paragraphs, locale }),
    checkWords: (words, locale) => ask({ words, locale })
  };
}

module.exports = { createGrammarService };
