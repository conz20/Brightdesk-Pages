"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { readText, toHtml } = require("../src/plain-text-file");
const { openOfficeFile } = require("../src/file-service");

async function open(name, bytes, options) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-text-"));
  try {
    fs.writeFileSync(path.join(folder, name), bytes);
    return await openOfficeFile(path.join(folder, name), options);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
const inPages = { product: "pages" };

test("each line is a paragraph, from Windows, macOS and Linux", () => {
  const wanted = "<p>One</p><p><br></p><p>Two</p>";
  for (const end of ["\r\n", "\r", "\n"]) {
    assert.equal(toHtml(`One${end}${end}Two${end}`), wanted);
    assert.equal(toHtml(`One${end}${end}Two`), wanted);
  }
  assert.equal(toHtml(""), "<p><br></p>");
});

test("spaces and tabs keep their place, and one space between words stays a normal space", () => {
  const show = (text) => toHtml(text).replaceAll("\u00a0", "_");
  assert.equal(show("a b  c"), "<p>a b_ c</p>");
  assert.equal(show("  in"), "<p>_ in</p>");
  assert.equal(show("\tin "), "<p>___ in_</p>");
});

test("text that looks like a web page stays text", () => {
  assert.equal(
    toHtml("<img src=x onerror=alert(1)> & more"),
    "<p>&lt;img src=x onerror=alert(1)&gt; &amp; more</p>",
  );
});

test("UTF-8 and the Unicode files of Windows are read, and anything unsure is refused", () => {
  const words = "Größe – 你好 😀";
  const little = Buffer.from(`\ufeff${words}`, "utf16le");
  for (const bytes of [
    Buffer.from(words),
    Buffer.from(`\ufeff${words}`),
    little,
    Buffer.from(little).swap16(),
  ])
    assert.equal(readText(bytes), words);
  assert.equal(readText(Buffer.from([0x47, 0x72, 0xf6, 0xdf, 0x65])), null);
});

test("Pages opens text and Markdown files with their lines", async () => {
  for (const name of ["My notes.txt", "My notes.md"]) {
    const opened = await open(name, "One\r\nTwo", inPages);
    assert.equal(opened.kind, "pages");
    assert.equal(opened.title, "My notes");
    assert.equal(opened.html, "<p>One</p><p>Two</p>");
  }
  assert.equal(
    (await open("a.html", "<h1>One</h1>", inPages)).html,
    "<h1>One</h1>",
  );
  // Outside Pages a text file is still a note.
  assert.equal((await open("a.txt", "One")).kind, "notes");
});

test("a file that grows too large when it is opened is refused", async () => {
  await assert.rejects(
    open("lines.txt", "\n".repeat(3 * 1024 * 1024), inPages),
    /10 MB text limit/,
  );
});
