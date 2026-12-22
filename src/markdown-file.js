"use strict";

// Markdown files for Pages. The marks become real headings, lists, tables and notes.
// Nothing is fetched: a picture that is not inside the file is shown as its name.

const vm = require("node:vm");
const plainText = require("./plain-text-file");
const {
  normalizeLinkAddress,
  isSafePictureSource,
} = require("./pages-document-rules");

// The same limit as src/pages-running.js.
const LONGEST_NOTE = 5000;
const LONGEST_READ = 5000;
const MONO = `<span style="font-family: 'JetBrains Mono'">`;
// Marks without a Markdown sign of their own, which people write as web code.
const SIMPLE_TAG = /^<\/?(?:u|sub|sup|b|i|em|strong)>$/i;
const FRONT = /^---\n[\s\S]*?\n---(?:\n|$)/;

const escape = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
// Words may already hold signs written as &copy; or &lt;.
const words = (text) =>
  text
    .replace(/&(?!(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,31});)/gi, "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\n", " ");
const code = (line) =>
  `${MONO}${escape(line)
    .replaceAll("\t", " ".repeat(4))
    .replace(/^ | $| (?= )/g, "\u00a0")}</span>`;

function linkOf(address) {
  return /^(?:https?|mailto):/i.test(address)
    ? normalizeLinkAddress(address)
    : null;
}
const linked = (address, inside) =>
  linkOf(address)
    ? `<a href="${escape(linkOf(address))}">${inside}</a>`
    : inside;

const footnotes = [
  {
    name: "noteWords",
    level: "block",
    start: (text) => text.match(/^\[\^[^\]\s]{1,100}\]:/m)?.index,
    tokenizer(text) {
      const found =
        /^\[\^([^\]\s]{1,100})\]:[ \t]*([^\n]*(?:\n(?: {4}|\t)[^\n]*)*)(?:\n|$)/.exec(
          text,
        );
      if (!found) return undefined;
      const inside = found[2].replace(/\n(?: {4}|\t)/g, "\n").trim();
      return {
        type: "noteWords",
        raw: found[0],
        id: found[1],
        tokens: this.lexer.inlineTokens(inside),
      };
    },
  },
  {
    name: "note",
    level: "inline",
    start: (text) => text.indexOf("[^"),
    tokenizer(text) {
      const found = /^\[\^([^\]\s]{1,100})\]/.exec(text);
      return found ? { type: "note", raw: found[0], id: found[1] } : undefined;
    },
  },
];

/** The words of a note. Notes in Pages have no bold, links or pictures. */
function plain(tokens) {
  return tokens
    .map((token) => {
      if (token.type === "br") return "\n";
      return token.tokens?.length
        ? plain(token.tokens)
        : (token.text ?? token.raw);
    })
    .join("");
}

