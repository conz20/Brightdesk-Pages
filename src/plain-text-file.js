"use strict";

// Plain text files for Pages. Each line becomes a paragraph, with its spaces as they were typed.

const SIGNS = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
const TAB = " ".repeat(4);

/** The words of the file, or null when they cannot be read without guessing. */
function readText(buffer) {
  // Windows calls these "Unicode" text files. They start with a mark that says how to read them.
  const start = buffer.toString("hex", 0, 2);
  const encoding = { fffe: "utf-16le", feff: "utf-16be" }[start] ?? "utf-8";
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(buffer);
  } catch {
    return null;
  }
}

function toHtml(text) {
  const lines = text
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/\n$/, "")
    .split("\n");
  return lines
    .map((line) => {
      const words = line
        .replace(/[&<>]/g, (sign) => SIGNS[sign])
        .replaceAll("\t", TAB)
        // A web page shows one space where there are more, and none at the start or end of a line.
        .replace(/^ | $| (?= )/g, "\u00a0");
      return `<p>${words || "<br>"}</p>`;
    })
    .join("");
}

module.exports = { readText, toHtml };
