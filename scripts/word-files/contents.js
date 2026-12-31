"use strict";

// Reads what a Word file itself holds, so that something lost while opening is noticed too.
// It looks at the file's own words and marks, and shares no code with the way Pages opens them.

const JSZip = require("jszip");

const ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const decode = (words) =>
  words.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, code, name) =>
    name
      ? (ENTITIES[name] ?? all)
      : String.fromCodePoint(hex ? Number.parseInt(hex, 16) : Number(code)),
  );
const letters = (words) => words.replace(/[\s\u00a0]+/g, "");
const count = (xml, pattern) => (xml.match(pattern) || []).length;

async function readContents(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const main = zip.file("word/document.xml");
  if (!main) return null;
  // Word writes newer drawings twice. The older copy is the one other programs read.
  const xml = (await main.async("string")).replace(
    /<mc:Choice\b[\s\S]*?<\/mc:Choice>/g,
    "",
  );
  // Piece by piece, because note numbers stand between the pieces of a paragraph.
  const pieces = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)]
    .map((found) => letters(decode(found[1])))
    .filter(Boolean);
  return {
    pieces,
    pictures: count(xml, /<a:blip\b[^>]*\br:embed="[^"]+"/g),
    comments: count(xml, /<w:commentReference\b/g),
    notes: count(xml, /<w:footnoteReference\b/g),
    underline: /<w:u\b[^>]*w:val="(?!none")/.test(xml),
  };
}

// What the Word file holds that Pages does not show.
function missingAfterOpening(contents, opened) {
  if (!contents) return [];
  const found = [];
  const shown = letters(opened.words.join(""));
  const gone = contents.pieces.filter((words) => !shown.includes(words));
  if (gone.length)
    found.push(
      `${gone.length} pieces of text are not shown, starting with ${JSON.stringify(gone[0].slice(0, 80))}`,
    );
  for (const [name, label] of [
    ["pictures", "pictures"],
    ["comments", "comments"],
    ["notes", "footnotes"],
  ]) {
    if ((opened[name] || 0) < contents[name])
      found.push(
        `${label}: ${contents[name]} in Word, ${opened[name] || 0} in Pages`,
      );
  }
  if (contents.underline && !opened.underline)
    found.push("underlining is not shown");
  return found;
}

module.exports = { readContents, missingAfterOpening };
