"use strict";

// Brings the comments of a Word file into the page as Pages comments, with their replies.
// The converter does not say which words a comment is about. So the places are marked in a copy of the
// document part first, and the marks in the converted page become comments. A comment that cannot be
// placed with certainty is left out, and the usual message about comments stays.

const { readComment, writeComment } = require("./pages-review");

const OPEN = "\ue012";
const CLOSE = "\ue014";
const RESERVED = /[\ue012-\ue014]/;
const MARK = /\ue012([se])(\d{1,9})\ue014/g;
const MAX_WORDS = 5000;
const MAX_REPLIES = 100;
const MAX_COMMENTS = 2000;
const BLOCK_END = /^<\/(?:p|h[1-6]|li|td|th)>/;

const ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const character = (code) =>
  code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
    ? String.fromCodePoint(code)
    : "";
const decode = (words) =>
  words.replace(
    /&(?:#x([\da-f]{1,6})|#(\d{1,7})|(lt|gt|amp|quot|apos));/gi,
    (_, hex, code, name) =>
      name
        ? ENTITIES[name.toLowerCase()]
        : character(hex ? Number.parseInt(hex, 16) : Number(code)),
  );
const inAttribute = (words) =>
  words
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const valueOf = (tag, name) => {
  const found = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`).exec(tag);
  return found ? decode(found[1] ?? found[2]) : "";
};

function nameOf(tag) {
  const name = valueOf(tag, "w:author")
    .replace(/\p{Cc}/gu, " ")
    .trim()
    .slice(0, 80)
    .trim();
  return name || "Unknown";
}
function timeOf(tag) {
  const time = new Date(valueOf(tag, "w:date") || 0);
  return (Number.isFinite(time.getTime()) ? time : new Date(0)).toISOString();
}
const wordsOf = (xml) =>
  xml
    .split("</w:p>")
    .map((paragraph) =>
      [
        ...paragraph.matchAll(
          /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\b[^>]*>/g,
        ),
      ]
        .map(([, text, kind]) =>
          kind ? (kind === "tab" ? "\t" : "\n") : decode(text),
        )
        .join(""),
    )
    .join("\n")
    .trim()
    .slice(0, MAX_WORDS);

// Every comment by its number in the file, with replies inside the comment they answer.
function readWordComments(xml, extended) {
  const found = new Map();
  const byParagraph = new Map();
  let unread = 0;
  for (const [, tag, body] of xml.matchAll(
    /(<w:comment\s[^>]*?(?<!\/)>)([\s\S]*?)<\/w:comment>/g,
  )) {
    const id = valueOf(tag, "w:id");
    const text = wordsOf(body);
    if (!/^\d{1,9}$/.test(id) || !text || found.has(id)) {
      unread += 1;
      continue;
    }
    found.set(id, {
      id: `word-${id}`,
      by: nameOf(tag),
      at: timeOf(tag),
      text,
      done: false,
      replies: [],
    });
    const last = [...body.matchAll(/<w:p\s[^>]*>/g)].at(-1)?.[0] || "";
    const paragraph = valueOf(last, "w14:paraId");
    if (paragraph) byParagraph.set(paragraph.toUpperCase(), id);
  }
  const replies = new Map();
  for (const [tag] of (extended || "").matchAll(/<w15:commentEx\s[^>]*>/g)) {
    const idOf = (name) => byParagraph.get(valueOf(tag, name).toUpperCase());
    const id = idOf("w15:paraId");
    if (id === undefined) continue;
    found.get(id).done = /^(?:1|true|on)$/.test(valueOf(tag, "w15:done"));
    const parent = idOf("w15:paraIdParent");
    if (parent !== undefined && parent !== id) replies.set(id, parent);
  }
  for (const [id, parent] of replies) {
    // Word answers the first comment only. Anything else is kept as a comment of its own.
    const comment = found.get(parent);
    if (replies.has(parent) || comment.replies.length >= MAX_REPLIES) continue;
    const { by, at, text } = found.get(id);
    comment.replies.push({ by, at, text });
    found.delete(id);
  }
  for (const [id, comment] of found)
    if (!readComment(writeComment(comment))) {
      found.delete(id);
      unread += 1;
    }
  return { comments: found, unread };
}

const markRun = (kind, id) =>
  `<w:r><w:t>${OPEN}${kind}${id}${CLOSE}</w:t></w:r>`;

// Puts a mark where each comment starts and ends. Marks go only into paragraphs, after their settings.
function markDocument(xml, comments) {
  const ranged = new Set(
    [...xml.matchAll(/<w:commentRangeStart\s[^>]*>/g)].map(([tag]) =>
      valueOf(tag, "w:id"),
    ),
  );
  const parts = [];
  const open = [];
  let waiting = "";
  let at = 0;
  const pattern =
    /<w:p(?:\s[^>]*)?>(?:\s*<w:pPr\s*\/>|\s*<w:pPr(?:\s[^>]*)?>(?:(?!<w:pPrChange|<\/w:pPr>)[\s\S])*(?:<w:pPrChange[\s\S]*?<\/w:pPrChange>\s*)?<\/w:pPr>)?|<\/w:p>|<w:comment(RangeStart|RangeEnd|Reference)\s[^>]*>/g;
  for (const found of xml.matchAll(pattern)) {
    const [tag, kind] = found;
    const end = found.index + tag.length;
    if (tag === "</w:p>") {
      open.pop();
      continue;
    }
    if (!kind) {
      if (tag.endsWith("/>") && !tag.includes("<w:pPr")) continue;
      parts.push(xml.slice(at, end), waiting);
      open.push(parts.push("") - 1);
      waiting = "";
      at = end;
      continue;
    }
    const id = valueOf(tag, "w:id");
    if (!comments.has(id)) continue;
    if (kind === "Reference") {
      // A comment without a range is about the paragraph it stands in.
      if (!ranged.has(id) && open.length)
        parts[open.at(-1)] += markRun("s", id);
      continue;
    }
    const mark = markRun(kind === "RangeStart" ? "s" : "e", id);
    if (!open.length) {
      waiting += mark;
      continue;
    }
    parts.push(xml.slice(at, end), mark);
    at = end;
  }
  return parts.join("") + xml.slice(at);
}

// Turns the marks in the converted page into comments, and tells which comments found their words.
function placeComments(html, comments) {
  const ended = new Set(
    [...html.matchAll(MARK)]
      .filter(([, kind]) => kind === "e")
      .map(([, , id]) => id),
  );
  const active = new Set();
  const placed = new Set();
  const wrap = (content) => {
    let out = content;
    for (const id of active) {
      placed.add(id);
      out = `<span data-pages-comment="${inAttribute(writeComment(comments.get(id)))}">${out}</span>`;
    }
    return out;
  };
  // The number of a footnote belongs to the note, so it is passed over whole.
  const pattern =
    /<(\w+)\b[^>]*\bclass="pages-footnote"[^>]*>[\s\S]*?<\/\1>|<[^>]*>|\ue012[se]\d{1,9}\ue014|[^<\ue012]+/g;
  const page = html.replace(pattern, (part) => {
    if (part.startsWith(OPEN)) {
      const id = part.slice(2, -1);
      if (part[1] === "e") active.delete(id);
      else if (comments.has(id)) active.add(id);
      return "";
    }
    if (!part.startsWith("<")) return wrap(part);
    if (/^<img\b/.test(part)) return wrap(part);
    // Without an end, a comment stays inside the paragraph it starts in.
    if (BLOCK_END.test(part))
      for (const id of active) if (!ended.has(id)) active.delete(id);
    return part;
  });
  return {
    html: page.replace(/<span style="[^"]*"><\/span>/g, ""),
    placed: placed.size,
  };
}

const withoutMarks = (html) => html.replace(MARK, "");

// Takes the parts of a Word file as text: read(name) gives the part or null.
async function createWordComments(read, documentXml) {
  const xml = await read("word/comments.xml");
  if (!xml || RESERVED.test(documentXml)) return null;
  const { comments, unread } = readWordComments(
    xml,
    await read("word/commentsExtended.xml"),
  );
  if (!comments.size || comments.size > MAX_COMMENTS) return null;
  return {
    documentXml: markDocument(documentXml, comments),
    finish(html, maxBytes) {
      const page = placeComments(html, comments);
      if (Buffer.byteLength(page.html, "utf8") > maxBytes)
        return { html: withoutMarks(html), complete: false };
      return {
        html: page.html,
        complete: !unread && page.placed === comments.size,
      };
    },
  };
}

module.exports = {
  createWordComments,
  readWordComments,
  markDocument,
  placeComments,
};
