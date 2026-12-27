"use strict";
// Starts an extra copy of Pages many times beside an open one, and records what a copy that stays open is doing.
// node second-copy.js <times> <name=folder[:exit]> ...
const { spawn, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const [times, ...groups] = process.argv.slice(2);
const electron = require(path.join(process.cwd(), "node_modules", "electron"));
const hook = path.join(__dirname, "leave-at-once.js");
const LIMIT = 20000;

function look(child, what) {
  if (process.platform !== "darwin") return;
  const seen = spawnSync("/usr/bin/sample", [String(child.pid), "2"], {
    encoding: "utf8",
    timeout: 60000,
  });
  const text = `${seen.stdout}`.split("\n").slice(0, 90).join("\n");
  console.log(`--- ${what}\n${text}\n---`);
}

async function run(name, root, exit) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "second-copy-"));
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const terms = fs.readFileSync(
    path.join(root, "TERMS_AND_CONDITIONS.txt"),
    "utf8",
  );
  const termsSha256 = crypto.createHash("sha256").update(terms).digest("hex");
  fs.writeFileSync(
    path.join(profile, "terms-acceptance.json"),
    JSON.stringify({ accepted: true, termsSha256 }),
  );
  const slow = path.join(folder, "Slow.md");
  const notes = path.join(folder, "Notes.md");
  fs.writeFileSync(slow, `Slow words ${"[".repeat(200000)}`);
  fs.writeFileSync(notes, "# Shopping\n\n- **Milk**\n");
  const start = (file) => {
    const sandbox =
      process.platform === "linux" && process.getuid() === 0
        ? ["--no-sandbox"]
        : [];
    const args = [
      ...sandbox,
      "--disable-gpu",
      `--user-data-dir=${profile}`,
      ...(exit ? ["-r", hook] : []),
      root,
      file,
    ];
    const child = spawn(electron, args, { stdio: "ignore" });
    child.done = new Promise((done) =>
      child.once("exit", (code, signal) => done({ code, signal })),
    );
    return child;
  };
  const main = start(notes);
  await wait(8000);
  const took = [];
  const codes = {};
  let stuck = 0;
  for (let i = 0; i < Number(times); i += 1) {
    const began = Date.now();
    const copy = start(i % 2 ? notes : slow);
    const end = await Promise.race([copy.done, wait(LIMIT).then(() => null)]);
    if (end) {
      took.push(Date.now() - began);
      const key = `${end.code}/${end.signal}`;
      codes[key] = (codes[key] || 0) + 1;
    } else {
      stuck += 1;
      console.log(
        `${name}: copy ${i + 1} (${i % 2 ? "Notes.md" : "Slow.md"}) stayed open`,
      );
      if (stuck <= 2) {
        look(copy, `${name}: the extra copy`);
        look(main, `${name}: the open copy`);
      }
      copy.kill("SIGKILL");
      await copy.done;
    }
  }
  took.sort((a, b) => a - b);
  const middle = took[Math.floor(took.length / 2)];
  console.log(
    `RESULT ${name}: ${stuck} of ${times} stayed open; ends ${JSON.stringify(codes)}; middle ${middle} ms, longest ${took.at(-1)} ms; first copy still open: ${main.exitCode === null}`,
  );
  main.kill("SIGKILL");
  await main.done;
  await wait(1000);
}

(async () => {
  for (const group of groups) {
    const [name, place] = group.split("=");
    const [root, how] = place.split(":");
    await run(name, path.resolve(root), how === "exit");
  }
  process.exit(0);
})();
