// Writes the page as a Word file: headings, lists, tables, pictures, links, colours, notes, comments and tracked changes.
'use strict';

const docx = require('docx');
const { createWordWriter } = require('./pages-review');
const { normalizeRunning, pieces, PLACES } = require('./pages-running');
const { paper } = require('./pages-formats');

const DEEPEST = 8;
const twips = cm => Math.round((cm / 2.54) * 1440);
const HEADINGS = {
  h1: 'HEADING_1',
  h2: 'HEADING_2',
  h3: 'HEADING_3',
  h4: 'HEADING_4',
  h5: 'HEADING_5',
  h6: 'HEADING_6'
};
const ALIGN = { center: 'CENTER', right: 'RIGHT', justify: 'JUSTIFIED' };
const level = (at, format, text) => ({
  level: at,
  format,
  text,
  alignment: docx.AlignmentType.LEFT,
  style: { paragraph: { indent: { left: 720 * (at + 1), hanging: 360 } } }
});
const levels = Array.from({ length: DEEPEST + 1 }, (_, at) => at);
const NUMBERING = {
  config: [
    {
      reference: 'bullets',
      levels: levels.map(at => level(at, docx.LevelFormat.BULLET, '•◦▪'[at % 3]))
    },
    {
      reference: 'numbers',
      levels: levels.map(at => level(at, docx.LevelFormat.DECIMAL, `%${at + 1}.`))
    }
  ]
};

// One line at the top or bottom of the page, with its three places set by tabs.
function runningLine(Kind, row, room, title) {
  const children = [];
  PLACES.forEach((place, at) => {
    if (at) children.push(new docx.TextRun({ children: [new docx.Tab()] }));
    for (const { text, field } of pieces(row[place])) {
      if (text) children.push(new docx.TextRun(text));
      if (field === 'title') children.push(new docx.SimpleField('TITLE', title));
      if (field === 'date') children.push(new docx.SimpleField('DATE', new Date().toLocaleDateString()));
      if (field === 'page') children.push(new docx.TextRun({ children: [docx.PageNumber.CURRENT] }));
      if (field === 'pages') children.push(new docx.TextRun({ children: [docx.PageNumber.TOTAL_PAGES] }));
    }
  });
  const tabStops = [
    { type: docx.TabStopType.CENTER, position: Math.round(room / 2) },
    { type: docx.TabStopType.RIGHT, position: room }
  ];
  return new Kind({ children: [new docx.Paragraph({ children, tabStops })] });
}

// Every paragraph in reading order, also those inside tables, so a comment can run from one into the next.
function paragraphsOf(blocks, found = []) {
  for (const block of blocks) {
    if (block.type === 'table') block.rows.flat().forEach(cell => paragraphsOf(cell, found));
    else if (block.runs) {
      block.runs = block.runs.map(run => ({
        text: '',
        comments: [],
        ...run
      }));
      found.push(block);
    }
  }
  return found;
}

async function writeWord({ rich, page, title = '', running }) {
  if (!Array.isArray(rich)) throw new Error('The document could not be read for saving.');
  const blocks = structuredClone(rich);
  const size = paper(page);
  const room = twips(size.width - size.side * 2);
  const all = paragraphsOf(blocks);
  const writer = createWordWriter(docx, all, {
    room: Math.round((size.width - size.side * 2) / 0.02646)
  });
  const place = new Map(all.map((block, at) => [block, at]));
  let list = 0;
  let before = null;

  function paragraph(block, newPage) {
    const numbered = Boolean(block.list);
    if (numbered && !before?.list) list += 1;
    before = block;
    return new docx.Paragraph({
      pageBreakBefore: newPage || undefined,
      heading: HEADINGS[block.type] ? docx.HeadingLevel[HEADINGS[block.type]] : block.look === 'title' ? docx.HeadingLevel.TITLE : undefined,
      style: block.look === 'subtitle' ? 'Subtitle' : undefined,
      alignment: ALIGN[block.align] ? docx.AlignmentType[ALIGN[block.align]] : undefined,
      indent: block.type === 'quote' ? { left: 720, right: 720 } : undefined,
      numbering: numbered
        ? {
            reference: block.list,
            level: Math.min(block.level || 0, DEEPEST),
            instance: list
          }
        : undefined,
      border:
        block.type === 'line'
          ? {
              bottom: {
                style: docx.BorderStyle.SINGLE,
                size: 6,
                color: '808080',
                space: 1
              }
            }
          : undefined,
      children: place.has(block) ? writer.children(block, place.get(block)) : []
    });
  }
  function flow(parts) {
    const out = [];
    let newPage = false;
    for (const block of parts) {
      if (block.type === 'break') {
        if (newPage) out.push(new docx.Paragraph({ pageBreakBefore: true }));
        newPage = true;
        continue;
      }
      if (block.type === 'table') {
        if (newPage) out.push(new docx.Paragraph({ pageBreakBefore: true }));
        before = null;
        const width = Math.max(1, ...block.rows.map(row => row.length));
        out.push(
          new docx.Table({
            width: { size: room, type: docx.WidthType.DXA },
            columnWidths: Array.from({ length: width }, () => Math.floor(room / width)),
            rows: block.rows.map(
              row =>
                new docx.TableRow({
                  children: Array.from(
                    { length: width },
                    (_, at) =>
                      new docx.TableCell({
                        children: flow(row[at]?.length ? row[at] : [{ type: 'p' }])
                      })
                  )
                })
            )
          })
        );
      } else out.push(paragraph(block, newPage));
      newPage = false;
    }
    // Word needs a line after a table at the end of a cell or of the document.
    if (parts.at(-1)?.type === 'table') out.push(new docx.Paragraph({}));
    return out;
  }

  const body = flow(blocks);
  const wanted = normalizeRunning(running);
  const edge = kind =>
    wanted
      ? {
          default: runningLine(kind, wanted[kind === docx.Header ? 'header' : 'footer'], room, title)
        }
      : undefined;
  const file = new docx.Document({
    title,
    creator: 'Brightdesk Pages',
    numbering: NUMBERING,
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 22 },
          paragraph: { spacing: { after: 160, line: 259 } }
        }
      }
    },
    ...(writer.comments.length ? { comments: { children: writer.comments } } : {}),
    ...(Object.keys(writer.footnotes).length ? { footnotes: writer.footnotes } : {}),
    sections: [
      {
        properties: {
          titlePage: wanted?.firstDifferent || undefined,
          page: {
            // The writer turns the paper itself when it lies on its side.
            size: {
              width: twips(size.wide ? size.height : size.width),
              height: twips(size.wide ? size.width : size.height),
              orientation: size.wide ? docx.PageOrientation.LANDSCAPE : docx.PageOrientation.PORTRAIT
            },
            margin: {
              top: twips(size.top),
              bottom: twips(size.top),
              left: twips(size.side),
              right: twips(size.side),
              header: twips(size.top / 2),
              footer: twips(size.top / 2)
            }
          }
        },
        headers: edge(docx.Header),
        footers: edge(docx.Footer),
        children: body
      }
    ]
  });
  return docx.Packer.toBuffer(file);
}

module.exports = { writeWord };
