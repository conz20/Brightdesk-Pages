// Makes src/thesaurus/en.txt.gz from the WordNet 3.1 files. Run once, when WordNet itself changes:
//   node scripts/build-thesaurus.js <folder with data.noun, data.verb, data.adj and data.adv>
// Every line is one meaning: its kind, the words that share it, words that are close to it, and opposites.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const [folder] = process.argv.slice(2);
if (!folder) throw new Error("Say where the WordNet files are.");
const KINDS = { noun: "n", verb: "v", adj: "a", adv: "r" };
const clean = (word) =>
  word.replace(/\((?:a|p|ip)\)$/, "").replaceAll("_", " ");

const meanings = new Map();
for (const [file, kind] of Object.entries(KINDS)) {
  for (const line of fs
    .readFileSync(path.join(folder, `data.${file}`), "latin1")
    .split("\n")) {
    if (!/^\d{8} /.test(line)) continue;
    const parts = line.split(" | ")[0].trim().split(" ");
    const count = parseInt(parts[3], 16);
    const words = Array.from({ length: count }, (_, at) =>
      clean(parts[4 + at * 2]),
    );
    const links = [];
    for (
      let at = 4 + count * 2 + 1;
      at + 3 < parts.length && links.length < Number(parts[4 + count * 2]);
      at += 4
    )
      links.push({
        sign: parts[at],
        to: `${parts[at + 2] === "s" ? "a" : parts[at + 2]}${parts[at + 1]}`,
        word: parseInt(parts[at + 3].slice(2), 16),
      });
    meanings.set(`${kind}${parts[0]}`, { kind, words, links });
  }
}
// Names of people and places are no synonyms.
const plain = (word) => /^[a-z][a-z' -]*$/.test(word);
const lines = [];
for (const { kind, words, links } of meanings.values()) {
  const own = [...new Set(words.filter(plain))];
  if (!own.length) continue;
  const near = links
    .filter((link) => link.sign === "&")
    .flatMap((link) => meanings.get(link.to)?.words || []);
  const opposite = links
    .filter((link) => link.sign === "!")
    .map((link) => meanings.get(link.to)?.words[link.word - 1]);
  const close = [
    ...new Set(near.filter((word) => plain(word) && !own.includes(word))),
  ].slice(0, 12);
  const against = [...new Set(opposite.filter((word) => word && plain(word)))];
  if (own.length + close.length < 2 && !against.length) continue;
  lines.push(
    [kind, own.join(","), close.join(","), against.join(",")]
      .join("|")
      .replace(/\|+$/, ""),
  );
}
const target = path.join(__dirname, "..", "src", "thesaurus");
fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(
  path.join(target, "en.txt.gz"),
  zlib.gzipSync(lines.join("\n"), { level: 9 }),
);
process.stdout.write(`${lines.length} meanings\n`);
