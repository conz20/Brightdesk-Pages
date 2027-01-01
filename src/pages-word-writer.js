// Writes the page as a Word file: headings, lists, tables, pictures, links, colours, notes, comments and tracked changes.
'use strict';

const docx = require('docx');
const { createWordWriter } = require('./pages-review');
const { spacingForWord } = require('./word-spacing');
const { normalizeRunning, pieces, PLACES } = require('./pages-running');
const { paper } = require('./pages-formats');
const labels = require('./pages-labels');
const { toWord } = require('./pages-objects');
const { normalizeExtras, readTabs, readStyle, LEVELS } = require('./pages-extras');
const looks = require('./pages-looks');
const { normalizePageLayout } = require('./page-layout');
const { putFactsInWord } = require('./word-facts');

const DEEPEST = 8;
const BOX_FILLS = { grey: 'F0F0F3', blue: 'E6EEFB', green: 'E6F4EA', yellow: 'FFF6D6' };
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
const FORMATS = { 1: 'DECIMAL', a: 'LOWER_LETTER', A: 'UPPER_LETTER', i: 'LOWER_ROMAN', I: 'UPPER_ROMAN' };
// 1.1.1 names every level above it. The others change their sign on every level.
const schemeLevels = signs =>
  levels.map(at => {
    if (!signs)
      return level(
        at,
        docx.LevelFormat.DECIMAL,
        at
          ? levels
              .slice(0, at + 1)
              .map(one => `%${one + 1}`)
              .join('.')
          : '%1.'
      );
    return level(at, docx.LevelFormat[FORMATS[signs[at % signs.length]]], `%${at + 1}.`);
  });