function writer(tokens) {
  const notes = new Map();
  for (const token of tokens)
    if (token.type === "noteWords") {
      const text = plain(token.tokens);
      if (text && text.length <= LONGEST_NOTE) notes.set(token.id, text);
    }
  const used = new Set();
  let count = 0;

  const INLINE = {
    text: (token) => (token.tokens ? inline(token.tokens) : words(token.text)),
    escape: (token) => escape(token.text),
    strong: (token) => `<strong>${inline(token.tokens)}</strong>`,
    em: (token) => `<em>${inline(token.tokens)}</em>`,
    del: (token) => `<s>${inline(token.tokens)}</s>`,
    codespan: (token) => code(token.text),
    br: () => "<br>",
    link: (token) => linked(token.href, inline(token.tokens)),
    image: (token) => {
      const name = token.text.slice(0, 200);
      return isSafePictureSource(token.href)
        ? `<img class="pages-picture" src="${token.href}" alt="${escape(name)}">`
        : linked(token.href, `[${escape(name) || "Picture"}]`);
    },
    html: (token) => {
      if (/^<br\s*\/?>$/i.test(token.raw)) return "<br>";
      return SIMPLE_TAG.test(token.raw)
        ? token.raw.toLowerCase()
        : escape(token.raw);
    },
    checkbox: () => "",
    note: (token) => {
      if (!notes.has(token.id)) return escape(token.raw);
      used.add(token.id);
      return `<sup class="pages-footnote" data-note="${escape(notes.get(token.id))}">${(count += 1)}</sup>`;
    },
  };
  const inline = (list = []) =>
    list
      .map((token) => (INLINE[token.type] ?? ((it) => escape(it.raw)))(token))
      .join("");

  /** The words of a list line, and the lists or other parts below them. */
  function item(it) {
    const tick = it.task ? (it.checked ? "\u2611 " : "\u2610 ") : "";
    const lines = [];
    const below = [];
    for (const token of it.tokens) {
      const isWords = ["text", "paragraph"].includes(token.type);
      if (isWords && !below.length) lines.push(inline(token.tokens));
      else if (!["space", "checkbox"].includes(token.type))
        below.push(isWords ? `<p>${inline(token.tokens)}</p>` : block(token));
    }
    return { line: tick + lines.join("<br>"), below: below.join("") };
  }
  function list(token) {
    const items = token.items.map(item);
    // Lists in Pages start at 1. Any other number is kept as typed words.
    if (token.ordered && token.start !== 1)
      return items
        .map(
          ({ line, below }, at) =>
            `<p>${Number(token.start) + at}. ${line}</p>${below}`,
        )
        .join("");
    const tag = token.ordered ? "ol" : "ul";
    return `<${tag}>${items.map(({ line, below }) => `<li>${line}${below}</li>`).join("")}</${tag}>`;
  }
  function table(token) {
    const row = (cells, tag) =>
      `<tr>${cells
        .map((cell, at) => {
          const align = token.align[at];
          return `<${tag}${align ? ` style="text-align: ${align}"` : ""}>${inline(cell.tokens)}</${tag}>`;
        })
        .join("")}</tr>`;
    const body = token.rows.map((cells) => row(cells, "td")).join("");
    return `<table><thead>${row(token.header, "th")}</thead>${body ? `<tbody>${body}</tbody>` : ""}</table>`;
  }

  const BLOCK = {
    space: () => "",
    def: () => "",
    heading: (token) => {
      const tag = `h${Math.min(3, token.depth)}`;
      return `<${tag}>${inline(token.tokens)}</${tag}>`;
    },
    paragraph: (token) => `<p>${inline(token.tokens)}</p>`,
    text: (token) =>
      `<p>${token.tokens ? inline(token.tokens) : words(token.text)}</p>`,
    code: (token) =>
      token.text
        .split("\n")
        .map((line) => `<p>${line ? code(line) : "<br>"}</p>`)
        .join(""),
    hr: () => "<hr>",
    blockquote: (token) => `<blockquote>${blocks(token.tokens)}</blockquote>`,
    list,
    table,
    html: (token) => plainText.toHtml(token.raw.trim()),
    noteWords: (token) =>
      used.has(token.id) ? "" : plainText.toHtml(token.raw.trim()),
  };
  const block = (token) =>
    (BLOCK[token.type] ?? ((it) => plainText.toHtml(it.raw)))(token);
  const blocks = (list) => list.map(block).join("");
  return blocks;
}

async function toHtml(written, limit = LONGEST_READ) {
  const text = written.replace(/\r\n?/g, "\n");
  const front = FRONT.exec(text)?.[0] ?? "";
  const { Marked } = await import("marked");
  const reader = new Marked({ gfm: true, extensions: footnotes });
  let html;
  try {
    const read = () => {
      const tokens = reader.lexer(text.slice(front.length));
      return writer(tokens)(tokens);
    };
    // A few odd files take minutes to follow, and Pages would stand still. This stops the reading in time.
    html = vm.runInNewContext("read()", { read }, { timeout: limit });
  } catch {
    // Too deeply nested or too slow to follow. The words are still there to read.
    return plainText.toHtml(written);
  }
  return (front ? plainText.toHtml(front) : "") + html || "<p><br></p>";
}

module.exports = { toHtml };
