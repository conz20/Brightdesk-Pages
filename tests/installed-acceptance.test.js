'use strict';

// The installed acceptance check (scripts/verify-installed-acceptance.js) is only as good as its stand-in internet
// and its reading of a saved document. These checks prove the stand-in keeps what each request carried, that
// customer words are found in it, and that the formatting a customer gave a word is read from the saved document.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');

const { standInInternet } = require('../scripts/verify-offline-work.js');
const { findWords, documentFacts, answerSystemWindows, restoreSystemWindows } = require('../scripts/verify-installed-acceptance.js');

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
// The check answers the system's Save window inside the program's main process. The helpers are sent there as
// text, so they must work on their own in a fresh context; what they make is compared as plain values.
const vm = require("node:vm");
const {
  answerSaveWindows,
  restoreSaveWindows,
} = require("../scripts/verify-installed-acceptance.js");

const plain = (value) => JSON.parse(JSON.stringify(value));
function freshMainWithSaveWindow() {
  const calls = [];
  const own = async (...given) => {
    calls.push(given);
    return { canceled: true, filePath: undefined };
  };
  const electron = { dialog: { showSaveDialog: own } };
  const context = vm.createContext({});
  const run = (helper, value) =>
    vm.runInContext(`(${helper})`, context)(electron, value);
  return {
    electron,
    own,
    calls,
    run,
    asked: () =>
      plain(vm.runInContext("globalThis.brightdeskTestSave.asked", context)),
  };
}

test("the Save window is answered with the chosen file, and what Pages asked for is noted", async () => {
  const main = freshMainWithSaveWindow();
  assert.equal(
    main.run(answerSaveWindows, { save: ["/work/Letter.docx"] }),
    true,
  );
  const answer = await main.electron.dialog.showSaveDialog(
    { id: 1 },
    {
      defaultPath: "Letter",
      filters: [
        { name: "DOCX document", extensions: ["docx"] },
        { name: "HTML", extensions: ["html"] },
      ],
    },
  );
  assert.deepEqual(plain(answer), {
    canceled: false,
    filePath: "/work/Letter.docx",
  });
  assert.deepEqual(main.asked(), [
    {
      suggested: "Letter",
      extensions: ["docx", "html"],
      answered: "/work/Letter.docx",
    },
  ]);
  assert.equal(main.calls.length, 0, "the real Save window never opened");
});

test("a Save window nobody expected is cancelled, also when it is asked for without a parent window", async () => {
  const main = freshMainWithSaveWindow();
  main.run(answerSaveWindows, { save: ["/work/first.docx"] });
  await main.electron.dialog.showSaveDialog({ defaultPath: "First" });
  const second = await main.electron.dialog.showSaveDialog({
    defaultPath: "Second",
  });
  assert.equal(plain(second).canceled, true);
  assert.deepEqual(
    main.asked().map((item) => [item.suggested, item.answered]),
    [
      ["First", "/work/first.docx"],
      ["Second", null],
    ],
  );
});

test("the program's own Save window comes back afterwards, and putting it back without answering changes nothing", () => {
  const main = freshMainWithSaveWindow();
  assert.equal(main.run(restoreSaveWindows), false);
  assert.equal(main.electron.dialog.showSaveDialog, main.own);
  main.run(answerSaveWindows, { save: [] });
  main.run(answerSaveWindows, { save: [] });
  assert.notEqual(main.electron.dialog.showSaveDialog, main.own);
  assert.equal(main.run(restoreSaveWindows), true);
  assert.equal(
    main.electron.dialog.showSaveDialog,
    main.own,
    "answering twice still restores the real one",
  );
});

