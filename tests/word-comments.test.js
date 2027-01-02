"use strict";

// Comments in a Word file become Pages comments, on the same words, with their replies.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const docx = require("docx");
const JSZip = require("jszip");
const { openOfficeFile } = require("../src/file-service");
const { withoutSpacing } = require("./without-spacing");
const { readComment } = require("../src/pages-review");
const {
  createWordComments,
  readWordComments,
  markDocument,
  placeComments,
} = require("../src/word-comments");

const NOT_SHOWN = "Comments are not shown.";
const AT = "2026-12-30T09:15:00.000Z";

// Opens a Word file made of these paragraphs, after its parts were changed.
async function openWord(children, comments, change = () => {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pages-comments-"));
  try {
    const file = path.join(folder, "comments.docx");
    const document = new docx.Document({
      comments: { children: comments },
      sections: [{ children }],
    });
    const zip = await JSZip.loadAsync(await docx.Packer.toBuffer(document));
    await change(zip);
    fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
    const opened = await openOfficeFile(file, { product: "pages" });
    return { ...opened, html: withoutSpacing(opened.html) };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const said = (id, author, text) => ({
  id,
  author,
  date: new Date(AT),
  children: [new docx.Paragraph(text)],
});
const start = (id) => new docx.CommentRangeStart(id);
const end = (id) => [
  new docx.CommentRangeEnd(id),
  new docx.TextRun({ children: [new docx.CommentReference(id)] }),
];
const decode = (words) =>
  words
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
// Each commented piece of the page, with the comment it carries.
const commented = (html) =>
  [
    ...html.matchAll(
      /<span data-pages-comment="([^"]*)">((?:(?!<\/?span)[\s\S])*)<\/span>/g,
    ),
  ].map(([, comment, words]) => ({
    words,
    comment: readComment(decode(comment)),
  }));

test("a comment opens on its own words, with its writer and time", async () => {
  const { html, importWarnings } = await openWord(
    [
      new docx.Paragraph({
        children: [
          new docx.TextRun("Costs "),
          start(0),
          new docx.TextRun("rose fast"),
          ...end(0),
          new docx.TextRun(" in May"),
        ],
      }),
    ],
    [said(0, "Ada Byron", "Is that right?")],
  );

  assert.deepEqual(commented(html), [
    {
      words: "rose fast",
      comment: {
        id: "word-0",
        by: "Ada Byron",
        at: AT,
        text: "Is that right?",
        done: false,
        replies: [],
      },
    },
  ]);
  assert.equal(
    html.replace(/<[^>]*>/g, ""),
    "Costs rose fast in May",
    "no marks are left in the words",
  );
  assert.ok(!importWarnings.includes(NOT_SHOWN));
});

test("a comment over two paragraphs, and two comments on the same words, are kept", async () => {
  const { html } = await openWord(
    [
      new docx.Paragraph({
        children: [start(0), start(1), new docx.TextRun("One"), ...end(1)],
      }),
      new docx.Paragraph({ children: [new docx.TextRun("Two"), ...end(0)] }),
      new docx.Paragraph("Three"),
    ],
    [said(0, "Ada", "Both"), said(1, "Bob", "First only")],
  );

  const marks = html.match(/word-\d(?=&quot;)/g);
  assert.deepEqual(marks.sort(), ["word-0", "word-0", "word-1"]);
  assert.match(html, /<p>(?:(?!word-)[\s\S])*Three/);
});

test("names and words of a comment cannot add anything to the page", async () => {
  const { html } = await openWord(
    [
      new docx.Paragraph({
        children: [start(0), new docx.TextRun("Safe"), ...end(0)],
      }),
    ],
    [said(0, '"><img src=x onerror=alert(1)>', "</span><script>x</script>")],
  );

  assert.doesNotMatch(html, /<img|<script/);
  assert.equal(
    commented(html)[0].comment.text,
    "</span><script>x</script>",
    "they stay ordinary words",
  );
});

test("a comment that cannot be read keeps the message that it is not shown", async () => {
  const { html, importWarnings } = await openWord(
    [
      new docx.Paragraph({
        children: [start(0), new docx.TextRun("Words"), ...end(0)],
      }),
    ],
    [said(0, "Ada", "")],
  );

  assert.deepEqual(commented(html), []);
  assert.ok(importWarnings.includes(NOT_SHOWN));
});

const wordComment = (id, paragraph, text) =>
  `<w:comment w:id="${id}" w:author="Ada" w:date="2026-12-30T09:15:00Z"><w:p w14:paraId="${paragraph}"><w:r><w:t>${text}</w:t></w:r></w:p></w:comment>`;

test("replies go inside the comment they answer, and a finished one stays finished", () => {
  const { comments, unread } = readWordComments(
    `<w:comments>${wordComment(1, "0000000A", "Why?")}${wordComment(2, "0000000B", "Because &amp; so")}</w:comments>`,
    '<w15:commentsEx><w15:commentEx w15:paraId="0000000A" w15:done="1"/><w15:commentEx w15:paraId="0000000B" w15:paraIdParent="0000000A" w15:done="0"/></w15:commentsEx>',
  );

  assert.equal(unread, 0);
  assert.deepEqual([...comments.keys()], ["1"]);
  const comment = comments.get("1");
  assert.equal(comment.done, true);
  assert.deepEqual(comment.replies, [
    { by: "Ada", at: AT, text: "Because & so" },
  ]);
});

test("replies that answer each other are kept as comments, not lost", () => {
  const { comments } = readWordComments(
    `<w:comments>${wordComment(1, "0000000A", "One")}${wordComment(2, "0000000B", "Two")}</w:comments>`,
    '<x><w15:commentEx w15:paraId="0000000A" w15:paraIdParent="0000000B"/><w15:commentEx w15:paraId="0000000B" w15:paraIdParent="0000000A"/></x>',
  );

  assert.deepEqual([...comments.keys()], ["1", "2"]);
});

const known = new Map([
  [
    "7",
    { id: "word-7", by: "Ada", at: AT, text: "Note", done: false, replies: [] },
  ],
]);
const mark = (kind) => `<w:r><w:t>\ue012${kind}7\ue014</w:t></w:r>`;

test("marks go after the settings of a paragraph, also when a comment starts between paragraphs", () => {
  const settings =
    "<w:pPr><w:pPrChange><w:pPr><w:b/></w:pPr></w:pPrChange></w:pPr>";

  assert.equal(
    markDocument(
      `<w:commentRangeStart w:id="7"/><w:p>${settings}<w:r/></w:p><w:p/><w:p a="b"/><w:commentRangeEnd w:id="7"/><w:p><w:r/></w:p>`,
      known,
    ),
    `<w:commentRangeStart w:id="7"/><w:p>${settings}${mark("s")}<w:r/></w:p><w:p/><w:p a="b"/><w:commentRangeEnd w:id="7"/><w:p>${mark("e")}<w:r/></w:p>`,
  );
});

test("a comment without a range is about its paragraph only", () => {
  const xml = markDocument(
    '<w:p><w:r><w:t>One</w:t></w:r><w:r><w:commentReference w:id="7"/></w:r></w:p>',
    known,
  );
  assert.ok(xml.startsWith(`<w:p>${mark("s")}`));

  const { html, placed } = placeComments(
    "<p>\ue012s7\ue014One</p><p>Two</p>",
    known,
  );
  assert.equal(placed, 1);
  assert.deepEqual(
    commented(html).map(({ words }) => words),
    ["One"],
  );
});

test("a comment on a picture is kept, and one on a note number leaves the note alone", () => {
  const { html } = placeComments(
    '<p>\ue012s7\ue014<img class="pages-picture"><span class="pages-footnote" title="x">1</span>\ue012e7\ue014</p>',
    known,
  );

  assert.match(
    html,
    /<span data-pages-comment="[^"]*"><img class="pages-picture"><\/span><span class="pages-footnote" title="x">1<\/span>/,
  );
});

test("comments are left out when they do not fit, and no marks stay behind", async () => {
  const comments = await createWordComments(
    async (name) =>
      name === "word/comments.xml"
        ? `<w:comments>${wordComment(7, "0000000A", "Note")}</w:comments>`
        : null,
    "<w:p/>",
  );

  assert.deepEqual(
    comments.finish("<p>\ue012s7\ue014One\ue012e7\ue014</p>", 20),
    {
      html: "<p>One</p>",
      complete: false,
    },
  );
});

test("a file that already uses the signs of the marks is not marked", async () => {
  const read = async () =>
    `<w:comments>${wordComment(7, "0000000A", "Note")}</w:comments>`;
  assert.equal(await createWordComments(read, "<w:t>\ue012</w:t>"), null);
});
