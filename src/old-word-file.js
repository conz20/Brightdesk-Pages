// Reads old Word documents (.doc, Word 97 to 2003) into the same simple HTML that other files are opened as.
'use strict';

const { openOldOfficeFile } = require('./old-office-file');

const MOST_LETTERS = 5_000_000;
const damaged = () => new Error('This Word file is damaged, so Pages cannot open it.');
const escape = words => String(words).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);

// Changes are written one after another: a number that says what changes, and its new value.
const SIZES = [1, 1, 2, 4, 2, 2, 0, 3];
function* changesIn(data) {
  let at = 0;
  while (at + 2 <= data.length) {
    const name = data.readUInt16LE(at);
    at += 2;
    let size = SIZES[name >> 13];
    if (!size) {
      if (at >= data.length) return;
      if (name === 0xd608) {
        if (at + 2 > data.length) return;
        size = data.readUInt16LE(at) + 1;
      } else size = data[at] + 1;
    }
    if (at + size > data.length) return;
    yield [name, data.subarray(at, at + size)];
    at += size;
  }
}
const JUSTIFY = { 1: 'center', 2: 'right', 3: 'justify', 4: 'justify' };
const FLAGS = {
  0x0835: 'bold',
  0x0836: 'italic',
  0x0837: 'strike',
  0x083c: 'hidden',
  0x0855: 'special'
};
function changeText(look, changes) {
  const next = { ...look };
  for (const [name, value] of changesIn(changes)) {
    if (FLAGS[name]) {
      const flag = FLAGS[name];
      // 128 means "as the style says", and 129 the opposite of it.
      next[flag] = value[0] === 0x80 ? Boolean(look[flag]) : value[0] === 0x81 ? !look[flag] : value[0] === 1;
    } else if (name === 0x2a3e) next.underline = value[0] !== 0 && value[0] !== 5;
    else if (name === 0x4a43) next.size = value.readUInt16LE(0) / 2;
    else if (name === 0x2a48) next.raised = ['', 'sup', 'sub'][value[0]] || '';
    else if (name === 0x4a4f) next.font = value.readUInt16LE(0);
    else if (name === 0x6870) next.colour = value[3] === 0xff ? '' : value.toString('hex', 0, 3);
    else if (name === 0x6a03) next.picture = value.readUInt32LE(0);
  }
  return next;
}
function changeParagraph(look, changes) {
  const next = { ...look };
  for (const [name, value] of changesIn(changes)) {
    if (name === 0x2403 || name === 0x2461) next.align = JUSTIFY[value[0]] || '';
    else if (name === 0x2416) next.inTable = value[0] === 1;
    else if (name === 0x2417) next.rowEnd = value[0] === 1;
    else if (name === 0x2407) next.newPage = value[0] === 1;
    else if (name === 0x460b) next.list = value.readUInt16LE(0);
    else if (name === 0x260a) next.level = value[0];
  }
  return next;
}

