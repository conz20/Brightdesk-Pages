// Writes a document as OpenDocument text, Rich Text, Markdown or plain text. Everything happens on this computer.
'use strict';

const JSZip = require('jszip');
const { normalizeRunning, pieces, PLACES } = require('./pages-running');
const { flatten } = require('./pages-sections');

const PAPERS = {
  A4: [21, 29.7],
  Letter: [21.59, 27.94],
  Legal: [21.59, 35.56],
  DL: [11, 22],
  C6: [11.4, 16.2],
  C5: [16.2, 22.9],
  Com10: [10.48, 24.13]
};
// Top and bottom, then left and right, in centimetres.
const MARGINS = {
  normal: [2.54, 2.54],
  narrow: [1.27, 1.27],
  moderate: [2.54, 1.91],
  wide: [2.54, 5.08],
  none: [0, 0]
};
const HEADINGS = { h1: 20, h2: 16, h3: 14, h4: 12, h5: 11, h6: 11 };
const DEEPEST = 8;

const safeLink = link => (/^(?:https?:|mailto:|#)/i.test(link || '') ? link : '');
const isItem = block => Boolean(block?.list);

const pictureOf = data => {
  const found = /^data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data || '');
  return found && { type: found[1], bytes: Buffer.from(found[2], 'base64') };
};
function paper({ size = 'A4', orientation, margin } = {}) {
  const [width, height] = PAPERS[size] || PAPERS.A4;
  const [top, side] = MARGINS[margin] || MARGINS.normal;
  return orientation === 'landscape' ? { width: height, height: width, top, side, wide: true } : { width, height, top, side, wide: false };
}
// Counts numbered lines the way they are read: a line further in starts its own count.
function counter() {
  const counts = [];
  return block => {
    if (!isItem(block)) counts.length = 0;
    else {
      const level = block.level || 0;
      counts.length = Math.min(counts.length, level + 1);
      if (block.list === 'numbers') counts[level] = (counts[level] || 0) + 1;
      else counts[level] = 0;
      return counts[level];
    }
    return 0;
  };
}

/* ---------- plain text ---------- */
function toText(all) {
  const blocks = flatten(all);
  const notes = [];
  const count = counter();
  let out = '';
  let before = null;
  for (const block of blocks) {
    const number = count(block);
    const words = part =>
      (part.runs || [])
        .map(run => (run.picture ? `[${run.picture.alt || 'Picture'}]` : run.footnote === undefined ? run.text : `[${notes.push(run.footnote)}]`))
        .join('');
    let text = words(block);
    if (isItem(block)) text = `${'    '.repeat(block.level || 0)}${block.list === 'numbers' ? block.label || `${number}.` : '•'} ${text}`;
    if (block.type === 'table') text = block.rows.map(row => row.map(cell => cell.map(words).join(' ')).join('\t')).join('\n');
    if (block.type === 'line') text = '----------';
    if (block.type === 'break') text = '';
    if (before) out += isItem(block) && isItem(before) ? '\n' : '\n\n';
    out += text;
    before = block;
  }
  if (notes.length) out += `\n\n${notes.map((note, at) => `[${at + 1}] ${note}`).join('\n')}`;
  return `${out.replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

/* ---------- Markdown ---------- */
const plainMark = text =>
  text
    .replace(/[\\`*_[\]<>|~]/g, '\\$&')
    .replace(/^(#{1,6}|[-+]|>)(?=\s)/, '\\$1')
    .replace(/^(\d+)([.)])(?=\s)/, '$1\\$2');
function markRuns(runs = [], notes = [], lineEnd = '  \n') {
  return runs
    .map(run => {
      if (run.picture) return `![${plainMark(run.picture.alt || '')}](${run.picture.data})`;
      if (run.footnote !== undefined) return `[^${notes.push(run.footnote)}]`;
      // The stars have to touch the words, so spaces at the ends go outside them.
      const [, lead, words, tail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text || '');
      if (!words) return lead + tail;
      let text = plainMark(words).replaceAll('\n', lineEnd);
      if (run.strike) text = `~~${text}~~`;
      if (run.italic) text = `*${text}*`;
      if (run.bold) text = `**${text}**`;
      const link = safeLink(run.link);
      if (link) text = `[${text}](${link.replaceAll(' ', '%20').replaceAll(')', '%29')})`;
      return lead + text + tail;
    })
    .join('');
}
function toMarkdown(all) {
  const blocks = flatten(all);
  const count = counter();
  const parts = [];
  const notes = [];
  const marks = [];
  let before = null;
  for (const block of blocks) {
    const number = count(block);
    if (!isItem(block)) marks.length = 0;
    let text = markRuns(block.runs, notes).trim();
    if (HEADINGS[block.type]) text = `${'#'.repeat(Number(block.type[1]))} ${text.replace(/\s*\n/g, ' ')}`;
    else if (isItem(block)) {
      // A line further in has to start below the words of the line above it, or it is read as the same level.
      const level = block.level || 0;
      const mark = `${block.list === 'numbers' ? block.label || `${number}.` : '-'} `;
      while (marks.length < level) marks.push(2);
      marks.length = level;
      text = `${' '.repeat(marks.reduce((sum, width) => sum + width, 0))}${mark}${text}`;
      marks.push(mark.length);
    }
    else if (block.type === 'quote') text = `> ${text.replaceAll('\n', '\n> ')}`;
    else if (block.type === 'line') text = '---';
    else if (block.type === 'table') {
      const width = Math.max(...block.rows.map(row => row.length));
      const rows = block.rows.map(row =>
        Array.from({ length: width }, (_, at) => (row[at] || []).map(part => markRuns(part.runs, notes, '<br>').trim()).join('<br>'))
      );
      const line = cells => `| ${cells.join(' | ')} |`;
      text = [line(rows[0]), line(rows[0].map(() => '---')), ...rows.slice(1).map(line)].join('\n');
    }
    if (block.type === 'break' || !text) continue;
    parts.push(before ? (isItem(block) && isItem(before) ? '\n' : '\n\n') : '', text);
    before = block;
  }
  if (notes.length) parts.push('\n\n', notes.map((note, at) => `[^${at + 1}]: ${plainMark(note).replaceAll('\n', '\n    ')}`).join('\n'));
  return `${parts.join('')}\n`;
}

/* ---------- Rich Text ---------- */
const twips = cm => Math.round((cm / 2.54) * 1440);
const rtfText = text =>
  [...Array(text.length).keys()]
    .map(at => {
      const sign = text[at];
      const code = text.charCodeAt(at);
      if (sign === '\n') return '\\line ';
      if (sign === '\t') return '\\tab ';
      if ('\\{}'.includes(sign)) return `\\${sign}`;
      if (code < 32) return '';
      return code < 128 ? sign : `\\u${code > 32767 ? code - 65536 : code}?`;
    })
    .join('');
function toRtf(all, page, running, title = '') {
  const blocks = flatten(all);
  const size = paper(page);
  const room = twips(size.width - size.side * 2);
  const fonts = ['Calibri'];
  const colours = [];
  const place = (list, value) => (list.includes(value) ? list.indexOf(value) : list.push(value) - 1);
  const colour = value => place(colours, value) + 1;

  function runOf(run, base) {
    if (run.footnote !== undefined) return `{\\super\\chftn}{\\footnote\\pard\\plain\\f0\\fs18{\\super\\chftn} ${rtfText(run.footnote)}}`;
    if (run.picture) {
      const picture = pictureOf(run.picture.data);
      if (!picture || !['png', 'jpeg'].includes(picture.type)) return rtfText(`[${run.picture.alt || 'Picture'}]`);
      const wide = Math.min(room, Math.round((run.picture.width || 300) * 15));
      const high = Math.round(wide * ((run.picture.height || 200) / (run.picture.width || 300)));
      return `{\\pict\\${picture.type}blip\\picwgoal${wide}\\pichgoal${high}\n${picture.bytes.toString('hex').replace(/.{1,128}/g, '$&\n')}}`;
    }
    const link = safeLink(run.link);
    const marks = [
      `\\f${run.font ? place(fonts, run.font.replace(/[;{}\\]/g, '')) : 0}`,
      `\\fs${Math.round((run.size || base) * 2)}`,
      run.bold && '\\b',
      run.italic && '\\i',
      (run.underline || link) && '\\ul',
      run.strike && '\\strike',
      run.raised === 'super' && '\\super',
      run.raised === 'sub' && '\\sub',
      (run.color || link) && `\\cf${colour(run.color || '#0563c1')}`,
      run.highlight && `\\highlight${colour(run.highlight)}`
    ].filter(Boolean);
    const text = `{${marks.join('')} ${rtfText(run.text || '')}}`;
    return link ? `{\\field{\\*\\fldinst{HYPERLINK "${rtfText(link)}"}}{\\fldrslt${text}}}` : text;
  }
  const ALIGN = { center: '\\qc', right: '\\qr', justify: '\\qj' };
  function words(block, number, end) {
    const base = HEADINGS[block.type] || 11;
    const level = block.level || 0;
    const shape = [
      ALIGN[block.align] || '\\ql',
      HEADINGS[block.type] ? `\\outlinelevel${Number(block.type[1]) - 1}\\keepn\\sb240\\sa80\\b` : '',
      isItem(block) ? `\\li${720 * (level + 1)}\\fi-360\\sa60` : '',
      block.type === 'quote' ? '\\li720\\ri720\\sa160\\i' : '',
      !isItem(block) && !HEADINGS[block.type] && block.type !== 'quote' && !end.includes('cell') ? '\\sa160' : ''
    ].join('');
    const mark = isItem(block) ? `{\\f0\\fs${base * 2} ${block.list === 'numbers' ? block.label || `${number}.` : '\\u8226?'}\\tab}` : '';
    return `\\pard${end.includes('cell') ? '\\intbl' : ''}\\plain${shape} ${mark}${(block.runs || []).map(run => runOf(run, base)).join('')}${end}\n`;
  }
  const count = counter();
  const body = blocks.map(block => {
    const number = count(block);
    if (block.type === 'break') return '\\page\n';
    if (block.type === 'line') return '\\pard\\plain\\brdrb\\brdrs\\brdrw10\\sa160\\par\n';
    if (block.type !== 'table') return words(block, number, '\\par');
    return (
      block.rows
        .map(row => {
          const edge = ['t', 'l', 'b', 'r'].map(side => `\\clbrdr${side}\\brdrs\\brdrw10`).join('');
          const cells = row.map((_, at) => `${edge}\\cellx${Math.round((room * (at + 1)) / row.length)}`).join('');
          const inside = row.map(cell =>
            (cell.length ? cell : [{ type: 'p', runs: [] }]).map((part, at, all) => words(part, 1, at === all.length - 1 ? '\\cell' : '\\par\\intbl')).join('')
          );
          return `\\trowd\\trgaph108${cells}\n${inside.join('')}\\row\n`;
        })
        .join('') + '\\pard\\plain\\par\n'
    );
  });
  const tables = [
    `{\\fonttbl${fonts.map((name, at) => `{\\f${at} ${rtfText(name)};}`).join('')}}`,
    `{\\colortbl;${colours
      .map(value =>
        [1, 3, 5]
          .map((at, part) => `\\${['red', 'green', 'blue'][part]}${parseInt(value.slice(at, at + 2), 16)}`)
          .join('')
          .concat(';')
      )
      .join('')}}`
  ];
  const sheet = `\\paperw${twips(size.width)}\\paperh${twips(size.height)}\\margl${twips(size.side)}\\margr${twips(size.side)}\\margt${twips(size.top)}\\margb${twips(size.top)}${size.wide ? '\\landscape' : ''}`;
  const wanted = normalizeRunning(running);
  const FIELD = {
    page: '\\chpgn ',
    pages: '{\\field{\\*\\fldinst NUMPAGES}{\\fldrslt 1}}',
    date: `{\\field{\\*\\fldinst DATE}{\\fldrslt ${rtfText(new Date().toLocaleDateString())}}}`,
    title: rtfText(title)
  };
  const edge = part =>
    `{\\${part}\\pard\\plain\\f0\\fs20\\tqc\\tx${Math.round(room / 2)}\\tqr\\tx${room} ${PLACES.map(place =>
      pieces(wanted[part][place])
        .map(piece => (piece.field ? FIELD[piece.field] : rtfText(piece.text)))
        .join('')
    ).join('\\tab ')}\\par}\n`;
  const edges = wanted
    ? `${wanted.firstDifferent ? '\\titlepg' : ''}\\headery${twips(size.top / 2)}\\footery${twips(size.top / 2)}\n${edge('header')}${edge('footer')}`
    : '';
  return `{\\rtf1\\ansi\\ansicpg1252\\uc1\\deff0${tables.join('')}\n${sheet}\n${edges}${body.join('')}}`;
}

/* ---------- OpenDocument ---------- */
// eslint-disable-next-line no-control-regex
const xml = text =>
  String(text)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);
