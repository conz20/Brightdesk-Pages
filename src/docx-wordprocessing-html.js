'use strict';

const { validateWordprocessingModel } = require('./docx-wordprocessing-model');
const { createRunFontStyle, cellParts, tableBandSizes, scriptRuns } = require('./word-fonts');

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function renderRunItem(item) {
  if (item.kind === 'text') return escapeHtml(item.text);
  if (item.kind === 'tab') return '&#9;';
  if (item.kind === 'break') return '<br>';
  if (item.kind === 'unsupported-object') return '<span>[Word object]</span>';
  if (item.kind === 'footnote-reference') return '<sup>[Footnote]</sup>';
  if (item.kind === 'endnote-reference') return '<sup>[Endnote]</sup>';
  if (item.kind === 'comment-reference') return '';
  if (item.kind === 'field-instruction' || item.kind === 'field-control') return '<span>[Word field]</span>';
  return '';
}

function wrapRunText(value, properties, style) {
  let output = style ? `<span style="${style}">${value}</span>` : value;
  if (properties.bold) output = `<strong>${output}</strong>`;
  if (properties.italic) output = `<em>${output}</em>`;
  if (properties.underline) output = `<u>${output}</u>`;
  if (properties.verticalAlignment === 'superscript') output = `<sup>${output}</sup>`;
  if (properties.verticalAlignment === 'subscript') output = `<sub>${output}</sub>`;
  return output;
}

// Letters of Chinese, Japanese, Korean and complex scripts get their own span when their font differs.
function renderRun(run, fontStyle) {
  const items = run.items || [];
  const properties = run.properties || {};
  const value = items.map(renderRunItem).join('');
  if (!value) return wrapRunText(value, properties, '');
  const styles = fontStyle(properties);
  if (styles.eastAsia === styles.latin && styles.cs === styles.latin) return wrapRunText(value, properties, styles.latin);
  const html = scriptRuns(items.map(item => (item.kind === 'text' ? item.text : item)), styles.hint).map(group => {
    const inner = group.parts.map(part => (typeof part === 'string' ? escapeHtml(part) : renderRunItem(part))).join('');
    return inner && styles[group.script] ? `<span style="${styles[group.script]}">${inner}</span>` : inner;
  }).join('');
  return wrapRunText(html, properties, '');
}

function renderInlines(inlines, fontStyle) {
  return (inlines || []).map(inline => {
    if (inline.kind === 'run') return renderRun(inline, fontStyle);
    if (inline.kind === 'hyperlink') return renderInlines(inline.inlines, fontStyle);
    if (inline.kind === 'revision') {
      const value = renderInlines(inline.runs, fontStyle);
      return inline.revisionType === 'delete'
        ? `<span>[Deleted: ${value}]</span>`
        : inline.revisionType === 'insert'
          ? `<span>[Inserted: ${value}]</span>`
          : value;
    }
    if (inline.kind === 'unsupported-inline' || inline.kind === 'unsupported-inline-container') {
      return '<span>[Word content]</span>';
    }
    return '';
  }).join('');
}

function headingTag(paragraph, styles) {
  const styleId = String(paragraph.paragraphProperties?.styleId || '');
  const style = styles.find(item => item.styleId === styleId);
  const identity = `${styleId} ${style?.name || ''}`.toLowerCase();
  const match = identity.match(/(?:heading|heading\s*)([1-3])\b/);
  if (match) return `h${match[1]}`;
  if (/\btitle\b/.test(identity)) return 'h1';
  if (/\bsubtitle\b/.test(identity)) return 'h2';
  return 'p';
}

function renderParagraph(paragraph, model, tableStyle) {
  const properties = paragraph.paragraphProperties || {};
  const contents = renderInlines(paragraph.inlines, properties => model.fontStyle(paragraph, properties, tableStyle));
  const tag = headingTag(paragraph, model.styles);
  const pageBreak = properties.pageBreakBefore ? '<hr data-pages-page-break="true">' : '';
  return `${pageBreak}<${tag}>${contents || '&#160;'}</${tag}>`;
}

function renderTable(table, model) {
  const look = table.properties?.look || {};
  const style = table.properties?.styleId;
  const bands = tableBandSizes(model.styles, style);
  const rows = (table.rows || []).map((row, at, all) => {
    const cells = (row.cells || []).map((cell, column, across) => {
      const place = { style, parts: cellParts(look, bands, at, all.length, column, across.length) };
      const span = Number(cell.properties?.gridSpan);
      const colspan = Number.isInteger(span) && span > 1 && span <= 100 ? ` colspan="${span}"` : '';
      const blocks = (cell.blocks || []).map(block => renderBlock(block, model, place)).join('');
      return `<td${colspan}>${blocks || '<p>&#160;</p>'}</td>`;
    }).join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  return `<table><tbody>${rows}</tbody></table>`;
}

function renderBlock(block, model, tableStyle) {
  if (block.kind === 'paragraph') return renderParagraph(block, model, tableStyle);
  if (block.kind === 'table') return renderTable(block, model);
  if (block.kind === 'unsupported-block') return '<p>[Unsupported Word content]</p>';
  return '';
}

function wordprocessingModelToHtml(model) {
  const validated = validateWordprocessingModel(model);
  const source = { ...validated, fontStyle: createRunFontStyle(validated) };
  return validated.body.blocks.map(block => renderBlock(block, source)).join('');
}

module.exports = { escapeHtml, wordprocessingModelToHtml };
