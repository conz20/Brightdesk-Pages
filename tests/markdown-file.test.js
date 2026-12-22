"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { toHtml } = require("../src/markdown-file");
const { openOfficeFile } = require("../src/file-service");
const { toMarkdown } = require("../src/pages-formats");

const MONO = `<span style="font-family: 'JetBrains Mono'">`;

test("headings, bold, italic, crossed out words and lines become real ones", async () => {
  assert.equal(await toHtml("# One\n\nTwo\n---\n"), "<h1>One</h1><h2>Two</h2>");
  // Pages has three levels of headings.
  assert.equal(await toHtml("##### Deep"), "<h3>Deep</h3>");
  assert.equal(
    await toHtml("a **b** *c* ~~d~~ `e  f`"),
    `<p>a <strong>b</strong> <em>c</em> <s>d</s> ${MONO}e\u00a0 f</span></p>`,
  );
  assert.equal(await toHtml("a\n\n---\n\nb"), "<p>a</p><hr><p>b</p>");
  assert.equal(await toHtml(""), "<p><br></p>");
});

test("lines that belong together are one paragraph, and a chosen line break stays", async () => {
  assert.equal(
    await toHtml("one\ntwo\r\n\r\nthree"),
    "<p>one two</p><p>three</p>",
  );
  assert.equal(
    await toHtml("one  \ntwo<br>three"),
    "<p>one<br>two<br>three</p>",
  );
});

test("lists keep their levels, ticks and numbers", async () => {
  assert.equal(
    await toHtml("- a\n  - b\n- c"),
    "<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>",
  );
  assert.equal(await toHtml("1. a\n\n2. b"), "<ol><li>a</li><li>b</li></ol>");
  assert.equal(
    await toHtml("- [ ] a\n- [x] b"),
    "<ul><li>\u2610 a</li><li>\u2611 b</li></ul>",
  );
  // A list in Pages starts at 1, so other numbers stay as they were typed.
  assert.equal(await toHtml("3. c\n4. d"), "<p>3. c</p><p>4. d</p>");
});

test("tables and quotes", async () => {
  assert.equal(
    await toHtml("| a | b |\n| --- | --: |\n| 1 | **2** |"),
    '<table><thead><tr><th>a</th><th style="text-align: right">b</th></tr></thead>' +
      '<tbody><tr><td>1</td><td style="text-align: right"><strong>2</strong></td></tr></tbody></table>',
  );
  assert.equal(await toHtml("> a\n> b"), "<blockquote><p>a b</p></blockquote>");
});

test("code keeps its lines and spaces, and its signs are not read as marks", async () => {
  assert.equal(
    await toHtml("```js\nif (a) {\n  # b\n```"),
    `<p>${MONO}if (a) {</span></p><p>${MONO}\u00a0 # b</span></p>`,
  );
});

test("only web and mail addresses become links", async () => {
  assert.equal(
    await toHtml("[a](https://example.com/x)"),
    '<p><a href="https://example.com/x">a</a></p>',
  );
  for (const address of [
    "javascript:alert(1)",
    "file:///etc/passwd",
    "other.md",
    "#top",
  ])
    assert.equal(await toHtml(`[a](${address})`), "<p>a</p>");
});

test("a picture inside the file is shown, and one from elsewhere is never fetched", async () => {
  const data = "data:image/png;base64,iVBORw0KGgo=";
  assert.equal(
    await toHtml(`![A "cat"](${data})`),
    `<p><img class="pages-picture" src="${data}" alt="A &quot;cat&quot;"></p>`,
  );
  assert.equal(
    await toHtml("![Cat](https://example.com/cat.png)"),
    '<p><a href="https://example.com/cat.png">[Cat]</a></p>',
  );
  assert.equal(await toHtml("![Cat](cat.png)"), "<p>[Cat]</p>");
  assert.equal(
    await toHtml("![](data:image/svg+xml;base64,AAAA)"),
    "<p>[Picture]</p>",
  );
});

test("web code in the file stays words", async () => {
  for (const code of [
    "<img src=x onerror=alert(1)>",
    "a <script>alert(1)</script> b",
    "<div onclick=x>\nhi\n</div>",
  ])
    assert.doesNotMatch((await toHtml(code)).replace(/<\/?p>|<br>/g, ""), /</);
  assert.equal(
    await toHtml("H<sub>2</sub>O &amp; &copy; & <"),
    "<p>H<sub>2</sub>O &amp; &copy; &amp; &lt;</p>",
  );
});

test("footnotes", async () => {
  assert.equal(
    await toHtml('a[^1] b\n\n[^1]: The "note" is *here*\n    and here'),
    '<p>a<sup class="pages-footnote" data-note="The &quot;note&quot; is here\nand here">1</sup> b</p>',
  );
  // Without its other half, each part stays as typed.
  assert.equal(await toHtml("a[^x]"), "<p>a[^x]</p>");
  assert.equal(await toHtml("a\n\n[^x]: words"), "<p>a</p><p>[^x]: words</p>");
});

test("the settings some programs put first stay as typed", async () => {
  assert.equal(
    await toHtml("---\ntitle: One\n---\n# Two"),
    "<p>---</p><p>title: One</p><p>---</p><h1>Two</h1>",
  );
});

test("a file nested too deeply to read still opens, as plain text", async () => {
  const html = await toHtml(`${">".repeat(20000)} a`);
  assert.match(html, /^<p>(&gt;)+ a<\/p>$/);
});

test("a file that takes too long to follow opens as plain text", async () => {
  const html = await toHtml("[".repeat(200000), 200);
  assert.equal(html, `<p>${"[".repeat(200000)}</p>`);
});

test("what Pages saves as Markdown opens again with the same marks", async () => {
  const written = toMarkdown([
    { type: "h2", runs: [{ text: "Plan * 1" }] },
    {
      type: "p",
      runs: [
        { text: "Some " },
        { text: "bold", bold: true },
        { footnote: "Why_not" },
      ],
    },
    { type: "li", list: "numbers", level: 0, runs: [{ text: "First" }] },
    { type: "li", list: "numbers", level: 1, runs: [{ text: "Inside" }] },
    { type: "li", list: "numbers", level: 0, runs: [{ text: "Second" }] },
  ]);
  assert.equal(
    await toHtml(written),
    '<h2>Plan * 1</h2><p>Some <strong>bold</strong><sup class="pages-footnote" data-note="Why_not">1</sup></p>' +
      "<ol><li>First<ol><li>Inside</li></ol></li><li>Second</li></ol>",
  );
});

test("Pages opens a Markdown file this way", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-markdown-"));
  try {
    const file = path.join(folder, "My notes.md");
    fs.writeFileSync(file, "# One\r\n\r\nTwo");
    const opened = await openOfficeFile(file, { product: "pages" });
    assert.deepEqual(opened, {
      kind: "pages",
      title: "My notes",
      html: "<h1>One</h1><p>Two</p>",
    });
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
