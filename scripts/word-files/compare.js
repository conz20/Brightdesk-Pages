"use strict";

// Compares what Pages shows before and after a Word file is saved and opened again.

const COUNTED = {
  headings: "headings",
  listItems: "list items",
  cells: "table cells",
  pictures: "pictures",
  links: "links",
  notes: "footnotes",
  comments: "comments",
  bold: "letters in bold",
  italic: "letters in italic",
  underline: "underlined letters",
  struck: "crossed-out letters",
};

const tidy = (words) =>
  String(words)
    .replace(/[\s\u00a0]+/g, " ")
    .trim();

// A list of plain sentences, empty when nothing was lost or added.
function differences(before, after) {
  const found = [];
  const was = before.words.map(tidy).filter(Boolean);
  const is = after.words.map(tidy).filter(Boolean);
  if (was.join("\n") !== is.join("\n")) {
    const at = was.findIndex((words, index) => words !== is[index]);
    const place = at < 0 ? was.length : at;
    const show = (words) =>
      words === undefined ? "nothing" : JSON.stringify(words.slice(0, 80));
    found.push(
      `words differ from paragraph ${place + 1}: ${show(was[place])} became ${show(is[place])}`,
    );
  }
  for (const [name, label] of Object.entries(COUNTED)) {
    if (before[name] !== after[name])
      found.push(`${label}: ${before[name]} became ${after[name]}`);
  }
  return found;
}

const lossesIn = (file) =>
  ["opening", "untouched", "edited", "rewritten"].flatMap((step) =>
    (file[step]?.differences || []).map((words) => ({ step, words })),
  );

// opened and kept, refused with a message, or something to look at
function outcome(file) {
  if (file.stopped) return "stopped";
  if (file.refused) return "refused";
  if (file.problem) return "failed";
  return lossesIn(file).length ? "changed" : "kept";
}

function summary(files) {
  const counts = { kept: 0, changed: 0, refused: 0, failed: 0, stopped: 0 };
  for (const file of files) counts[outcome(file)] += 1;
  return counts;
}

const STEPS = {
  opening: "Opened",
  untouched: "Saved without a change",
  edited: "Saved after one word was added",
  rewritten: "Saved as a new Word file",
};

function markdown(files) {
  const counts = summary(files);
  const cell = (words) =>
    String(words).replace(/\|/g, "\\|").replace(/\s+/g, " ");
  const lines = [
    "# Word file check",
    "",
    `${files.length} files: ${counts.kept} kept everything, ${counts.changed} changed, ${counts.refused} refused with a message, ${counts.failed} failed, ${counts.stopped} stopped Pages.`,
    "",
    "| File | Result | Details |",
    "| --- | --- | --- |",
  ];
  for (const file of files) {
    const details =
      file.stopped ||
      file.refused ||
      file.problem ||
      lossesIn(file)
        .map(({ step, words }) => `${STEPS[step]}: ${words}`)
        .join("; ");
    lines.push(`| ${cell(file.name)} | ${outcome(file)} | ${cell(details)} |`);
  }
  return `${lines.join("\n")}\n`;
}

module.exports = { differences, outcome, summary, markdown };
