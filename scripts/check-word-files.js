#!/usr/bin/env node
"use strict";

// Opens every Word file in a folder in the real Pages window, saves it, opens it again and reports
// what changed. The files are only read; everything Pages saves goes to a temporary folder.
//
//   npm run check:word-files -- <folder> [--report <folder>]
//
// On Linux without a display, put `xvfb-run -a` in front. Private documents must stay out of this
// repository: the report repeats short pieces of their words, so keep it out too.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { summary, markdown } = require("./word-files/compare");

const SECONDS_FOR_ONE_FILE = 60;

function findWordFiles(folder) {
  return fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /\.docx$/i.test(entry.name) &&
        !entry.name.startsWith("~$"),
    )
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
    .map((file) => ({
      name: path.relative(folder, file).split(path.sep).join("/"),
      path: file,
    }));
}

const readLines = (file) =>
  fs.existsSync(file)
    ? fs
        .readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];

function runPages(files, folder) {
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile, { recursive: true });
  const job = {
    files,
    folder,
    profile,
    results: path.join(folder, "results.jsonl"),
    current: path.join(folder, "current.txt"),
  };
  const jobFile = path.join(folder, "job.json");
  fs.writeFileSync(jobFile, JSON.stringify(job));
  const args = [
    "--disable-gpu",
    path.join(__dirname, "word-files", "driver.js"),
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: (30 + files.length * SECONDS_FOR_ONE_FILE) * 1000,
    env: { ...process.env, HOME: profile, BRIGHTDESK_WORD_FILES_JOB: jobFile },
  });
  const current = fs.existsSync(job.current)
    ? fs.readFileSync(job.current, "utf8")
    : null;
  return { run, results: readLines(job.results), current };
}

function checkWordFiles(files) {
  const results = [];
  let left = files;
  while (left.length) {
    const folder = fs.mkdtempSync(
      path.join(os.tmpdir(), "brightdesk-word-files-"),
    );
    try {
      const { run, results: finished, current } = runPages(left, folder);
      results.push(...finished);
      left = left.slice(finished.length);
      if (!left.length) break;
      if (current !== left[0].name) {
        const lines = String(run.stderr || run.error || "").split("\n");
        throw new Error(
          `Pages could not be started (exit ${run.status}): ${lines.slice(-10).join("\n")}`,
        );
      }
      // This file closed Pages or never finished. It is written down, and the rest go on without it.
      results.push({
        name: left[0].name,
        stopped: run.error
          ? "Pages did not finish in time."
          : `Pages closed (exit ${run.status ?? run.signal}).`,
      });
      left = left.slice(1);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  }
  return results;
}

function main(args) {
  const at = args.indexOf("--report");
  const report = at < 0 ? null : args[at + 1];
  const [folder] = at < 0 ? args : args.toSpliced(at, 2);
  if (!folder || (at >= 0 && !report)) {
    console.error(
      "Use: npm run check:word-files -- <folder> [--report <folder>]",
    );
    return 2;
  }
  const files = findWordFiles(path.resolve(folder));
  if (!files.length) {
    console.error(`There are no .docx files in ${folder}.`);
    return 2;
  }
  const results = checkWordFiles(files);
  const words = markdown(results);
  console.log(words);
  if (report) {
    fs.mkdirSync(report, { recursive: true });
    fs.writeFileSync(
      path.join(report, "word-files.json"),
      `${JSON.stringify(results, null, 2)}\n`,
    );
    fs.writeFileSync(path.join(report, "word-files.md"), words);
  }
  const counts = summary(results);
  return counts.changed + counts.failed + counts.stopped ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { findWordFiles, checkWordFiles };
