// Finds what changed between two documents, paragraph by paragraph and then word by word.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesCompare = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const MOST = 16_000_000;

  // The longest row of things that both lists have in the same order. Answers steps: same, gone or new.
  function diff(before, after, same = (one, two) => one === two) {
    let start = 0;
    while (start < before.length && start < after.length && same(before[start], after[start])) start += 1;
    let end = 0;
    while (end < before.length - start && end < after.length - start && same(before[before.length - 1 - end], after[after.length - 1 - end])) end += 1;
    const [rows, columns] = [before.length - start - end, after.length - start - end];
    const steps = Array.from({ length: start }, (_, at) => ({
      kind: 'same',
      from: at,
      to: at
    }));
    if (rows * columns > MOST) {
      for (let at = 0; at < rows; at += 1) steps.push({ kind: 'gone', from: start + at });
      for (let at = 0; at < columns; at += 1) steps.push({ kind: 'new', to: start + at });
    } else {
      const wide = columns + 1;
      const lengths = new Uint32Array((rows + 1) * wide);
      for (let row = rows - 1; row >= 0; row -= 1)
        for (let column = columns - 1; column >= 0; column -= 1)
          lengths[row * wide + column] = same(before[start + row], after[start + column])
            ? lengths[(row + 1) * wide + column + 1] + 1
            : Math.max(lengths[(row + 1) * wide + column], lengths[row * wide + column + 1]);
      let [row, column] = [0, 0];
      while (row < rows || column < columns) {
        if (row < rows && column < columns && same(before[start + row], after[start + column])) {
          steps.push({ kind: 'same', from: start + row, to: start + column });
          row += 1;
          column += 1;
        } else if (row < rows && (column === columns || lengths[(row + 1) * wide + column] >= lengths[row * wide + column + 1])) {
          steps.push({ kind: 'gone', from: start + row });
          row += 1;
        } else {
          steps.push({ kind: 'new', to: start + column });
          column += 1;
        }
      }
    }
    for (let at = end; at > 0; at -= 1)
      steps.push({
        kind: 'same',
        from: before.length - at,
        to: after.length - at
      });
    return steps;
  }

  const wordsOf = text => text.match(/\s+|[\p{L}\p{N}'’_]+|[^\s\p{L}\p{N}]/gu) || [];
  // How much two paragraphs have in common, from 0 to 1.
  function likeness(one, two) {
    const [a, b] = [one, two].map(text => wordsOf(text).filter(word => word.trim()));
    if (!a.length || !b.length) return 0;
    const counts = new Map();
    a.forEach(word => counts.set(word, (counts.get(word) || 0) + 1));
    let shared = 0;
    b.forEach(word => {
      if (!counts.get(word)) return;
      counts.set(word, counts.get(word) - 1);
      shared += 1;
    });
    return (2 * shared) / (a.length + b.length);
  }

  // Pairs the paragraphs of two documents: the same, changed, gone or new.
  function pairBlocks(before, after) {
    const steps = diff(
      before.map(block => `${block.kind}|${block.text}`),
      after.map(block => `${block.kind}|${block.text}`)
    );
    const out = [];
    for (let at = 0; at < steps.length;) {
      if (steps[at].kind === 'same') {
        out.push(steps[at]);
        at += 1;
        continue;
      }
      const [gone, fresh] = [[], []];
      for (; at < steps.length && steps[at].kind !== 'same'; at += 1) (steps[at].kind === 'gone' ? gone : fresh).push(steps[at]);
      // Between two paragraphs that belong together, what is gone comes before what is new.
      let [next, waiting] = [0, []];
      const flush = upTo => {
        out.push(...gone.slice(next, upTo), ...waiting);
        waiting = [];
      };
      for (const step of fresh) {
        const match = gone.findIndex((old, place) => place >= next && likeness(before[old.from].text, after[step.to].text) >= 0.4);
        if (match < 0) waiting.push(step);
        else {
          flush(match);
          out.push({ kind: 'changed', from: gone[match].from, to: step.to });
          next = match + 1;
        }
      }
      flush(gone.length);
    }
    return out;
  }

  // Word by word: pieces with their state. Small shared words between changes do not break them up.
  function pairWords(before, after) {
    const steps = diff(before, after, (one, two) => one.text === two.text);
    const groups = [];
    steps.forEach(step => {
      const last = groups.at(-1);
      if (last?.kind === step.kind) last.steps.push(step);
      else groups.push({ kind: step.kind, steps: [step] });
    });
    const out = [];
    let [gone, fresh] = [[], []];
    const flush = () => {
      out.push(...gone, ...fresh);
      [gone, fresh] = [[], []];
    };
    groups.forEach((group, at) => {
      const blank = group.kind === 'same' && group.steps.every(step => !after[step.to].text.trim());
      if (blank && at > 0 && at < groups.length - 1 && (gone.length || fresh.length)) {
        // A space between two changed words goes along with both.
        group.steps.forEach(step => {
          if (gone.length) gone.push({ kind: 'gone', from: step.from });
          if (fresh.length || !gone.length) fresh.push({ kind: 'new', to: step.to });
          else fresh.push({ kind: 'new', to: step.to });
        });
      } else if (group.kind === 'same') {
        flush();
        out.push(...group.steps);
      } else (group.kind === 'gone' ? gone : fresh).push(...group.steps);
    });
    flush();
    return out;
  }

  return Object.freeze({ diff, wordsOf, likeness, pairBlocks, pairWords });
});
