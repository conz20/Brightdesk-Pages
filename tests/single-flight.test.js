'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSingleFlight } = require('../src/single-flight');

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('single-flight guard rejects a concurrent operation and accepts the next one after completion', async () => {
  const run = createSingleFlight('A retained DOCX import is already in progress.');
  const gate = deferred();
  let firstStarted = false;

  const first = run(async () => {
    firstStarted = true;
    await gate.promise;
    return 'first result';
  });

  await Promise.resolve();
  assert.equal(firstStarted, true);
  await assert.rejects(
    run(async () => 'overlapping result'),
    /A retained DOCX import is already in progress/
  );

  gate.resolve();
  assert.equal(await first, 'first result');
  assert.equal(await run(async () => 'next result'), 'next result');
});

test('single-flight guard releases its slot when an operation fails', async () => {
  const run = createSingleFlight('An operation is already in progress.');

  await assert.rejects(
    run(async () => { throw new Error('simulated import failure'); }),
    /simulated import failure/
  );

  assert.equal(await run(async () => 'recovered'), 'recovered');
});

test('single-flight guard rejects non-function operations without taking its slot', async () => {
  const run = createSingleFlight('An operation is already in progress.');

  await assert.rejects(run(null), TypeError);
  assert.equal(await run(async () => 'available'), 'available');
});
