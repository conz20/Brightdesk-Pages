// Turns a problem with opening or saving a file into words that say what happened and what to do.
(function attachBrightdeskFileProblems() {
  const DAMAGED =
    "This file is damaged or is not a document Pages can read. It was not opened, and your current document has not changed.";
  const TOO_LARGE =
    "This file is too large for Pages to open. Your current document has not changed.";
  const MISSING =
    "This file could not be found. It may have been moved, renamed or deleted.";
  const IN_USE =
    "This file is being used by another program, or you do not have permission to use it. Close the other program, or choose another place, and try again.";
  const DISK_FULL =
    "There is not enough space left on this disk to save the file. Make some room, or choose another place, and try again.";

  const ANY_FILE = [
    [/^(?:EACCES|EPERM|EBUSY|EROFS)\b/, IN_USE],
    [/^ENOENT\b/, MISSING],
    [/^ENOSPC\b/, DISK_FULL],
  ];
  // Only for opening. The same words about a document being saved would not be true.
  const OPENED_FILE = [
    [
      /^(?:This file is over the \d+ MB|The imported document exceeds|The DOCX package exceeds|This Brightdesk project exceeds)/,
      TOO_LARGE,
    ],
    [
      /^(?:The DOCX (?:ZIP )?package |Multi-disk DOCX |This DOCX file is |This imported file is not |This Brightdesk project (?:file )?(?:is not|has an) )/,
      DAMAGED,
    ],
  ];

  // The part of Pages that reads files puts its own technical words in front of each problem.
  const plain = (error) =>
    String(error?.message || error || "")
      .replace(/^Error invoking remote method '[^']*': /, "")
      .replace(/^\w*Error: /, "");

  function explain(start, error, problems) {
    const message = plain(error);
    const found = problems.find(([match]) => match.test(message));
    return found ? found[1] : `${start}: ${message}`;
  }

  window.BrightdeskFileProblems = {
    opening: (start, error) =>
      explain(start, error, [...ANY_FILE, ...OPENED_FILE]),
    saving: (start, error) => explain(start, error, ANY_FILE),
  };
})();
