'use strict';

// The installed acceptance check (scripts/verify-installed-acceptance.js) is only as good as its stand-in internet
// and its reading of a saved document. These checks prove the stand-in keeps what each request carried, that
// customer words are found in it, and that the formatting a customer gave a word is read from the saved document.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');

const { standInInternet } = require('../scripts/verify-offline-work.js');
const { findWords, documentFacts } = require('../scripts/verify-installed-acceptance.js');

function send(port, ...parts) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', async () => {
      for (const part of parts) {
        socket.write(part);
        await new Promise(done => setTimeout(done, 100));
      }
    });
    socket.on('data', () => {});
    socket.on('error', () => {});
    socket.on('close', resolve);
    setTimeout(() => socket.destroy(), 1500);
  });
}

test('customer words in an address, a header or the start of a secure connection are found', async () => {
  const internet = await standInInternet();
  try {
    const marker = 'BDPtestmarker';
    await send(internet.port, `GET http://example.invalid/search?q=${encodeURIComponent(`Body ${marker} alpha`)} HTTP/1.1\r\nHost: example.invalid\r\n\r\n`);
    await send(internet.port, `POST http://example.invalid/ HTTP/1.1\r\nX-Document: ${marker}\r\n\r\n`);
    internet.connected = true;
    // A secure connection begins with a greeting that names the server; a leaking product could hide words there.
    await send(internet.port, 'CONNECT telemetry.invalid:443 HTTP/1.1\r\n\r\n', Buffer.concat([Buffer.from([0x16, 0x03, 0x01]), Buffer.from(`${marker}.telemetry.invalid`)]));
    await send(internet.port, 'CONNECT github.com:443 HTTP/1.1\r\n\r\n', Buffer.from([0x16, 0x03, 0x01, 0x00, 0x05]));

    assert.deepEqual(internet.asked, ['http://example.invalid/search?q=Body%20BDPtestmarker%20alpha', 'http://example.invalid/', 'telemetry.invalid:443', 'github.com:443']);
    const found = findWords(internet.carried, [marker, `Body ${marker} alpha`]);
    assert.deepEqual(
      [...new Set(found.map(item => item.target))],
      ['http://example.invalid/search?q=Body%20BDPtestmarker%20alpha', 'http://example.invalid/', 'telemetry.invalid:443']
    );
    assert.equal(found.some(item => item.target === 'github.com:443'), false);
  } finally {
    internet.close();
  }
});

test('a request without customer words passes', () => {
  assert.deepEqual(findWords([{ target: 'github.com:443', bytes: Buffer.from('CONNECT github.com:443 HTTP/1.1\r\n\r\n') }], ['BDPtestmarker', '/tmp/brightdesk-accept-BDPtestmarker']), []);
});

test('the bold, font and size Pages gives a word are read from the saved document', () => {
  // This is how Pages stores a word made bold with the Bold button and then given a font and a size from the Home ribbon.
  const saved = '<p>Body alpha <b><span style="font-family: &quot;Source Serif 4&quot;, serif;"><span style="font-size: 18pt;">FormattedBDPtest</span></span></b> end.</p>';
  assert.deepEqual(documentFacts(saved, 'FormattedBDPtest'), { has: true, bold: true, font: true, size: true });
  assert.deepEqual(documentFacts('<p>Body alpha FormattedBDPtest end.</p>', 'FormattedBDPtest'), { has: true, bold: false, font: false, size: false });
  assert.deepEqual(documentFacts('<p>Something else</p>', 'FormattedBDPtest'), { has: false, bold: false, font: false, size: false });
});
