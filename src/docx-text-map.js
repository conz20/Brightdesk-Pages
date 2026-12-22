"use strict";

// Finds which words of the original Word file somebody changed, so that only those words are written
// and everything else in the file stays exactly as it was. The words on the page are compared with the
// document part of the file itself, in order, including the words in tables and lists.
//
// Nothing is guessed. If the words cannot be matched with certainty, or a change could belong to words
// with a different look, the answer is that this way of saving is not supported.

const { openDocxParagraphs } = require("./docx-text-transaction");

const MAX_TEXTS = 100_000;
const NOT_READ = new Set([
  "pPr",
  "rPr",
  "delText",
  "instrText",
  "moveFrom",
  "drawing",
  "pict",
  "object",
  "AlternateContent",
]);

const unsupported = (reason) => ({ supported: false, reason, edits: [] });
const isShown = (text) => text.trim() !== "";
const isListOf = (list, isItem) =>
  Array.isArray(list) && list.length <= MAX_TEXTS && list.every(isItem);
const isBlock = (block) => isListOf(block, (piece) => typeof piece === "string");

// The words of one paragraph, as pieces that each remember the run they came from.
function readPieces(paragraph, file) {
  const pieces = [];
  const isWord = (node) => node.namespaceUri === file.wordNamespace;
  const read = (node, run) => {
    for (const child of node.children) {
      if (NOT_READ.has(child.localName)) continue;
      // A paragraph inside this one, as in a text box, is a paragraph of its own.
      if (isWord(child) && child.localName === "p") continue;
      if (!isWord(child)) {
        read(child, run);
        continue;
      }
      if (child.localName === "r") read(child, child);
      else if (child.localName === "t")
        pieces.push({ run, text: file.textOf([child]), isWords: true });
      else if (child.localName === "tab" && run)
        pieces.push({ run, text: "\t" });
      else if (child.localName === "noBreakHyphen")
        pieces.push({ run, text: "\u2011" });
      else if (child.localName === "softHyphen")
        pieces.push({ run, text: "\u00ad" });
      else if (child.localName === "br") {
        if (!/\btype\s*=\s*["'](?:page|column)["']/.test(file.tagOf(child)))
          pieces.push({ run, text: "\n" });
      } else read(child, run);
    }
  };
  read(paragraph, null);
  return pieces;
}

function readShownParagraphs(file) {
  return file.paragraphs
    .map((paragraph, index) => {
      const pieces = readPieces(paragraph, file);
      return {
        index,
        paragraph,
        pieces,
        text: pieces.map((piece) => piece.text).join(""),
      };
    })
    .filter((item) => isShown(item.text));
}

function commonStart(a, b, limit) {
  let length = 0;
  while (length < limit && a[length] === b[length]) length += 1;
  return length;
}
function commonEnd(a, b, limit) {
  let length = 0;
  while (
    length < limit &&
    a[a.length - 1 - length] === b[b.length - 1 - length]
  )
    length += 1;
  return length;
}

// Where the words changed. "aab" to "ab" could have lost either "a", so the change may also be up to
// `slack` letters earlier.
function findChange(before, after) {
  const limit = Math.min(before.length, after.length);
  const start = commonStart(before, after, limit);
  const end = commonEnd(before, after, limit - start);
  const earliest = commonStart(
    before,
    after,
    limit - commonEnd(before, after, limit),
  );
  return {
    from: start,
    removed: before.length - end - start,
    added: after.length - end - start,
    slack: start - earliest,
  };
}

// The runs of a paragraph with the part of its words each one holds.
function readRuns(item, file) {
  const direct = item.paragraph.children.filter(
    (child) =>
      child.localName === "r" && child.namespaceUri === file.wordNamespace,
  );
  const lookOf = (node) => {
    const look = node?.children.find((child) => child.localName === "rPr");
    return look ? file.sourceOf(look) : "";
  };
  const runs = [];
  let at = 0;
  for (const piece of item.pieces) {
    let last = runs.at(-1);
    if (!last || last.node !== piece.run) {
      last = {
        node: piece.run,
        runIndex: direct.indexOf(piece.run),
        look: lookOf(piece.run),
        from: at,
        text: "",
        onlyWords: true,
      };
      runs.push(last);
    }
    last.text += piece.text;
    last.onlyWords &&= piece.isWords;
    at += piece.text.length;
    last.to = at;
  }
  return runs;
}

// Every piece the change can be in, with the words that piece had. A piece starts and ends where runs do.
function findPlaces(before, block, change, runs) {
  const edges = new Set([0, ...runs.map((run) => run.to)]);
  const places = [];
  let start = 0;
  for (const [index, piece] of block.entries()) {
    const end = start + piece.length;
    const from = Math.min(change.from, end - change.added);
    if (from >= start && from >= change.from - change.slack) {
      const original =
        piece.slice(0, from - start) +
        before.slice(from, from + change.removed) +
        piece.slice(from - start + change.added);
      if (edges.has(start) && edges.has(start + original.length))
        places.push({ index, start, from, original });
    }
    start = end;
  }
  return places;
}

function editsFor(item, block, file) {
  const after = block.join("");
  const change = findChange(item.text, after);
  const runs = readRuns(item, file);
  const places = findPlaces(item.text, block, change, runs);
  if (places.length !== 1) return null;

  const [{ index, start, from, original }] = places;
  const to = from + change.removed;
  let added = after.slice(from, from + change.added);
  if (/[\t\r\n]/u.test(added)) return null;

  // Every run of that piece the change may be in. New words where two runs meet could belong to either,
  // and those can differ in ways that Pages does not show.
  const earliest = change.from - change.slack;
  const latest = change.from + change.removed;
  const touched = runs.filter(
    (run) =>
      run.from >= start &&
      run.to <= start + original.length &&
      (added
        ? run.from <= latest && earliest <= run.to
        : run.from < latest && earliest < run.to),
  );
  if (new Set(touched.map((run) => run.look)).size !== 1) return null;

  const edits = [];
  for (const run of touched) {
    const cutFrom = Math.min(Math.max(from, run.from), run.to) - run.from;
    const cutTo = Math.min(Math.max(to, run.from), run.to) - run.from;
    const canHold = run.runIndex >= 0 && run.onlyWords;
    const takes = canHold && run.from <= from && from <= run.to ? added : "";
    if (takes) added = "";
    const text = run.text.slice(0, cutFrom) + takes + run.text.slice(cutTo);
    if (text === run.text) continue;
    if (!canHold) return null;
    edits.push({
      paragraphIndex: item.index,
      runIndex: run.runIndex,
      expectedText: run.text,
      text,
    });
  }
  if (added) return null;
  return { edits, original: block.with(index, original) };
}

/**
 * The changes to make in the file so that it has the words on the page, and the words before the change.
 * Each block is a paragraph on the page, as the pieces of words that have one look.
 */
async function buildDocxTextEdits(input, blocks) {
  if (!isListOf(blocks, isBlock)) return unsupported("The words are missing.");
  const file = await openDocxParagraphs(input);
  const source = readShownParagraphs(file);
  if (source.length !== blocks.filter((block) => isShown(block.join(""))).length)
    return unsupported("Paragraphs were added or removed.");

  const edits = [];
  const originals = [];
  let at = 0;
  for (const block of blocks) {
    const text = block.join("");
    const item = isShown(text) ? source[at++] : null;
    if (!item || item.text === text) {
      originals.push(block);
      continue;
    }
    const change = editsFor(item, block, file);
    if (!change)
      return unsupported(
        "A change could not be placed in the Word file with certainty.",
      );
    edits.push(...change.edits);
    originals.push(change.original);
  }
  return { supported: true, reason: null, edits, originals };
}

module.exports = { buildDocxTextEdits };
