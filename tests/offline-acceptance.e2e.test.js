"use strict";

// Offline acceptance for Brightdesk Pages, run against the real product with the network turned off.
// It covers, from the Suite's offline-first test matrix:
//   OF-001 clean first launch, OF-002 the local work cycle, OF-003/004 local documents and Find,
//   OF-006 connection loss during work, OF-007 a failing optional online action,
//   OF-008 trying that action again without a restart, OF-009/010 the network and privacy boundary,
//   OF-011 installing a bundled language resource offline.
// It also opens a Word document, changes it, saves it in every format and opens it again.
// It runs Pages from source. Installed builds still need the same checks (see the
// "Offline acceptance" section of README.md).
//
// It needs a display, so it only runs when asked:
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline        (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)
// Set BRIGHTDESK_OFFLINE_REPORT to a folder to keep the evidence files.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const docx = require("docx");
const JSZip = require("jszip");

const root = path.join(__dirname, "..");
const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

// The only places the contract lets Pages reach, and only for an update check. Nothing in this
// scenario asks for one to succeed, so any attempt must be to one of these and carry no document text.
const UPDATE_HOSTS = new Set([
  "github.com",
  "api.github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

function launch(phase, folder, marker) {
  const electron = require("electron");
  const args = [
    "--disable-gpu",
    `--user-data-dir=${path.join(folder, "profile")}`,
    "-r",
    path.join(__dirname, "offline", "network-recorder.js"),
    root,
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const result = path.join(folder, `${phase}.json`);
  const run = spawnSync(electron, args, {
    encoding: "utf8",
    timeout: 180000,
    env: {
      ...process.env,
      HOME: path.join(folder, "profile"),
      BRIGHTDESK_OFFLINE_LOG: path.join(folder, "network-attempts.jsonl"),
      BRIGHTDESK_OFFLINE_RESULT: result,
      BRIGHTDESK_OFFLINE_PHASE: phase,
      BRIGHTDESK_OFFLINE_MARKER: marker,
      BRIGHTDESK_OFFLINE_FILES: path.join(folder, "files"),
    },
  });
  fs.writeFileSync(
    path.join(folder, `${phase}.log`),
    `${run.stdout || ""}\n${run.stderr || ""}`,
  );
  assert.ok(
    fs.existsSync(result),
    `Pages did not finish the ${phase} phase (exit ${run.status}, signal ${run.signal}, ${run.error?.message || "no error"}).\n` +
      `${run.stderr || ""}`
        .split("\n")
        .filter((line) => line && !line.includes("dbus"))
        .slice(-15)
        .join("\n"),
  );
  const answer = JSON.parse(fs.readFileSync(result, "utf8"));
  assert.equal(answer.error, undefined, `${phase}: ${answer.error}`);
  return answer;
}

async function writeWordFile(target, marker) {
  const cell = (words) =>
    new docx.TableCell({ children: [new docx.Paragraph(words)] });
  const file = new docx.Document({
    sections: [
      {
        children: [
          new docx.Paragraph({
            text: "Quarterly letter",
            heading: docx.HeadingLevel.HEADING_1,
          }),
          new docx.Paragraph({
            children: [
              new docx.TextRun({ text: "Important", bold: true }),
              new docx.TextRun(" dates are in this letter."),
            ],
          }),
          new docx.Paragraph({ text: "First point", bullet: { level: 0 } }),
          new docx.Paragraph({ text: "Second point", bullet: { level: 0 } }),
          new docx.Paragraph(`${marker}-word`),
          new docx.Table({
            rows: [
              new docx.TableRow({ children: [cell("Item"), cell("Cost")] }),
              new docx.TableRow({ children: [cell("Paper"), cell("12")] }),
            ],
          }),
        ],
      },
    ],
  });
  fs.writeFileSync(target, await docx.Packer.toBuffer(file));
}

test(
  "Brightdesk Pages works with the network turned off",
  { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  async () => {
    const folder =
      process.env.BRIGHTDESK_OFFLINE_REPORT ||
      fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-pages-offline-"));
    fs.mkdirSync(folder, { recursive: true });
    fs.rmSync(path.join(folder, "profile"), { recursive: true, force: true });
    fs.mkdirSync(path.join(folder, "profile"), { recursive: true });
    fs.writeFileSync(path.join(folder, "network-attempts.jsonl"), "");
    const marker = `BDN${crypto.randomBytes(6).toString("hex")}`;

    // OF-001, OF-002, OF-011: a clean first start, new work saved, a bundled language pack installed.
    const first = launch("first-launch", folder, marker);
    assert.equal(
      first.agreementShown,
      true,
      "The first-start agreement should open from the device.",
    );
    assert.equal(
      first.created,
      true,
      "A new document should be saved on this device.",
    );
    assert.equal(
      first.languagePack.installed,
      true,
      `A bundled language pack should install offline: ${first.languagePack.reason || ""}`,
    );

    // OF-006, OF-007, OF-008: work carries on while an optional online action fails, and it can be tried again.
    const loss = launch("connection-loss", folder, marker);
    assert.equal(
      loss.agreementShown,
      false,
      "The agreement is only asked once.",
    );
    assert.equal(
      loss.firstWorkKept,
      true,
      "The first words should still be there after closing Pages.",
    );
    assert.equal(
      loss.whileFailing.savedDuringCheck,
      true,
      "Typing should still save while the update check fails.",
    );
    assert.equal(
      loss.whileFailing.check.settled,
      true,
      "The failing update check should finish on its own.",
    );
    assert.equal(
      loss.tryAgain.again.settled,
      true,
      "The update check should answer again without a restart.",
    );
    assert.equal(
      loss.tryAgain.workStillSaved,
      true,
      "All work should still be saved after the failure.",
    );

    // OF-002, OF-004: everything is back after reopening, and local search finds it.
    const again = launch("reopen", folder, marker);
    assert.equal(
      again.allWorkKept,
      true,
      "Both pieces of work should be there after reopening.",
    );
    assert.ok(
      again.searchFinds >= 1,
      "Find should locate the words typed offline.",
    );

    // Word documents and the other formats open and save offline.
    const files = path.join(folder, "files");
    fs.rmSync(files, { recursive: true, force: true });
    fs.mkdirSync(files);
    await writeWordFile(path.join(files, "from-word.docx"), marker);
    fs.writeFileSync(path.join(files, "damaged.docx"), "not a Word document");
    const plainLetter = new docx.Document({
      sections: [
        {
          children: [
            new docx.Paragraph("A plain letter"),
            new docx.Paragraph(`${marker}-word`),
          ],
        },
      ],
    });
    fs.writeFileSync(
      path.join(files, "plain.docx"),
      await docx.Packer.toBuffer(plainLetter),
    );
    const word = launch("word-files", folder, marker);
    const look = {
      heading: "Quarterly letter",
      bold: true,
      cells: ["Item", "Cost", "Paper", "12"],
    };
    assert.deepEqual(word.opened, look, "A Word document should keep its look.");
    assert.deepEqual(
      word.reopened,
      { "saved.docx": look, "saved.bdesk": look },
      "Saved files should open again with the same look.",
    );
    assert.deepEqual(
      word.typedAtOnce,
      { "from-word.docx": true, "plain.docx": true },
      "Words typed the moment a Word document opens should be in the saved file.",
    );
    assert.equal(word.plainMatched, true);
    assert.deepEqual(
      word.questions,
      [],
      "Changing words in an ordinary Word document should save without a warning.",
    );
    assert.equal(
      word.questionsForNewLook,
      1,
      "Changing more than words should ask before a Word document is rebuilt.",
    );
    assert.match(word.damagedAnswer, /^This file is damaged/);
    assert.equal(
      word.workKeptAfterDamaged,
      true,
      "A damaged file must not replace the open work.",
    );
    const changed = `${marker}-word and changed offline`;
    const inside = async (name, part) =>
      (await JSZip.loadAsync(fs.readFileSync(path.join(files, name))))
        .file(part)
        .async("string");
    const plain = (xml) => xml.replace(/<[^>]+>/g, "");
    const savedWord = await inside("saved.docx", "word/document.xml");
    // Only the changed words are different. Every other part of the Word file is the same as before.
    const partsOf = async (name) => {
      const { files: parts } = await JSZip.loadAsync(
        fs.readFileSync(path.join(files, name)),
      );
      const found = {};
      for (const part of Object.values(parts))
        if (!part.dir) found[part.name] = await part.async("base64");
      return found;
    };
    const before = await partsOf("from-word.docx");
    const after = await partsOf("saved.docx");
    assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort());
    assert.deepEqual(
      Object.keys(before).filter((part) => before[part] !== after[part]),
      ["word/document.xml"],
    );
    const openedWord = await inside("from-word.docx", "word/document.xml");
    assert.equal(
      savedWord.replace(" and changed offline", ""),
      openedWord,
      "Nothing but the new words should be different.",
    );
    assert.ok(plain(savedWord).includes(changed), "Word should get the change.");
    assert.match(savedWord, /<w:tbl>/, "Word should get the table.");
    assert.ok(
      plain(await inside("saved.odt", "content.xml")).includes(changed),
      "OpenDocument should get the change.",
    );
    for (const format of ["rtf", "tex", "md", "txt"])
      assert.ok(
        fs
          .readFileSync(path.join(files, `saved.${format}`), "utf8")
          .includes(changed),
        `The ${format} file should get the change.`,
      );

    // OF-009, OF-010: no request may carry the document, and any request at all may only be an update check.
    const attempts = fs
      .readFileSync(path.join(folder, "network-attempts.jsonl"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    assert.deepEqual(
      attempts.filter(
        (a) => a.carriesMarker || String(a.target).includes(marker),
      ),
      [],
      "Customer documents must never be sent.",
    );
    const outside = attempts.filter((a) => {
      if (a.layer === "node-dns") return !UPDATE_HOSTS.has(a.target);
      try {
        return !UPDATE_HOSTS.has(
          new URL(a.layer === "node-socket" ? `tcp://${a.target}` : a.target)
            .hostname,
        );
      } catch {
        return true;
      }
    });
    assert.deepEqual(
      outside,
      [],
      "Pages tried to reach a place the offline-first contract does not allow.",
    );

    fs.writeFileSync(
      path.join(folder, "summary.json"),
      JSON.stringify(
        {
          product: "Brightdesk Pages",
          commit:
            process.env.GITHUB_SHA ||
            spawnSync("git", ["rev-parse", "HEAD"], {
              cwd: root,
              encoding: "utf8",
            }).stdout.trim(),
          platform: `${os.type()} ${os.release()} (${process.platform} ${process.arch})`,
          electron: first.electron,
          ranFrom: "source checkout (not an installed build)",
          networkAttempts: attempts.length,
          phases: {
            "first-launch": first,
            "connection-loss": loss,
            reopen: again,
            "word-files": word,
          },
        },
        null,
        2,
      ),
    );
  },
);