test("the installed check writes the Word export file and lists only the other formats as not run", () => {
  const check = require("node:fs").readFileSync(
    require("node:path").join(
      __dirname,
      "..",
      "scripts",
      "verify-installed-acceptance.js",
    ),
    "utf8",
  );
  assert.match(check, /cases\.check\('OF-004 export file'/);
  assert.match(check, /--inspect=127\.0\.0\.1:\$\{mainPort\}/);
  assert.doesNotMatch(check, /id: 'OF-004 export file'/);
  assert.match(check, /cases\.check\('OF-004 OpenDocument file and the Open window'/);
  assert.doesNotMatch(check, /id: 'OF-004 other export formats'/);
  assert.doesNotMatch(check, /OpenDocument, Rich Text/);
  assert.match(check, /cases\.check\('OF-004 text formats'/);
  assert.match(check, /cases\.check\('OF-004 PDF'/);
  assert.match(check, /cases\.check\('OF-004 project file'/);
});

// The Open-and-Save helper the "OF-004 OpenDocument file and the Open window" case sends to the main process.
function inFreshMainProcessWithOpen() {
  const own = { save: async () => ({ canceled: true, own: 'save' }), open: async () => ({ canceled: true, filePaths: [], own: 'open' }) };
  const electron = { dialog: { showSaveDialog: own.save, showOpenDialog: own.open } };
  const context = vm.createContext({});
  const run = (helper, value) => vm.runInContext(`(${helper})`, context)(electron, value);
  return { electron, own, run, asked: () => vm.runInContext('globalThis.brightdeskTestWindows.asked', context) };
}

test('the Open-and-Save helper answers the Save and Open windows in order with the files chosen, and a window nobody expected is cancelled', async () => {
  const main = inFreshMainProcessWithOpen();
  const window = { id: 1 };
  assert.equal(main.run(answerSystemWindows, { save: ['/work/Copy.docx', '/work/Copy.odt'], open: ['/work/Copy.docx'] }), true);
  const { dialog } = main.electron;
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { defaultPath: 'Letter', filters: [{ name: 'DOCX document', extensions: ['docx'] }, { name: 'HTML', extensions: ['html'] }] })), { canceled: false, filePath: '/work/Copy.docx' });
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { defaultPath: 'Letter', filters: [{ name: 'OpenDocument text', extensions: ['odt'] }] })), { canceled: false, filePath: '/work/Copy.odt' });
  assert.deepEqual(plain(await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ extensions: ['docx', 'odt'] }] })), { canceled: false, filePaths: ['/work/Copy.docx'] });
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { title: 'Unexpected' })), { canceled: true });
  assert.deepEqual(plain(await dialog.showOpenDialog({ title: 'Insert a picture' })), { canceled: true, filePaths: [] });
  assert.deepEqual(
    plain(main.asked()).map(item => [item.kind, item.answered, item.extensions.join(',')]),
    [
      ['save', '/work/Copy.docx', 'docx,html'],
      ['save', '/work/Copy.odt', 'odt'],
      ['open', '/work/Copy.docx', 'docx,odt'],
      ['save', null, ''],
      ['open', null, '']
    ]
  );
  assert.equal(main.asked()[0].defaultPath, 'Letter');
  assert.equal(main.asked()[4].title, 'Insert a picture');
});

test('the Open-and-Save helper starts a new list when answering again, and the program gets its own windows back afterwards', async () => {
  const main = inFreshMainProcessWithOpen();
  main.run(answerSystemWindows, { save: ['/work/first.docx'] });
  await main.electron.dialog.showSaveDialog({}, {});
  main.run(answerSystemWindows, { open: ['/work/first.docx'] });
  assert.deepEqual(plain(main.asked()), []);
  assert.deepEqual(plain(await main.electron.dialog.showSaveDialog({}, {})), { canceled: true });
  assert.equal(main.run(restoreSystemWindows), true);
  assert.equal(main.electron.dialog.showSaveDialog, main.own.save);
  assert.equal(main.electron.dialog.showOpenDialog, main.own.open);
});

test('putting the Open and Save windows back without having answered them changes nothing', () => {
  const main = inFreshMainProcessWithOpen();
  assert.equal(main.run(restoreSystemWindows), false);
  assert.equal(main.electron.dialog.showSaveDialog, main.own.save);
});
