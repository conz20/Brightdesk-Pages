'use strict';

// Puts the pages of a PDF in reverse order for the printer, so the first page comes out on top of the pile.
// It works on the PDF that Electron has just made: a new list of pages is added at the end of the file, as PDF allows.
// Nothing that is already in the file changes, so every page looks exactly as it did.

// Pages that are printed on one piece of paper stay together and in their order. What is missing on the last one is blank.
function reversedOrder(count, perPaper) {
  const papers = [];
  for (let first = 0; first < count; first += perPaper) papers.push(Array.from({ length: perPaper }, (_, at) => (first + at < count ? first + at : null)));
  const order = papers.reverse().flat();
  // At the very end there is nothing behind a blank page, so it is not needed.
  while (order.at(-1) === null) order.pop();
  return order;
}

const unreadable = () => new Error('The pages could not be put in reverse order.');
const last = (text, pattern) => [...text.matchAll(pattern)].at(-1);

function readPdf(pdf) {
  // One letter for each byte, so a place in the words is the same place in the file.
  const text = Buffer.from(pdf).toString('latin1');
  const table = Number(last(text, /startxref\s+(\d+)\s+%%EOF/g)?.[1]);
  const trailer = last(text, /trailer\s*<<([\s\S]*?)>>\s*startxref/g)?.[1];
  if (!Number.isInteger(table) || !trailer || !text.startsWith('xref', table)) throw unreadable();
  const places = new Map();
  let at = table + 4;
  for (let part; (part = /^\s*(\d+) (\d+)\s*\n/.exec(text.slice(at, at + 40)));) {
    at += part[0].length;
    for (let index = 0; index < Number(part[2]); index += 1, at += 20) {
      const [offset, , kind] = text.slice(at, at + 18).split(' ');
      if (kind === 'n') places.set(Number(part[1]) + index, Number(offset));
    }
  }
  const object = number => {
    const start = places.get(number);
    const end = text.indexOf('endobj', start);
    if (start === undefined || end < 0 || !text.startsWith(`${number} 0 obj`, start)) throw unreadable();
    return text.slice(start, end);
  };
  return { text, table, trailer, object };
}

// `options` are the ones for the printer. Answers the new PDF and how many pages it has now.
function reversePages(pdf, { pagesPerSheet = 1, duplexMode = 'simplex' } = {}) {
  const { text, table, trailer, object } = readPdf(pdf);
  const size = Number(/\/Size (\d+)/.exec(trailer)?.[1]);
  const catalog = Number(/\/Root (\d+) 0 R/.exec(trailer)?.[1]);
  const root = Number(/\/Pages (\d+) 0 R/.exec(object(catalog))?.[1]);
  const pages = [];
  const walk = number => {
    const words = object(number);
    if (!/\/Type\s*\/Pages\b/.test(words)) return void pages.push(number);
    const kids = /\/Kids\s*\[([^\]]*)\]/.exec(words)?.[1];
    if (kids === undefined) throw unreadable();
    for (const [, kid] of kids.matchAll(/(\d+) 0 R/g)) walk(Number(kid));
  };
  walk(root);
  if (!pages.length || !Number.isInteger(size)) throw unreadable();

  const order = reversedOrder(pages.length, pagesPerSheet * (duplexMode === 'simplex' ? 1 : 2));
  const box = /\/MediaBox\s*\[[^\]]*\]/.exec(object(pages.at(-1)))?.[0];
  if (!box) throw unreadable();
  const blanks = order.filter(page => page === null).length;
  let blank = size - 1;
  const kids = order.map(page => `${page === null ? (blank += 1) : pages[page]} 0 R`);
  const added = [[root, `<</Type /Pages\n/Count ${order.length}\n/Kids [${kids.join(' ')}]>>`]];
  for (let number = size; number < size + blanks; number += 1) added.push([number, `<</Type /Page\n/Resources <<>>\n${box}\n/Parent ${root} 0 R>>`]);

  let more = '\n';
  let list = 'xref\n';
  for (const [number, words] of added) {
    list += `${number} 1\n${String(text.length + more.length).padStart(10, '0')} 00000 n \n`;
    more += `${number} 0 obj\n${words}\nendobj\n`;
  }
  const start = text.length + more.length;
  const end = `${list}trailer\n<<${trailer.replace(/\/Size \d+/, `/Size ${size + blanks}`).replace(/\/Prev \d+/, '')}\n/Prev ${table}>>\nstartxref\n${start}\n%%EOF\n`;
  return {
    pdf: Buffer.concat([Buffer.from(pdf), Buffer.from(more + end, 'latin1')]),
    count: order.length
  };
}

module.exports = { reversedOrder, reversePages };
