// What a comment and a tracked change look like inside a Pages document. Used by the window and by Word export.
((root, factory) => {
  const api = factory(
    typeof module === 'object' && module.exports ? require('./pages-parts') : root.BrightdeskPagesParts,
    typeof module === 'object' && module.exports ? require('./pages-art') : root.BrightdeskPagesArt
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesReview = api;
})(typeof window === 'undefined' ? globalThis : window, (parts, art) => {
  'use strict';

  const MAX_TEXT = 5000;
  const MAX_REPLIES = 100;
  const MAX_INITIALS = 9;

  const isTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  const isName = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80 && !/\p{Cc}/u.test(value);
  const isWords = value => typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_TEXT;
  const hasOnly = (value, names) =>
    value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === names.length && names.every(name => name in value);
  const isInitials = value => isName(value) && value.length <= MAX_INITIALS;
  const isSaid = value =>
    isName(value.by) && isTime(value.at) && isWords(value.text) && (value.initials === undefined || isInitials(value.initials));
  // The first letters of the first and the last name.
  const initialsOf = name => {
    const parts = name.trim().split(/\s+/);
    return [...new Set([parts[0], parts.at(-1)])].map(part => ([...part][0] || '').toLocaleUpperCase()).join('');
  };
  // Initials are only there when somebody wrote them. Without them a comment is just as it always was.
  const withInitials = (value, names) => ('initials' in value ? [...names, 'initials'] : names);

  // A comment travels with the words it is about, so saving, recovery and undo all keep it.
  function readComment(value) {
    let comment;
    try {
      comment = JSON.parse(value);
    } catch {
      return null;
    }
    if (comment === null || typeof comment !== 'object') return null;
    const sound =
      hasOnly(comment, withInitials(comment, ['id', 'by', 'at', 'text', 'done', 'replies'])) &&
      typeof comment.id === 'string' &&
      /^[\w-]{1,64}$/.test(comment.id) &&
      typeof comment.done === 'boolean' &&
      isSaid(comment) &&
      Array.isArray(comment.replies) &&
      comment.replies.length <= MAX_REPLIES &&
      comment.replies.every(reply => reply !== null && typeof reply === 'object' && hasOnly(reply, withInitials(reply, ['by', 'at', 'text'])) && isSaid(reply));
    return sound ? comment : null;
  }
  const writeComment = ({ id, by, at, text, done, replies, initials }) => JSON.stringify({ id, by, at, text, done, replies, initials });

  function isReviewAttribute(tagName, name, value) {
    if (tagName === 'SPAN') return name === 'data-pages-comment' && readComment(value) !== null;
    if (tagName !== 'INS' && tagName !== 'DEL') return false;
    return (name === 'data-by' && isName(value)) || (name === 'datetime' && isTime(value)) || (name === 'data-block' && value === 'true');
  }

  const changeOf = element => ({
    kind: element.tagName === 'INS' ? 'insert' : 'delete',
    by: isName(element.getAttribute('data-by')) ? element.getAttribute('data-by') : 'Unknown',
    at: isTime(element.getAttribute('datetime')) ? element.getAttribute('datetime') : new Date(0).toISOString()
  });

  // The words of one paragraph in order, each with its look, its change and its comments.
  function readRuns(paragraph) {
    const runs = [];
    const walk = (node, look) => {
      if (node.nodeType === 3) {
        if (node.textContent) runs.push({ ...look, text: node.textContent });
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      const comment = tag === 'SPAN' ? readComment(node.getAttribute('data-pages-comment')) : null;
      const next = {
        bold: look.bold || tag === 'B' || tag === 'STRONG',
        italic: look.italic || tag === 'I' || tag === 'EM',
        underline: look.underline || tag === 'U',
        comments: comment ? [...look.comments, comment] : look.comments
      };
      const change = tag === 'INS' || tag === 'DEL' ? changeOf(node) : look.change;
      if (change) next.change = change;
      [...node.childNodes].forEach(child => walk(child, next));
    };
    [...paragraph.childNodes].forEach(child =>
      walk(child, {
        bold: false,
        italic: false,
        underline: false,
        comments: []
      })
    );
    return runs;
  }

  function groupChanges(changes, touch, byOf) {
    const groups = [];
    changes.forEach(change => {
      const last = groups.at(-1)?.at(-1);
      if (last && last.tagName === change.tagName && byOf(last) === byOf(change) && touch(last, change)) groups.at(-1).push(change);
      else groups.push([change]);
    });
    return groups;
  }

  /* ---------- Word ---------- */
  // Word runs come from the window, so they are checked before they are written.
  function isSoundRun(run) {
    return (
      run !== null &&
      typeof run === 'object' &&
      typeof run.text === 'string' &&
      (run.mark === undefined || typeof run.mark === 'object') &&
      Array.isArray(run.comments) &&
      run.comments.every(comment => readComment(JSON.stringify(comment)) !== null) &&
      (run.footnote === undefined || typeof run.footnote === 'string') &&
      (run.change === undefined || (['insert', 'delete'].includes(run.change?.kind) && isName(run.change.by) && isTime(run.change.at)))
    );
  }

  // Turns blocks of runs into Word paragraph contents. Returns null for a block that only has plain text.
  // A picture with text beside it, or alone in the middle with text above and below.
  function floatingPicture(docx, wrap) {
    const beside = wrap !== 'center';
    return {
      horizontalPosition: { relative: docx.HorizontalPositionRelativeFrom.COLUMN, align: docx.HorizontalPositionAlign[wrap.toUpperCase()] },
      verticalPosition: { relative: docx.VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
      wrap: { type: beside ? docx.TextWrappingType.SQUARE : docx.TextWrappingType.TOP_AND_BOTTOM, side: docx.TextWrappingSide.BOTH_SIDES },
      margins: { top: 0, bottom: 76200, left: wrap === 'right' ? 152400 : 0, right: wrap === 'left' ? 152400 : 0 }
    };
  }

  function createWordWriter(docx, blocks, { room = 600, equation } = {}) {
    const places = new Map();
    blocks.forEach((block, blockIndex) => {
      if (block.runs === undefined) return;
      if (!Array.isArray(block.runs) || !block.runs.every(isSoundRun)) throw new Error('The document contains a review mark that cannot be saved to Word.');
      block.runs.forEach((run, runIndex) =>
        run.comments.forEach(comment => {
          const here = `${blockIndex}:${runIndex}`;
          const place = places.get(comment.id);
          if (place) place.last = here;
          else places.set(comment.id, { comment, first: here, last: here });
        })
      );
    });
    const notes = [];
    const note = ({ by, at, text, initials }) => {
      notes.push({
        id: notes.length,
        author: by,
        initials: initials || initialsOf(by),
        date: new Date(at),
        children: text.split('\n').map(line => new docx.Paragraph({ children: [new docx.TextRun(line)] }))
      });
      return notes.length - 1;
    };
    // Word keeps a reply as another comment on the same words.
    for (const place of places.values()) place.numbers = [place.comment, ...place.comment.replies].map(note);
    const footnotes = {};
    const picture = run => {
      const { data = '', alt = '', width = 300, height = 200 } = run.picture;
      const found = /^data:image\/(png|jpeg|gif);base64,([A-Za-z0-9+/=]+)$/.exec(data);
      if (!found) return [new docx.TextRun(`[${alt || 'Picture'}]`)];
      const wide = Math.min(room, Math.max(1, width || 300));
      return [
        new docx.ImageRun({
          type: found[1] === 'jpeg' ? 'jpg' : found[1],
          data: Uint8Array.from(atob(found[2]), sign => sign.charCodeAt(0)),
          transformation: { width: Math.round(wide), height: Math.max(1, Math.round((wide * (height || 200)) / (width || 300))) },
          altText: { name: alt || 'Picture', title: alt || 'Picture', description: alt || '' },
          ...(run.picture.wrap ? { floating: floatingPicture(docx, run.picture.wrap) } : {})
        })
      ];
    };
    let changes = 0;
    const numbers = new Map();
    const numberOf = name => numbers.get(name) || numbers.set(name, 100_000 + numbers.size).get(name);
    const raw = xml => docx.ImportedXmlComponent.fromXmlString(xml);
    let boxes = 200_000;
    const write = run => {
      if (run.mark) return parts.wordMark(run.mark, numberOf).map(raw);
      if (run.field) return [raw(parts.wordField(run, (boxes += 1)))];
      if (run.picture?.equation && equation) return [equation(run.picture.equation)];
      if (run.picture) return picture(run);
      if (run.footnote !== undefined) {
        const id = Object.keys(footnotes).length + 1;
        footnotes[id] = { children: run.footnote.split('\n').map(line => new docx.Paragraph({ children: [new docx.TextRun({ text: line, size: 18 })] })) };
        return [new docx.FootnoteReferenceRun(id)];
      }
      const pieces = run.text.split('\n').map((text, at) => writeWords({ ...run, text }, at > 0));
      const link = /^(?:https?:|mailto:)/i.test(run.link || '') ? run.link : '';
      const target = (run.link || '').slice(1);
      const place = parts.isPlace(target) ? target.slice(parts.PLACE.length) : /^#(pages-(?:heading|caption)-[\w-]+)$/.exec(run.link || '')?.[1];
      if (place && !run.change)
        return run.page ? [new docx.PageReference(place, { hyperlink: true })] : [new docx.InternalHyperlink({ anchor: place, children: pieces })];
      return link && !run.change ? [new docx.ExternalHyperlink({ link, children: pieces })] : pieces;
    };
    const withEffect = (made, effect) => {
      if (Object.hasOwn(art.EFFECTS, effect || '')) art.EFFECTS[effect].word.forEach(xml => made.properties.push(raw(xml)));
      return made;
    };
    const writeWords = (run, newLine) => {
      // What is not said here comes from the style of the paragraph.
      const look = {
        ...(run.text.includes('\t') ? { children: run.text.split(/(\t)/).map(piece => (piece === '\t' ? new docx.Tab() : piece)) } : { text: run.text }),
        bold: run.bold === true || undefined,
        italics: run.italic === true || undefined,
        underline: run.underline === true || run.link ? {} : undefined,
        strike: run.strike === true || undefined,
        superScript: run.raised === 'super' || undefined,
        subScript: run.raised === 'sub' || undefined,
        color: run.color ? run.color.slice(1) : run.link ? '0563C1' : undefined,
        shading: run.highlight ? { type: 'clear', color: 'auto', fill: run.highlight.slice(1) } : undefined,
        size: run.size ? Math.round(run.size * 2) : undefined,
        characterSpacing: run.spread ? Math.round(run.spread * 20) : undefined,
        font: run.font || undefined,
        break: newLine ? 1 : undefined
      };
      if (!run.change) return withEffect(new docx.TextRun(look), run.effect);
      changes += 1;
      const Run = run.change.kind === 'insert' ? docx.InsertedTextRun : docx.DeletedTextRun;
      return new Run({
        ...look,
        id: changes,
        author: run.change.by,
        date: run.change.at
      });
    };
    return {
      comments: notes,
      footnotes,
      children(block, blockIndex) {
        if (!block.runs) return null;
        return block.runs.flatMap((run, runIndex) => {
          const here = `${blockIndex}:${runIndex}`;
          const numbers = end => [...places.values()].filter(place => place[end] === here).flatMap(place => place.numbers);
          return [
            ...numbers('first').map(id => new docx.CommentRangeStart(id)),
            ...write(run),
            ...numbers('last').flatMap(id => [new docx.CommentRangeEnd(id), new docx.TextRun({ children: [new docx.CommentReference(id)] })])
          ];
        });
      }
    };
  }

  return Object.freeze({
    readComment,
    writeComment,
    isInitials,
    initialsOf,
    isReviewAttribute,
    isName,
    readRuns,
    changeOf,
    groupChanges,
    createWordWriter
  });
});