/* ---------- the parts of the file ---------- */
function readPieces(table, from, length) {
  const data = table.subarray(from, from + length);
  let at = 0;
  while (data[at] === 1) at += 3 + data.readUInt16LE(at + 1);
  if (data[at] !== 2) throw damaged();
  const size = data.readUInt32LE(at + 1);
  const list = data.subarray(at + 5, at + 5 + size);
  const count = (list.length - 4) / 12;
  if (!Number.isInteger(count) || count < 1) throw damaged();
  return Array.from({ length: count }, (_, index) => {
    const place = list.readUInt32LE((count + 1) * 4 + index * 8 + 2);
    const isSmall = (place & 0x40000000) !== 0;
    return {
      from: list.readUInt32LE(index * 4),
      to: list.readUInt32LE((index + 1) * 4),
      at: isSmall ? (place & 0x3fffffff) / 2 : place,
      step: isSmall ? 1 : 2
    };
  });
}
// Looks are kept on pages of 512 bytes. Each answer says where in the file it begins and ends.
function readLooks(main, table, from, length, isParagraph) {
  const list = table.subarray(from, from + length);
  const count = Math.floor((list.length - 4) / 8);
  const found = [];
  for (let index = 0; index < count; index += 1) {
    const place = (list.readUInt32LE((count + 1) * 4 + index * 4) & 0x3fffff) * 512;
    const page = main.subarray(place, place + 512);
    if (page.length < 512) throw damaged();
    const runs = page[511];
    const wide = isParagraph ? 13 : 1;
    for (let run = 0; run < runs; run += 1) {
      let at = page[(runs + 1) * 4 + run * wide] * 2;
      let look = { style: 0, changes: Buffer.alloc(0) };
      if (at && isParagraph) {
        let size = page[at] * 2 - 1;
        at += 1;
        if (page[at - 1] === 0) {
          size = page[at] * 2;
          at += 1;
        }
        const inside = page.subarray(at, Math.min(511, at + size));
        if (inside.length >= 2) look = { style: inside.readUInt16LE(0), changes: inside.subarray(2) };
      } else if (at)
        look = {
          changes: page.subarray(at + 1, Math.min(511, at + 1 + page[at]))
        };
      found.push({
        from: page.readUInt32LE(run * 4),
        to: page.readUInt32LE((run + 1) * 4),
        ...look
      });
    }
  }
  return found.sort((one, two) => one.from - two.from);
}
function readStyles(table, from, length) {
  const data = table.subarray(from, from + length);
  if (data.length < 6) return [];
  const start = 2 + data.readUInt16LE(0);
  const count = data.readUInt16LE(2);
  const base = data.readUInt16LE(4);
  const styles = [];
  let at = start;
  for (let index = 0; index < count && at + 2 <= data.length; index += 1) {
    const size = data.readUInt16LE(at);
    const one = data.subarray(at + 2, at + 2 + size);
    at += 2 + size;
    if (one.length < base + 2) {
      styles.push(null);
      continue;
    }
    const kind = one.readUInt16LE(2) & 15;
    let place = base + 2 + one.readUInt16LE(base) * 2 + 2;
    const parts = [];
    for (let part = 0; part < (one.readUInt16LE(4) & 15) && place + 2 <= one.length; part += 1) {
      const long = one.readUInt16LE(place);
      parts.push(one.subarray(place + 2, place + 2 + long));
      place += 2 + long + (long % 2);
    }
    styles.push({
      number: one.readUInt16LE(0) & 0xfff,
      base: one.readUInt16LE(2) >> 4,
      paragraph: kind === 1 ? (parts[0] || Buffer.alloc(0)).subarray(2) : Buffer.alloc(0),
      text: (kind === 1 ? parts[1] : parts[0]) || Buffer.alloc(0)
    });
  }
  const known = new Map();
  const whole = (index, depth = 0) => {
    const style = styles[index];
    if (!style || depth > 12) return { paragraph: {}, text: {} };
    if (!known.has(index)) {
      const under = style.base === 0xfff ? { paragraph: {}, text: {} } : whole(style.base, depth + 1);
      known.set(index, {
        number: style.number,
        paragraph: changeParagraph(under.paragraph, style.paragraph),
        text: changeText(under.text, style.text)
      });
    }
    return known.get(index);
  };
  return styles.map((_, index) => whole(index));
}
function readFonts(table, from, length) {
  const data = table.subarray(from, from + length);
  if (data.length < 4) return [];
  const names = [];
  let at = 4;
  for (let index = 0; index < data.readUInt16LE(0) && at < data.length; index += 1) {
    const size = data[at];
    names.push(
      data
        .toString('utf16le', at + 40, at + 1 + size)
        .split('\0')[0]
        .trim()
    );
    at += 1 + size;
  }
  return names;
}
// For every list, whether each of its levels counts or shows a sign.
function readLists(table, lists, uses) {
  const data = table.subarray(lists.from, lists.from + lists.size);
  if (data.length < 2) return [];
  const count = data.readUInt16LE(0);
  const kinds = new Map();
  let at = lists.from + lists.size;
  for (let index = 0; index < count && 2 + (index + 1) * 28 <= data.length; index += 1) {
    const place = 2 + index * 28;
    const levels = data[place + 26] & 1 ? 1 : 9;
    const signs = [];
    for (let level = 0; level < levels && at + 28 <= table.length; level += 1) {
      signs.push(table[at + 4] === 23 ? 'ul' : 'ol');
      at += 28 + table[at + 24] + table[at + 25];
      if (at + 2 > table.length) break;
      at += 2 + table.readUInt16LE(at) * 2;
    }
    kinds.set(data.readInt32LE(place), signs);
  }
  const used = table.subarray(uses.from, uses.from + uses.size);
  if (used.length < 4) return [];
  return Array.from(
    {
      length: Math.min(used.readUInt32LE(0), Math.floor((used.length - 4) / 16))
    },
    (_, index) => kinds.get(used.readInt32LE(4 + index * 16)) || []
  );
}

