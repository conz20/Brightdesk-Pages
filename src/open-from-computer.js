"use strict";

// Files opened from the computer itself: by double-clicking one, with "Open with", or by dropping one on
// the program. Windows and Linux start the program with the name of the file. macOS sends it to the program.

const path = require("node:path");
const { fileURLToPath } = require("node:url");

const PAGES_FILE_TYPES = Object.freeze([
  "docx",
  "doc",
  "dot",
  "bdesk",
  "tex",
  "txt",
  "md",
  "html",
]);
const MAX_PATH_LENGTH = 32_767;

function readPath(value, folder) {
  if (typeof value !== "string" || !value || value.length > MAX_PATH_LENGTH)
    return null;
  if (value.startsWith("-") || value.includes("\0")) return null;
  let name = value;
  if (/^file:/i.test(value)) {
    try {
      name = fileURLToPath(value);
    } catch {
      return null;
    }
  } else if (/^[a-z][a-z0-9+.-]+:\/\//i.test(value)) return null;
  const type = path.extname(name).slice(1).toLowerCase();
  return PAGES_FILE_TYPES.includes(type) ? path.resolve(folder, name) : null;
}

/** The file named when the program was started. Pages has one document open, so the last one counts. */
function findFile(values, folder = process.cwd()) {
  return (
    (Array.isArray(values) ? values : [])
      .map((value) => readPath(value, folder))
      .findLast(Boolean) ?? null
  );
}

/** Keeps the file that was asked for until the window is ready to open it. */
function createWaitingFile() {
  let waiting = null;
  return Object.freeze({
    ask(values, folder) {
      waiting = findFile(values, folder) ?? waiting;
    },
    isWaiting: () => waiting !== null,
    take() {
      const file = waiting;
      waiting = null;
      return file;
    },
  });
}

module.exports = { PAGES_FILE_TYPES, findFile, createWaitingFile };