const NUMBERING = {
  config: [
    ...Object.entries(LEVELS).map(([scheme, signs]) => ({ reference: scheme, levels: schemeLevels(signs) })),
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

// One of the person's own styles, as a style that Word lists too.
function wordStyle(style) {
  return {
    id: `Own${style.id}`,
    name: style.name,
    basedOn: 'Normal',
    quickFormat: true,
    run: {
      font: style.font,
      size: style.size ? Math.round(style.size * 2) : undefined,
      bold: style.bold,
      italics: style.italic,
      underline: style.underline ? {} : undefined,
      color: style.colour?.slice(1)
    },
    paragraph: {
      alignment: ALIGN[style.align] ? docx.AlignmentType[ALIGN[style.align]] : undefined,
      spacing: {
        ...(style.before === undefined ? {} : { before: style.before * 15 }),
        ...(style.after === undefined ? {} : { after: style.after * 15 }),
        ...(style.spacing ? { line: Math.round(style.spacing * 240), lineRule: docx.LineRuleType.AUTO } : {})
      }
    }
  };
}

// Every paragraph in reading order, also those inside tables, so a comment can run from one into the next.
function paragraphsOf(blocks, found = []) {
  for (const block of blocks) {
    if (block.type === 'table') block.rows.flat().forEach(cell => paragraphsOf(cell, found));
    else if (block.type === 'box') paragraphsOf(block.blocks, found);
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

async function writeWord({ rich, page, title = '', running, extras }) {
  if (!Array.isArray(rich)) throw new Error('The document could not be read for saving.');
  const blocks = structuredClone(rich);
  const size = paper(page);
  const room = twips(size.width - size.side * 2);
  const all = paragraphsOf(blocks);
  const writer = createWordWriter(docx, all, {
    room: Math.round((size.width - size.side * 2) / 0.02646),
    equation: words => toWord(docx, words)
  });
  const place = new Map(all.map((block, at) => [block, at]));
  let list = 0;
  let before = null;

  const { styles = [], facts, guard } = normalizeExtras(extras) || {};
  const known = new Set(styles.map(style => style.id));
  const TAB_TYPES = { l: 'LEFT', c: 'CENTER', r: 'RIGHT', d: 'DECIMAL' };
  const LEADERS = { '.': 'DOT', '-': 'HYPHEN', _: 'UNDERSCORE' };
  const tabsOf = block =>
    (readTabs(block.tabs) || []).map(stop => ({
      type: docx.TabStopType[TAB_TYPES[stop.kind]],
      position: stop.at * 15,
      ...(stop.leader ? { leader: docx.LeaderType[LEADERS[stop.leader]] } : {})
    }));
  function paragraph(block, newPage) {
    const numbered = Boolean(block.list);
    if (numbered && !before?.list) list += 1;
    before = block;
    return new docx.Paragraph({
      pageBreakBefore: newPage || undefined,
      heading: HEADINGS[block.type] ? docx.HeadingLevel[HEADINGS[block.type]] : block.look === 'title' ? docx.HeadingLevel.TITLE : undefined,
      style: block.look === 'subtitle' ? 'Subtitle' : known.has(block.own) ? `Own${block.own}` : undefined,
      tabStops: block.tabs ? tabsOf(block) : undefined,
      alignment: ALIGN[block.align] ? docx.AlignmentType[ALIGN[block.align]] : undefined,
      indent: block.type === 'quote' ? { left: 720, right: 720 } : block.indent ? { left: block.indent * 15 } : undefined,
      spacing: block.tight ? { before: 0, after: 0 } : spacingForWord(block.spacing, block.runs?.find(run => run.font)?.font),
      numbering: numbered
        ? {
            reference: Object.hasOwn(LEVELS, block.scheme || '') ? block.scheme : block.list,
            level: Math.min(block.level || 0, DEEPEST),
            instance: list
          }
        : undefined,
      shading: block.shade ? { type: docx.ShadingType.CLEAR, color: 'auto', fill: block.shade } : undefined,
      border: block.border
        ? borderOf(block.border)
        : block.type === 'line'
          ? {
              bottom: {
                style: docx.BorderStyle.SINGLE,
                size: 6,
                color: '808080',
                space: 1
              }
            }
          : undefined,
      children: marked(block, place.has(block) ? writer.children(block, place.get(block)) : [])
    });
  }
  const WORD_LINES = { s: 'SINGLE', d: 'DASHED', o: 'DOTTED', w: 'DOUBLE' };
  function borderOf(written) {
    const border = looks.readBorder(written);
    if (!border) return undefined;
    const line = { style: docx.BorderStyle[WORD_LINES[border.line]], color: border.colour, size: border.width * 6, space: 3 };
    return Object.fromEntries(border.sides.map(side => [looks.SIDES[side], line]));
  }
  // A table with its joined boxes, its style and the rows that come back on every page.
  function wholeTable(block) {
    const spans = block.spans || block.rows.map(row => row.map(() => ({})));
    const wide = Math.max(1, ...block.rows.map(row => row.length));
    const shares = block.columns?.length === wide ? block.columns : Array(wide).fill(100 / wide);
    const widths = shares.map(share => Math.floor((room * share) / 100));
    const [top, right, bottom, left] = block.room ? block.room.map(side => Math.round(side * 15)) : [80, 110, 80, 110];
    const none = { style: docx.BorderStyle.NONE, size: 0, color: 'auto' };
    const edge = line => (line ? { style: docx.BorderStyle.SINGLE, size: line.width * 6, color: line.colour } : none);
    const makeCell = (row, column) => {
      const span = spans[row]?.[column];
      if (span === null) return [];
      const { across = 1, down = 1, shade } = span || {};
      const look = block.look && looks.cellLook(block.look, { row, column, across, down, rows: block.rows.length, columns: wide, heads: block.heads || 1 });
      const inside = block.rows[row][column]?.length ? block.rows[row][column] : [{ type: 'p' }];
      const ink = shade ? looks.isDark(shade) && '#ffffff' : look?.ink && `#${look.ink}`;
      paragraphsOf(inside).forEach(part =>
        part.runs.forEach(run => Object.assign(run, look?.bold ? { bold: true } : {}, ink && !run.color ? { color: ink } : {}))
      );
      // The space around the words comes from the box, as on the page.
      if (!block.room && inside.length === 1 && inside[0].type === 'p') inside[0].tight = true;
      const fill = shade || look?.fill;
      return [
        new docx.TableCell({
          columnSpan: across > 1 ? across : undefined,
          rowSpan: down > 1 ? down : undefined,
          margins: { top, bottom, left, right },
          width: { size: widths.slice(column, column + across).reduce((sum, width) => sum + width, 0), type: docx.WidthType.DXA },
          shading: fill ? { type: docx.ShadingType.CLEAR, color: 'auto', fill } : undefined,
          borders: look ? { top: edge(look.borders.t), bottom: edge(look.borders.b), left: edge(look.borders.l), right: edge(look.borders.r) } : undefined,
          children: flow(inside)
        })
      ];
    };
    return new docx.Table({
      width: { size: room, type: docx.WidthType.DXA },
      columnWidths: widths,
      ...(block.columns ? { layout: docx.TableLayoutType.FIXED } : {}),
      rows: block.rows.map(
        (_, row) =>
          new docx.TableRow({
            tableHeader: row < (block.heads || 0) || undefined,
            children: Array.from({ length: wide }, (__, column) => makeCell(row, column)).flat()
          })
      )
    });
  }
  // Word shows a one-cell table with its own place like a text box, and every version can change it.
  function textBox(block) {
    const line = { style: docx.BorderStyle.SINGLE, size: 6, color: '8A8A94' };
    const wide = Math.round((room * block.width) / 100);
    const beside = block.wrap !== 'center';
    return new docx.Table({
      width: { size: wide, type: docx.WidthType.DXA },
      columnWidths: [wide],
      alignment: beside ? undefined : docx.AlignmentType.CENTER,
      float: beside
        ? {
            horizontalAnchor: docx.TableAnchorType.TEXT,
            verticalAnchor: docx.TableAnchorType.TEXT,
            relativeHorizontalPosition: docx.RelativeHorizontalPosition[block.wrap === 'right' ? 'RIGHT' : 'LEFT'],
            absoluteVerticalPosition: 1,
            leftFromText: 180,
            rightFromText: 180,
            bottomFromText: 120
          }
        : undefined,
      rows: [
        new docx.TableRow({
          children: [
            new docx.TableCell({
              borders: { top: line, bottom: line, left: line, right: line },
              shading: BOX_FILLS[block.fill] ? { type: docx.ShadingType.CLEAR, fill: BOX_FILLS[block.fill] } : undefined,
              margins: { top: 100, bottom: 100, left: 140, right: 140 },
              children: flow(block.blocks.length ? block.blocks : [{ type: 'p' }])
            })
          ]
        })
      ]
    });
  }
  // A heading or caption that something points at gets a name in Word.
  function marked(block, children) {
    return /^pages-(?:heading|caption)-[\w-]{1,30}$/.test(block.anchor || '') ? [new docx.Bookmark({ id: block.anchor, children })] : children;
  }
  // A sheet of labels keeps its exact measures, or it would not fit the paper it is printed on.
  const thinLine = pageBreakBefore => new docx.Paragraph({ pageBreakBefore, spacing: { before: 0, after: 0, line: 20, lineRule: docx.LineRuleType.EXACT } });
  function labelSheet(block) {
    const { across, width, height, gap } = labels.SHEETS[block.labels];
    const wide = at => twips((width + (at ? gap : 0)) / 10);
    const none = { style: docx.BorderStyle.NONE, size: 0, color: 'auto' };
    return new docx.Table({
      layout: docx.TableLayoutType.FIXED,
      width: { size: twips((width * across + gap * (across - 1)) / 10), type: docx.WidthType.DXA },
      columnWidths: Array.from({ length: across }, (_, at) => wide(at)),
      borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
      rows: block.rows.map(
        row =>
          new docx.TableRow({
            height: { value: twips(height / 10), rule: docx.HeightRule.EXACT },
            cantSplit: true,
            children: Array.from(
              { length: across },
              (_, at) =>
                new docx.TableCell({
                  width: { size: wide(at), type: docx.WidthType.DXA },
                  margins: { left: twips(0.4 + (at ? gap / 10 : 0)), right: twips(0.4) },
                  verticalAlign: docx.VerticalAlign.CENTER,
                  children: flow((row[at]?.length ? row[at] : [{ type: 'p' }]).map(line => Object.assign(line, { tight: true })))
                })
            )
          })
      )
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
      if (block.type === 'columnBreak') {
        out.push(new docx.Paragraph({ children: [new docx.TextRun({ children: [new docx.ColumnBreak()] })], spacing: { after: 0 } }));
        continue;
      }
      if (block.type === 'box') {
        out.push(textBox(block));
        continue;
      }
      if (block.type === 'table' && labels.SHEETS[block.labels]) {
        out.push(...(newPage ? [thinLine(true)] : []), labelSheet(block));
        newPage = false;
        continue;
      }
      if (block.type === 'table') {
        if (newPage) out.push(new docx.Paragraph({ pageBreakBefore: true }));
        before = null;
        out.push(wholeTable(block));
      } else out.push(paragraph(block, newPage));
      newPage = false;
    }
    // Word needs a line after a table at the end of a cell or of the document.
    if (parts.at(-1)?.type === 'table') out.push(parts.at(-1).labels ? thinLine() : new docx.Paragraph({}));
    return out;
  }

  // Every section mark starts a new part with its own columns and paper direction.
  const parts = [{ section: { kind: 'next', columns: 1, turn: '' }, blocks: [] }];
  for (const block of blocks) {
    if (block.type !== 'section') parts.at(-1).blocks.push(block);
    else if (parts.length === 1 && !parts[0].blocks.length) parts[0].section = block;
    else parts.push({ section: block, blocks: [] });
  }
  // Written first, because this also collects the footnotes and comments.
  const bodies = parts.map(part => flow(part.blocks));
  const wanted = normalizeRunning(running);
  const { lineNumbers, hyphens } = normalizePageLayout(page);
  const edge = kind =>
    wanted
      ? {
          default: runningLine(kind, wanted[kind === docx.Header ? 'header' : 'footer'], room, title)
        }
      : undefined;
  const file = new docx.Document({
    title,
    creator: 'Brightdesk Pages',
    ...(hyphens ? { hyphenation: { autoHyphenation: true } } : {}),
    numbering: NUMBERING,
    styles: {
      paragraphStyles: styles.map(readStyle).map(wordStyle),
      default: {
        document: {
          run: { font: 'Calibri', size: 22 },
          // Without the rule some programs keep every line this high and cut pictures off.
          paragraph: { spacing: { after: 160, line: 259, lineRule: docx.LineRuleType.AUTO } }
        }
      }
    },
    ...(writer.comments.length ? { comments: { children: writer.comments } } : {}),
    ...(Object.keys(writer.footnotes).length ? { footnotes: writer.footnotes } : {}),
    sections: parts.map(({ section, blocks: inside }, at) => {
      const size = paper({ ...page, ...(section.turn ? { orientation: section.turn } : {}) });
      const sheet = labels.SHEETS[inside.find(block => block.labels)?.labels];
      return {
        properties: {
          type: at ? docx.SectionType[section.kind === 'continuous' ? 'CONTINUOUS' : 'NEXT_PAGE'] : undefined,
          column: section.columns > 1 ? { count: section.columns, space: 540, equalWidth: true } : undefined,
          titlePage: (at === 0 && wanted?.firstDifferent) || undefined,
          lineNumbers: lineNumbers
            ? { countBy: 1, distance: 360, restart: docx.LineNumberRestartFormat[lineNumbers === 'page' ? 'NEW_PAGE' : 'CONTINUOUS'] }
            : undefined,
          page: {
            // The writer turns the paper itself when it lies on its side.
            size: {
              width: twips(size.wide ? size.height : size.width),
              height: twips(size.wide ? size.width : size.height),
              orientation: size.wide ? docx.PageOrientation.LANDSCAPE : docx.PageOrientation.PORTRAIT
            },
            margin: {
              top: twips(sheet ? sheet.top / 10 : size.top),
              bottom: twips(size.top),
              left: twips(sheet ? sheet.left / 10 : size.side),
              right: twips(size.side),
              header: twips(size.top / 2),
              footer: twips(size.top / 2)
            }
          }
        },
        // Later sections carry on with the header and footer of the first.
        ...(at ? {} : { headers: edge(docx.Header), footers: edge(docx.Footer) }),
        children: bodies[at]
      };
    })
  });
  return putFactsInWord(await docx.Packer.toBuffer(file), { facts, guard });
}

module.exports = { writeWord };