/* ---------- pictures ---------- */
const PICTURES = [
  ['png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ['jpeg', Buffer.from([0xff, 0xd8, 0xff])]
];
function readPicture(data, place) {
  if (!data || place + 68 > data.length) return null;
  const part = data.subarray(place, place + data.readUInt32LE(place));
  if (part.length < 68) return null;
  for (const [kind, mark] of PICTURES) {
    const at = part.indexOf(mark, 68);
    if (at < 0) continue;
    // The size of the picture stands in front of it, as the length of its own part.
    let bytes = part.subarray(at);
    for (const head of [25, 41]) {
      if (at < head) continue;
      const name = part.readUInt16LE(at - head + 2);
      const size = part.readUInt32LE(at - head + 4) - (head - 8);
      if (name >= 0xf01a && name <= 0xf02a && size > 0 && size <= bytes.length) {
        bytes = bytes.subarray(0, size);
        break;
      }
    }
    const size = (goal, share) => Math.round((part.readUInt16LE(goal) * (part.readUInt16LE(share) || 1000)) / 1000 / 15);
    return {
      source: `data:image/${kind};base64,${bytes.toString('base64')}`,
      width: Math.max(8, Math.min(1200, size(28, 32))),
      height: Math.max(8, Math.min(1600, size(30, 34)))
    };
  }
  return null;
}

/* ---------- writing it as a page ---------- */
const HEADINGS = { 1: 'h1', 2: 'h2', 3: 'h3' };
function writeRun(words, look, fonts, isPlain) {
  let out = escape(words).replaceAll('\t', '&#9;').replaceAll('\v', '<br>');
  if (!isPlain) {
    const font = fonts[look.font];
    if (look.size >= 1 && look.size <= 400) out = `<span style="font-size: ${look.size}pt">${out}</span>`;
    if (font && /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u.test(font)) out = `<span style="font-family: '${font}'">${out}</span>`;
  }
  if (look.colour && look.colour !== '000000') out = `<span style="color: #${look.colour}">${out}</span>`;
  if (look.raised) out = `<${look.raised}>${out}</${look.raised}>`;
  if (look.strike) out = `<s>${out}</s>`;
  if (look.underline) out = `<u>${out}</u>`;
  if (look.italic) out = `<em>${out}</em>`;
  return look.bold && !isPlain ? `<strong>${out}</strong>` : out;
}

function readOldWord(buffer) {
  const file = openOldOfficeFile(buffer);
  const main = file.stream('WordDocument');
  if (!main || main.length < 0x300 || main.readUInt16LE(0) !== 0xa5ec) throw new Error('This file is not a Word document.');
  if (main.readUInt16LE(2) < 0xc1) throw new Error('This document was made before Word 97. Open it in LibreOffice and save it as a newer Word file first.');
  const flags = main.readUInt16LE(10);
  if (flags & 0x0100) throw new Error('This old Word file has a password, and Pages cannot open it. Take the password off in Word first.');
  const table = file.stream(flags & 0x0200 ? '1Table' : '0Table');
  if (!table) throw damaged();
  const data = file.stream('Data');
  const part = number => ({
    from: main.readUInt32LE(0x9a + number * 8),
    size: main.readUInt32LE(0x9e + number * 8)
  });
  const read = (number, use) => use(table, part(number).from, part(number).size);
  const count = main.readUInt32LE(0x4c);
  if (count > MOST_LETTERS) throw new Error('This document is too long to open.');
  const pieces = read(33, readPieces);
  const styles = read(1, readStyles);
  const fonts = read(15, readFonts);
  const lists = readLists(table, part(73), part(74));
  const paragraphs = readLooks(main, table, part(13).from, part(13).size, true);
  const runs = readLooks(main, table, part(12).from, part(12).size, false);

  // All letters with their place in the file, because looks are kept by place.
  let text = '';
  const places = new Uint32Array(count);
  for (const piece of pieces) {
    const long = Math.min(piece.to, count) - piece.from;
    if (long <= 0) continue;
    const bytes = main.subarray(piece.at, piece.at + long * piece.step);
    if (bytes.length < long * piece.step || text.length !== piece.from) throw damaged();
    text += piece.step === 1 ? new TextDecoder('windows-1252').decode(bytes) : bytes.toString('utf16le');
    for (let index = 0; index < long; index += 1) places[piece.from + index] = piece.at + index * piece.step;
  }
  const finder = looks => {
    let last = 0;
    return place => {
      if (!(looks[last]?.from <= place && place < looks[last]?.to)) {
        let [low, high] = [0, looks.length - 1];
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          if (looks[middle].from <= place) low = middle;
          else high = middle - 1;
        }
        last = low;
      }
      return looks[last]?.from <= place && place < looks[last]?.to ? looks[last] : null;
    };
  };
  const [paragraphAt, runAt] = [finder(paragraphs), finder(runs)];

  const blocks = [];
  const lost = new Set();
  const fields = [];
  let from = 0;
  for (let at = 0; at < text.length; at += 1) {
    const sign = text[at];
    if (sign !== '\r' && sign !== '\x07' && sign !== '\f') continue;
    const found = paragraphAt(places[at]);
    const style = styles[found?.style] || { paragraph: {}, text: {} };
    const look = changeParagraph(style.paragraph, found?.changes || Buffer.alloc(0));
    const isPlain = style.number >= 1 && style.number <= 9;
    let html = '';
    let words = '';
    let now = null;
    let nowRun = null;
    const flush = () => {
      if (words && now && !now.hidden) html += writeRun(words, now, fonts, isPlain);
      words = '';
    };
    for (let index = from; index < at; index += 1) {
      const run = runAt(places[index]);
      if (run !== nowRun || !now) {
        flush();
        nowRun = run;
        now = changeText(style.text, run?.changes || Buffer.alloc(0));
      }
      const letter = text[index];
      const field = fields.at(-1);
      if (letter === '\x13') {
        flush();
        fields.push({ order: '', isShown: false });
      } else if (letter === '\x14' && field) {
        flush();
        field.isShown = true;
        const link = /^\s*HYPERLINK\s+(?:\\\w\s+)*"([^"]+)"/i.exec(field.order)?.[1];
        if (link && /^(?:https?|mailto):/i.test(link)) {
          html += `<a href="${escape(link)}">`;
          field.close = '</a>';
        }
      } else if (letter === '\x15' && field) {
        flush();
        html += field.close || '';
        fields.pop();
      } else if (field && !field.isShown) field.order += letter;
      else if (letter === '\x01' && now.special) {
        flush();
        const picture = now.picture === undefined ? null : readPicture(data, now.picture);
        if (picture) html += `<img class="pages-picture" src="${picture.source}" alt="Picture" width="${picture.width}" height="${picture.height}">`;
        else lost.add('pictures in an old format');
      } else if (letter === '\x08' || letter === '\x01') lost.add('drawings');
      else if (letter === '\x02') lost.add('footnotes');
      else if (letter === '\x05') lost.add('comments');
      else if (letter === '\x1e') words += '\u2011';
      else if (letter >= ' ' || letter === '\t' || letter === '\v') if (letter !== '\x1f') words += letter;
    }
    flush();
    // A field that goes on in the next paragraph keeps its link closed here.
    fields.forEach(field => {
      if (field.close) html += field.close;
      field.close = '';
    });
    blocks.push({ html, look, number: style.number, end: sign });
    from = at + 1;
  }

  const out = [];
  let rows = null;
  let cells = [];
  let cell = [];
  let open = [];
  const closeLists = (to = 0) => {
    while (open.length > to) out.push(`</li></${open.pop()}>`);
  };
  const line = ({ html, look, number }) => {
    const tag = HEADINGS[number] || (number > 3 && number <= 9 ? 'h3' : 'p');
    const name = number === 62 ? ' class="pages-doc-title"' : number === 74 ? ' class="pages-doc-subtitle"' : '';
    return `<${tag}${name}${look.align ? ` style="text-align: ${look.align}"` : ''}>${html || '<br>'}</${tag}>`;
  };
  for (const block of blocks) {
    const { look, end } = block;
    if (look.inTable || end === '\x07') {
      closeLists();
      rows ||= [];
      if (look.rowEnd) {
        if (cells.length) rows.push(cells);
        cells = [];
        cell = [];
        continue;
      }
      cell.push(block);
      if (end === '\x07') {
        cells.push(
          cell.length === 1
            ? `<td${look.align ? ` style="text-align: ${look.align}"` : ''}>${block.html || '<br>'}</td>`
            : `<td>${cell.map(line).join('')}</td>`
        );
        cell = [];
      }
      continue;
    }
    if (rows) {
      out.push(`<table><tbody>${rows.map(row => `<tr>${row.join('')}</tr>`).join('')}</tbody></table>`);
      rows = null;
    }
    if (look.newPage && out.length) {
      closeLists();
      out.push('<hr data-pages-page-break="true">');
    }
    const kind = look.list && look.list < 0xf801 && lists[look.list - 1];
    if (kind && !HEADINGS[block.number]) {
      const level = Math.min(8, look.level || 0);
      const tag = kind[Math.min(level, kind.length - 1)] || 'ul';
      closeLists(level + 1);
      if (open.length === level + 1 && open[level] !== tag) closeLists(level);
      if (open.length === level + 1) out.push('</li>');
      while (open.length <= level) {
        out.push(`<${tag}>${open.length < level ? '<li>' : ''}`);
        open.push(tag);
      }
      out.push(`<li>${block.html || '<br>'}`);
    } else {
      closeLists();
      if (block.html || end !== '\f') out.push(line(block));
    }
    if (end === '\f') {
      closeLists();
      out.push('<hr data-pages-page-break="true">');
    }
  }
  closeLists();
  if (rows) out.push(`<table><tbody>${rows.map(row => `<tr>${row.join('')}</tr>`).join('')}</tbody></table>`);
  // The last empty line and page break belong to the file, not to the text.
  while (out.length > 1 && (out.at(-1) === '<p><br></p>' || out.at(-1).startsWith('<hr data-pages-page-break'))) out.pop();
  return {
    html: out.join('') || '<p><br></p>',
    warnings: [
      'This is an old Word file (.doc). Save it as a Word document to keep your changes in a file.',
      ...(lost.size ? [`These parts of the old Word file could not be opened: ${[...lost].join(', ')}.`] : [])
    ]
  };
}

module.exports = { readOldWord };
