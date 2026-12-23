"use strict";

// Asks the computer's own virus scanner to check one file, where one is installed.
// Windows: Microsoft Defender's command-line scanner. macOS and Linux: ClamAV's clamscan, if the person installed it.
// Nothing here goes online: the scanner is run with the file's path only, and Brightdesk never updates it.
// A clean result means only that this scanner found nothing; it is never a promise that a file is safe.

const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const SCAN_TIMEOUT_MS = 120_000;

function defenderPath(env = process.env) {
  const programFiles = env.ProgramFiles || "C:\\Program Files";
  return path.win32.join(programFiles, "Windows Defender", "MpCmdRun.exe");
}

function findOnPath(name, env = process.env) {
  const folders = String(env.PATH || "")
    .split(path.delimiter)
    .filter(Boolean);
  const extra =
    process.platform === "darwin"
      ? ["/opt/homebrew/bin", "/usr/local/bin"]
      : [];
  for (const folder of [...folders, ...extra]) {
    const candidate = path.join(folder, name);
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // Not in this folder.
    }
  }
  return null;
}

// Which scanner this computer has: { name, program, args(file) } or null.
function findScanner({
  platform = process.platform,
  env = process.env,
  exists = (file) => fs.existsSync(file),
  which = findOnPath,
} = {}) {
  if (platform === "win32") {
    const program = defenderPath(env);
    if (exists(program)) {
      return {
        name: "Microsoft Defender",
        program,
        args: (file) => [
          "-Scan",
          "-ScanType",
          "3",
          "-File",
          file,
          "-DisableRemediation",
        ],
        threatCodes: [2],
      };
    }
    return null;
  }
  const program = which("clamscan", env);
  if (program)
    return {
      name: "ClamAV",
      program,
      args: (file) => ["--no-summary", "--stdout", file],
      threatCodes: [1],
    };
  return null;
}

function runProgram(program, args, timeout) {
  return new Promise((resolve) => {
    execFile(
      program,
      args,
      { timeout, windowsHide: true, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        if (!error) return resolve({ code: 0, output: String(stdout || "") });
        resolve({
          code: typeof error.code === "number" ? error.code : null,
          killed: Boolean(error.killed),
          output: String(stdout || ""),
        });
      },
    );
  });
}

// Result: { status: 'clean' | 'threat' | 'unavailable' | 'error', scanner, detail }.
async function scanFile(
  filePath,
  { scanner = findScanner(), run = runProgram, timeout = SCAN_TIMEOUT_MS } = {},
) {
  if (!scanner)
    return {
      status: "unavailable",
      scanner: null,
      detail: "No virus scanner was found on this computer.",
    };
  const result = await run(scanner.program, scanner.args(filePath), timeout);
  if (result.code === 0)
    return {
      status: "clean",
      scanner: scanner.name,
      detail: `${scanner.name} found nothing.`,
    };
  if (scanner.threatCodes.includes(result.code)) {
    return {
      status: "threat",
      scanner: scanner.name,
      detail: `${scanner.name} reported a threat in this file.`,
    };
  }
  return {
    status: "error",
    scanner: scanner.name,
    detail: result.killed
      ? `${scanner.name} took too long to check this file.`
      : `${scanner.name} could not check this file.`,
  };
}

module.exports = { findScanner, scanFile, SCAN_TIMEOUT_MS };
