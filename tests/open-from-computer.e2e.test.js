"use strict";

// Opens files the way the computer does, in the real product: by starting Pages with the name of a file.
// Like the offline acceptance test, it needs a display and only runs with BRIGHTDESK_OFFLINE_E2E=1.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { setTimeout: pause } = require("node:timers/promises");
const docx = require("docx");

const root = path.join(__dirname, "..");
const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

test(
  "a file opened from the computer goes to the one Pages window, and the open document is kept",
  {
    skip: enabled
      ? false
      : "set BRIGHTDESK_OFFLINE_E2E=1 on a computer with a display",
    timeout: 240000,
  },
  async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-open-"));
    const started = [];
    const start = (...files) => {
      const child = spawn(
        require("electron"),
        [
          ...(process.platform === "linux" && process.getuid?.() === 0
            ? ["--no-sandbox"]
            : []),
          "--disable-gpu",
          `--user-data-dir=${path.join(folder, "profile")}`,
          "-r",
          path.join(__dirname, "offline", "ask-the-window.js"),
          root,
          ...files,
        ],
        {
          stdio: "ignore",
          env: { ...process.env, BRIGHTDESK_ASK_FOLDER: folder },
        },
      );
      const exit = once(child, "exit");
      const t0 = Date.now();
      const name = files.map((file) => path.basename(file)).join(",") || "(no file)";
      exit.then(([code, signal]) => console.log(`DIAG closed ${name} after ${Date.now() - t0} ms code=${code} signal=${signal}`));
      if (started.length && process.platform === "darwin") {
        const { execFile } = require("node:child_process");
        for (const after of [2500, 12000]) setTimeout(() => {
          if (child.exitCode !== null || child.signalCode !== null) return;
          execFile("sample", [String(started[0].pid), "2", "-mayDie"], { maxBuffer: 1 << 26 }, (_e, out, err) =>
            console.log(`DIAG BUSY FIRST COPY at ${after} ms, waiting for ${name}\n${String(out || err).split("\n").slice(0, 260).join("\n")}\nDIAG END`));
        }, after).unref();
      }
      // Without a limit, a copy that stays open would hide which step went wrong.
      const tooLong = async () => {
        await pause(45000, null, { ref: false });
        const what = files.map((file) => path.basename(file)).join(", ");
        // Only waiting copies report: a race that was already won must stay silent.
        if (child.exitCode !== null || child.signalCode !== null) return;
        if (process.platform === "darwin") {
          const { spawnSync } = require("node:child_process");
          const first = started[0];
          console.log(`DIAG stuck=${child.pid} ${what}; first=${first.pid} exit=${first.exitCode} signal=${first.signalCode}`);
          console.log(spawnSync("ps", ["-axo", "pid,ppid,stat,etime,time,command"], { encoding: "utf8" })
            .stdout.split("\n").filter((line) => /Electron/.test(line)).map((line) => line.slice(0, 260)).join("\n"));
          for (const [name, pid] of [["STUCK COPY", child.pid], ["FIRST COPY", first.pid]]) {
            const text = spawnSync("sample", [String(pid), "2", "-mayDie"], { encoding: "utf8" });
            console.log(`DIAG SAMPLE ${name}\n${String(text.stdout || text.stderr).split("\n").slice(0, 170).join("\n")}`);
          }
        }
        throw new Error(
          `Pages started with "${what}" did not close within 45 seconds.`,
        );
      };
      Object.defineProperty(child, "ended", {
        get: () => Promise.race([exit, tooLong()]),
      });
      started.push(child);
      return child;
    };
    const makeWord = async (name, words) => {
      const file = path.join(folder, name);
      const children = [new docx.Paragraph(words)];
      const document = new docx.Document({ sections: [{ children }] });
      fs.writeFileSync(file, await docx.Packer.toBuffer(document));
      return file;
    };
    let count = 0;
    const ask = async (script, { mayClose = false } = {}) => {
      const id = (count += 1);
      const answer = path.join(folder, "answer.json");
      fs.rmSync(answer, { force: true });
      const question = path.join(folder, "question.json");
      fs.writeFileSync(`${question}.new`, JSON.stringify({ id, script }));
      fs.renameSync(`${question}.new`, question);
      for (let i = 0; i < 300; i += 1) {
        await pause(100);
        if (!fs.existsSync(answer)) continue;
        const reply = JSON.parse(fs.readFileSync(answer, "utf8"));
        if (!mayClose) assert.equal(reply.problem, undefined);
        return reply;
      }
      throw new Error("Pages did not answer.");
    };
    const untilShown = async (words) => {
      let reply;
      for (let i = 0; i < 120; i += 1) {
        reply = await ask(
          `return { words: document.getElementById('editor')?.innerText || '',
            home: Boolean(document.querySelector('[aria-current="page"][data-page]')?.offsetParent) };`,
          // The terms window closes just before the Pages window opens.
          { mayClose: true },
        );
        if (reply.value?.words.includes(words)) return reply;
        await pause(250);
      }
      throw new Error(`"${words}" was not shown: ${JSON.stringify(reply)}`);
    };

    try {
      const first = await makeWord(
        "First letter.docx",
        "Words of the first letter",
      );
      const second = await makeWord(
        "Zweiter Brief ä.docx",
        "Words of the second letter",
      );
      const main = start(first);
      // A new customer agrees to the terms first. The file waits for that.
      const agreed = await ask(
        `const box = document.getElementById('agree');
         if (!box) return false;
         for (let i = 0; i < 50 && document.getElementById('terms').textContent.length < 100; i += 1)
           await new Promise((done) => setTimeout(done, 100));
         box.click();
         setTimeout(() => document.getElementById('accept').click(), 50);
         return true;`,
      );
      assert.equal(agreed.value, true, "The terms should be shown first.");
      const shown = await untilShown("Words of the first letter");
      assert.equal(shown.windows, 1);
      assert.equal(
        shown.value.home,
        false,
        "The Home page should not cover the file.",
      );

      await ask(
        `const editor = document.getElementById('editor');
         editor.querySelector('p').append(' with my own words');
         editor.dispatchEvent(new Event('input', { bubbles: true }));`,
      );
      const other = start(second);
      const [code] = await other.ended;
      assert.equal(code, 0, "The second copy should close by itself.");
      const next = await untilShown("Words of the second letter");
      assert.equal(next.windows, 1);
      assert.equal(main.exitCode, null, "The first copy should still be open.");

      const kept = await ask(
        `const shelf = window.BrightdeskDocumentShelf.createShelf({
           store: window.BrightdeskDocumentShelf.openStore('brightdesk-pages-documents') });
         const list = await shelf.list();
         return Promise.all(list.map(async ({ id }) => String(await shelf.read(id))));`,
      );
      assert.ok(
        kept.value.some((text) =>
          text.includes("first letter with my own words"),
        ),
        "The words of the document that was open should be with the recent documents.",
      );

      // Markdown marks become real ones, and a file that takes too long to follow does not hold Pages up.
      const slow = path.join(folder, "Slow.md");
      fs.writeFileSync(slow, `Slow words ${"[".repeat(200000)}`);
      await start(slow).ended;
      await untilShown("Slow words [[[");
      const markdown = path.join(folder, "Notes.md");
      fs.writeFileSync(
        markdown,
        "# Shopping\n\n- **Milk**\n  - two\n\n| a | b |\n| - | -: |\n| 1 | `x` |\n\nEnd[^1]\n\n[^1]: A note\n",
      );
      await start(markdown).ended;
      await untilShown("Shopping");
      const marks = await ask(
        `const editor = document.getElementById('editor');
         const words = (what) => editor.querySelector(what)?.textContent;
         return [words('h1'), words('ul > li > strong'), words('ul ul > li'), words('thead th'),
           editor.querySelector('tbody td:last-child')?.style.textAlign,
           editor.querySelector('tbody td:last-child span')?.style.fontFamily,
           editor.querySelector('sup.pages-footnote')?.dataset.note];`,
      );
      assert.deepEqual(marks.value, [
        "Shopping",
        "Milk",
        "two",
        "a",
        "right",
        '"JetBrains Mono"',
        "A note",
      ]);
      await start(second).ended;
      await untilShown("Words of the second letter");

      // Starting Pages without a file only shows the window, with the same document.
      const [again] = await start().ended;
      assert.equal(again, 0);
      const same = await untilShown("Words of the second letter");
      assert.equal(same.windows, 1);

      // A text file keeps its lines.
      const notes = path.join(folder, "Notes.txt");
      fs.writeFileSync(
        notes,
        "\ufeffMilk\r\n  Bread & <butter>\r\n",
        "utf16le",
      );
      await start(notes).ended;
      await untilShown("Bread & <butter>");
      const lines = await ask(
        "return [...document.querySelectorAll('#editor p')].map((line) => line.textContent);",
      );
      assert.deepEqual(lines.value, ["Milk", "\u00a0 Bread & <butter>"]);

      // A file that is not there gives a message, and the document stays.
      await ask(
        "window.shownMessage = null; window.alert = (text) => { window.shownMessage = text; };",
      );
      await start(path.join(folder, "gone.docx")).ended;
      let message = null;
      for (let i = 0; i < 40 && !message; i += 1) {
        await pause(250);
        message = (await ask("return window.shownMessage;")).value;
      }
      assert.ok(message, "A file that cannot be opened should give a message.");
      assert.ok(!message.includes("ENOENT"), message);
      await untilShown("Bread & <butter>");
    } finally {
      for (const child of started) {
        if (child.exitCode !== null || child.signalCode !== null) continue;
        child.kill();
        await child.ended.catch(() => child.kill("SIGKILL"));
      }
      fs.rmSync(folder, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 300,
      });
    }
  },
);