const odtText = text =>
  xml(text)
    .replace(/ {2,}/g, spaces => ` <text:s text:c="${spaces.length - 1}"/>`)
    .replace(/^ | $/g, '<text:s/>')
    .replaceAll('\t', '<text:tab/>')
    .replaceAll('\n', '<text:line-break/>');
const SPACES = ['office', 'style', 'text', 'table', 'draw']
  .map(name => `xmlns:${name}="urn:oasis:names:tc:opendocument:xmlns:${name === 'draw' ? 'drawing' : name}:1.0"`)
  .concat(
    'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"',
    'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"',
    'xmlns:xlink="http://www.w3.org/1999/xlink"',
    'xmlns:dc="http://purl.org/dc/elements/1.1/"',
    'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"'
  )
  .join(' ');
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';

async function toOdt(all, page, title, running) {
  const blocks = flatten(all);
  const wanted = normalizeRunning(running);
  let notes = 0;
  const size = paper(page);
  const room = size.width - size.side * 2;
  const styles = new Map();
  const pictures = [];
  const styleFor = (family, inside) => {
    const key = `${family}|${inside}`;
    if (!styles.has(key))
      styles.set(key, {
        name: `${{ text: 'T', paragraph: 'P' }[family]}${styles.size + 1}`,
        family,
        inside
      });
    return styles.get(key).name;
  };

  function runOf(run) {
    if (run.footnote !== undefined) {
      notes += 1;
      const lines = run.footnote
        .split('\n')
        .map(line => `<text:p text:style-name="Standard">${odtText(line)}</text:p>`)
        .join('');
      return `<text:note text:id="ftn${notes}" text:note-class="footnote"><text:note-citation>${notes}</text:note-citation><text:note-body>${lines}</text:note-body></text:note>`;
    }
    if (run.picture) {
      const picture = pictureOf(run.picture.data);
      if (!picture) return odtText(`[${run.picture.alt || 'Picture'}]`);
      const name = `Pictures/${pictures.length + 1}.${picture.type === 'jpeg' ? 'jpg' : picture.type}`;
      pictures.push({ name, ...picture });
      const wide = Math.min(room, (run.picture.width || 300) * 0.02646);
      const high = wide * ((run.picture.height || 200) / (run.picture.width || 300));
      return `<draw:frame draw:name="Picture ${pictures.length}" text:anchor-type="as-char" svg:width="${wide.toFixed(2)}cm" svg:height="${high.toFixed(2)}cm"><draw:image xlink:href="${name}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/><svg:desc>${xml(run.picture.alt || '')}</svg:desc></draw:frame>`;
    }
    const look = [
      run.bold && 'fo:font-weight="bold"',
      run.italic && 'fo:font-style="italic"',
      run.underline && 'style:text-underline-style="solid" style:text-underline-width="auto"',
      run.strike && 'style:text-line-through-style="solid"',
      run.raised && `style:text-position="${run.raised} 58%"`,
      run.color && `fo:color="${xml(run.color)}"`,
      run.highlight && `fo:background-color="${xml(run.highlight)}"`,
      run.size && `fo:font-size="${run.size}pt"`,
      run.font && `fo:font-family="${xml(run.font)}"`
    ].filter(Boolean);
    let text = odtText(run.text || '');
    if (look.length) text = `<text:span text:style-name="${styleFor('text', `<style:text-properties ${look.join(' ')}/>`)}">${text}</text:span>`;
    const link = safeLink(run.link);
    return link ? `<text:a xlink:type="simple" xlink:href="${xml(link)}">${text}</text:a>` : text;
  }
  function words(block, newPage) {
    const parent = HEADINGS[block.type]
      ? `Heading_20_${block.type[1]}`
      : block.type === 'quote'
        ? 'Quotations'
        : block.type === 'line'
          ? 'Horizontal_20_Line'
          : 'Standard';
    const look = [block.align && `fo:text-align="${{ left: 'start', right: 'end' }[block.align] || block.align}"`, newPage && 'fo:break-before="page"'].filter(
      Boolean
    );
    const style = look.length ? styleFor('paragraph', `${parent}|<style:paragraph-properties ${look.join(' ')}/>`) : parent;
    const inside = (block.runs || []).map(runOf).join('');
    return HEADINGS[block.type]
      ? `<text:h text:style-name="${style}" text:outline-level="${block.type[1]}">${inside}</text:h>`
      : `<text:p text:style-name="${style}">${inside}</text:p>`;
  }
  // Lines further in belong inside the line above them.
  function listOf(items, level) {
    let out = '';
    for (let at = 0; at < items.length;) {
      const { list } = items[at];
      out += `<text:list text:style-name="${list === 'numbers' ? 'Numbers' : 'Bullets'}">`;
      while (at < items.length && ((items[at].level || 0) > level || items[at].list === list)) {
        const deeper = (items[at].level || 0) > level;
        const own = deeper ? '' : words(items[at]);
        if (!deeper) at += 1;
        const from = at;
        while (at < items.length && (items[at].level || 0) > level) at += 1;
        out += `<text:list-item>${own}${at > from ? listOf(items.slice(from, at), level + 1) : ''}</text:list-item>`;
      }
      out += '</text:list>';
    }
    return out;
  }
  function flow(all) {
    let out = '';
    let newPage = false;
    for (let at = 0; at < all.length; at += 1) {
      const block = all[at];
      if (block.type === 'break') {
        if (newPage) out += words({ type: 'p' }, true);
        newPage = true;
        continue;
      }
      if (isItem(block) || block.type === 'table') {
        if (newPage) out += words({ type: 'p' }, true);
        if (isItem(block)) {
          const from = at;
          while (isItem(all[at + 1])) at += 1;
          out += listOf(
            all.slice(from, at + 1).map(item => ({
              ...item,
              level: Math.min(item.level || 0, DEEPEST)
            })),
            0
          );
        } else {
          const width = Math.max(1, ...block.rows.map(row => row.length));
          const rows = block.rows.map(row => {
            const cells = Array.from(
              { length: width },
              (_, place) =>
                `<table:table-cell table:style-name="Cell" office:value-type="string">${flow(row[place]?.length ? row[place] : [{ type: 'p' }])}</table:table-cell>`
            );
            return `<table:table-row>${cells.join('')}</table:table-row>`;
          });
          out += `<table:table><table:table-column table:number-columns-repeated="${width}"/>${rows.join('')}</table:table>`;
        }
      } else out += words(block, newPage);
      newPage = false;
    }
    return out;
  }

  const body = flow(blocks);
  const own = [...styles.values()].map(({ name, family, inside }) => {
    const [parent, look] = family === 'paragraph' ? inside.split('|') : ['', inside];
    return `<style:style style:name="${name}" style:family="${family}"${parent ? ` style:parent-style-name="${parent}"` : ''}>${look}</style:style>`;
  });
  const levels = Array.from({ length: DEEPEST + 2 }, (_, at) => at + 1);
  const indent = level =>
    `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" fo:text-indent="-0.63cm" fo:margin-left="${(level * 1.27).toFixed(2)}cm"/></style:list-level-properties>`;
  const lists = [
    `<text:list-style style:name="Bullets">${levels.map(level => `<text:list-level-style-bullet text:level="${level}" text:bullet-char="${'•◦▪'[(level - 1) % 3]}">${indent(level)}</text:list-level-style-bullet>`).join('')}</text:list-style>`,
    `<text:list-style style:name="Numbers">${levels.map(level => `<text:list-level-style-number text:level="${level}" style:num-format="1" style:num-suffix=".">${indent(level)}</text:list-level-style-number>`).join('')}</text:list-style>`
  ].join('');
  const cell =
    '<style:style style:name="Cell" style:family="table-cell"><style:table-cell-properties fo:padding="0.1cm" fo:border="0.5pt solid #808080"/></style:style>';
  const content = `${HEAD}<office:document-content ${SPACES} office:version="1.3"><office:automatic-styles>${own.join('')}${cell}${lists}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`;

  const named = (name, shown, paragraph, text, parent = 'Standard', more = '') =>
    `<style:style style:name="${name}" style:display-name="${shown}" style:family="paragraph" style:parent-style-name="${parent}"${more}><style:paragraph-properties ${paragraph}/>${text ? `<style:text-properties ${text}/>` : ''}</style:style>`;
  const headings = Object.entries(HEADINGS).map(([id, points]) =>
    named(
      `Heading_20_${id[1]}`,
      `Heading ${id[1]}`,
      'fo:margin-top="0.42cm" fo:margin-bottom="0.15cm" fo:keep-with-next="always"',
      `fo:font-size="${points}pt" fo:font-weight="bold"`,
      'Standard',
      ` style:default-outline-level="${id[1]}"`
    )
  );
  const FIELD = {
    page: '<text:page-number text:select-page="current">1</text:page-number>',
    pages: '<text:page-count>1</text:page-count>',
    date: `<text:date>${xml(new Date().toLocaleDateString())}</text:date>`,
    title: `<text:title>${xml(title || '')}</text:title>`
  };
  const edge = part =>
    `<style:${part}><text:p text:style-name="Running">${PLACES.map(place =>
      pieces(wanted[part][place])
        .map(piece => (piece.field ? FIELD[piece.field] : odtText(piece.text)))
        .join('')
    ).join('<text:tab/>')}</text:p></style:${part}>`;
  const none = part => (wanted.firstDifferent ? `<style:${part}-first><text:p text:style-name="Running"/></style:${part}-first>` : '');
  const edges = wanted ? `${edge('header')}${none('header')}${edge('footer')}${none('footer')}` : '';
  const outer = wanted ? size.top / 2 : size.top;
  const room2 = part => (wanted ? `<style:${part}-style><style:header-footer-properties fo:min-height="${outer}cm"/></style:${part}-style>` : '');
  const runningStyle = named(
    'Running',
    'Header and footer',
    'fo:margin-bottom="0cm"><style:tab-stops><style:tab-stop style:position="' +
      (room / 2).toFixed(2) +
      'cm" style:type="center"/><style:tab-stop style:position="' +
      room.toFixed(2) +
      'cm" style:type="right"/></style:tab-stops></style:paragraph-properties',
    'fo:font-size="10pt"'
  ).replace('</style:paragraph-properties/>', '</style:paragraph-properties>');
  const look = `${HEAD}<office:document-styles ${SPACES} office:version="1.3"><office:styles><style:style style:name="Standard" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.28cm"/><style:text-properties fo:font-family="Calibri" fo:font-size="11pt"/></style:style>${headings.join('')}${named('Quotations', 'Quotations', 'fo:margin-left="1.27cm" fo:margin-right="1.27cm"', 'fo:font-style="italic"')}${named('Horizontal_20_Line', 'Horizontal Line', 'fo:border-bottom="0.5pt solid #808080"', '')}${runningStyle}</office:styles><office:automatic-styles><style:page-layout style:name="Sheet"><style:page-layout-properties fo:page-width="${size.width}cm" fo:page-height="${size.height}cm" style:print-orientation="${size.wide ? 'landscape' : 'portrait'}" fo:margin-top="${outer}cm" fo:margin-bottom="${outer}cm" fo:margin-left="${size.side}cm" fo:margin-right="${size.side}cm"/>${room2('header')}${room2('footer')}</style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="Sheet">${edges}</style:master-page></office:master-styles></office:document-styles>`;
  const meta = `${HEAD}<office:document-meta ${SPACES} office:version="1.3"><office:meta><meta:generator>Brightdesk Pages</meta:generator><dc:title>${xml(title || '')}</dc:title></office:meta></office:document-meta>`;
  const entry = (name, type) => `<manifest:file-entry manifest:full-path="${name}" manifest:media-type="${type}"/>`;
  const TYPE = 'application/vnd.oasis.opendocument.text';
  const manifest = `${HEAD}<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">${entry('/', TYPE)}${['content.xml', 'styles.xml', 'meta.xml'].map(name => entry(name, 'text/xml')).join('')}${pictures.map(picture => entry(picture.name, `image/${picture.type}`)).join('')}</manifest:manifest>`;

  const zip = new JSZip();
  const at = { compression: 'DEFLATE', createFolders: false };
  zip.file('mimetype', TYPE, { compression: 'STORE' });
  zip.file('content.xml', content, at);
  zip.file('styles.xml', look, at);
  zip.file('meta.xml', meta, at);
  pictures.forEach(picture =>
    zip.file(picture.name, picture.bytes, {
      compression: 'STORE',
      createFolders: false
    })
  );
  zip.file('META-INF/manifest.xml', manifest, at);
  return zip.generateAsync({ type: 'nodebuffer' });
}

const WRITERS = {
  '.odt': ({ rich, page, title, running }) => toOdt(rich, page, title, running),
  '.rtf': ({ rich, page, running, title }) => toRtf(rich, page, running, title),
  '.md': ({ rich }) => toMarkdown(rich),
  '.txt': ({ rich }) => toText(rich)
};
const canWrite = ext => Object.hasOwn(WRITERS, ext);
async function write(ext, payload) {
  if (!Array.isArray(payload.rich)) throw new Error('The document could not be read for saving.');
  return WRITERS[ext](payload);
}

module.exports = { paper, canWrite, write, toText, toMarkdown, toRtf, toOdt };
