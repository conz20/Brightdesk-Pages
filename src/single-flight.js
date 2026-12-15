'use strict';

function createSingleFlight(message = 'An operation is already in progress.') {
  if (typeof message !== 'string' || !message.trim()) {
    throw new TypeError('A single-flight rejection message is required.');
  }

  let active = false;
  return async function runSingleFlight(operation) {
    if (typeof operation !== 'function') {
      throw new TypeError('A single-flight operation must be a function.');
    }
    if (active) throw new Error(message);

    active = true;
    try {
      return await operation();
    } finally {
      active = false;
    }
  };
}

module.exports = { createSingleFlight };
