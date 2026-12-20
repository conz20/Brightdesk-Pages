// Shapes, charts, equations and drawings in a document: what they may hold, and how an equation is read.
// On the page each one is a picture that remembers what it was made from, so it can be changed later.
((root, factory) => {
  const api = factory(
    typeof module === 'object' && module.exports ? require('./shape-library') : root.BrightdeskShapeLibrary,
    typeof module === 'object' && module.exports ? require('./pages-art') : root.BrightdeskPagesArt
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesObjects = api;
})(typeof window === 'undefined' ? globalThis : window, (shapes, art) => {
  'use strict';

  const CHARTS = ['column', 'stacked', 'bar', 'line', 'area', 'pie', 'doughnut', 'scatter'];
  const LONGEST = 200_000;
  const colour = value => (/^(#[0-9a-f]{6}|none)$/.test(value) ? value : null);
  const text = (value, most) => (typeof value === 'string' ? value.slice(0, most) : '');
  const between = (value, low, high, other) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : other);

  const KINDS = {
    shape: value =>
      shapes.has(value.shape) && {
        kind: 'shape',
        shape: value.shape,
        fill: colour(value.fill) || '#dfe7fb',
        line: colour(value.line) || '#2f5fd0',
        weight: between(value.weight, 0, 12, 2),
        words: text(value.words, 400),
        width: between(value.width, 16, 1200, 200),
        height: between(value.height, 8, 1200, 120)
      },
    chart: value =>
      CHARTS.includes(value.type) &&
      Array.isArray(value.rows) &&
      value.rows.length <= 60 &&
      value.rows.every(row => Array.isArray(row) && row.length <= 9) && {
        kind: 'chart',
        type: value.type,
        title: text(value.title, 120),
        rows: value.rows.map(row => row.map(cell => text(String(cell ?? ''), 80)))
      },
    equation: value =>
      Boolean(text(value.words, 1000).trim()) && {
        kind: 'equation',
        words: text(value.words, 1000).trim()
      },
    drawing: value =>
      Array.isArray(value.strokes) &&
      value.strokes.length <= 2000 && {
        kind: 'drawing',
        width: between(value.width, 50, 1200, 600),
        height: between(value.height, 50, 1200, 300),
        strokes: value.strokes
          .filter(stroke => Array.isArray(stroke?.points) && stroke.points.length >= 2 && stroke.points.every(Number.isFinite))
          .map(stroke => ({
            colour: colour(stroke.colour) || '#111114',
            size: between(stroke.size, 1, 40, 3),
            soft: stroke.soft === true,
            points: stroke.points.map(Math.round)
          }))
      },
    wordart: value => art.readWords(value),
    icon: value => art.readIcon(value),
    diagram: value => art.readDiagram(value),
    // Like the signature line of other word processors: a line with a name under it, and room to sign.
    signature: value => {
      const signs = KINDS.drawing({ strokes: value.strokes || [] });
      return (
        signs && {
          kind: 'signature',
          name: text(value.name, 80).trim(),
          role: text(value.role, 80).trim(),
          signed: text(value.signed, 80).trim(),
          date: text(value.date, 40).trim(),
          strokes: signs.strokes
        }
      );
    }
  };
  function normalize(value) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(KINDS, value.kind)) return null;
    return KINDS[value.kind](value) || null;
  }
  function read(written) {
    if (typeof written !== 'string' || written.length > LONGEST) return null;
    try {
      return normalize(JSON.parse(written));
    } catch {
      return null;
    }
  }
  const isObjectAttribute = (tag, name, value) => tag === 'IMG' && name === 'data-pages-object' && JSON.stringify(read(value)) === value;

  /* ---------- equations ---------- */
  const GREEK = Object.freeze({
    ...{
      alpha: 'α',
      beta: 'β',
      gamma: 'γ',
      delta: 'δ',
      epsilon: 'ε',
      zeta: 'ζ',
      eta: 'η',
      theta: 'θ',
      kappa: 'κ',
      lambda: 'λ',
      mu: 'μ',
      nu: 'ν'
    },
    ...{
      xi: 'ξ',
      pi: 'π',
      rho: 'ρ',
      sigma: 'σ',
      tau: 'τ',
      phi: 'φ',
      chi: 'χ',
      psi: 'ψ',
      omega: 'ω'
    },
    ...{
      Gamma: 'Γ',
      Delta: 'Δ',
      Theta: 'Θ',
      Lambda: 'Λ',
      Xi: 'Ξ',
      Pi: 'Π',
      Sigma: 'Σ',
      Phi: 'Φ',
      Psi: 'Ψ',
      Omega: 'Ω'
    }
  });
  const BIG = { sum: '∑', prod: '∏', int: '∫', '∑': '∑', '∏': '∏', '∫': '∫' };
  const FUNCTIONS = ['sin', 'cos', 'tan', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'exp', 'lim', 'max', 'min'];
  const WORDS = {
    ...{
      infinity: '∞',
      inf: '∞',
      times: '×',
      cdot: '⋅',
      div: '÷',
      pm: '±',
      in: '∈',
      notin: '∉',
      forall: '∀',
      exists: '∃',
      partial: '∂',
      nabla: '∇'
    },
    ...{
      approx: '≈',
      neq: '≠',
      leq: '≤',
      geq: '≥',
      to: '→',
      and: '∧',
      or: '∨',
      cup: '∪',
      cap: '∩',
      subset: '⊂',
      degree: '°'
    }
  };
  const SIGNS = Object.entries({
    '<=': '≤',
    '>=': '≥',
    '!=': '≠',
    '->': '→',
    '=>': '⇒',
    '+-': '±',
    '...': '…',
    '-': '−',
    '*': '⋅'
  });
  const CLOSES = { '(': ')', '[': ']', '{': '}' };

  function readWord(word) {
    if (Object.hasOwn(BIG, word)) return ['big', BIG[word]];
    if (word === 'sqrt' || word === 'root') return [word, word];
    if (FUNCTIONS.includes(word)) return ['function', word];
    if (Object.hasOwn(GREEK, word)) return ['letter', GREEK[word]];
    return Object.hasOwn(WORDS, word) ? ['sign', WORDS[word]] : null;
  }
  function nextToken(rest) {
    const said = /^"([^"]*)"/.exec(rest);
    if (said) return ['text', said[1], said[0].length];
    const number = /^\d+(?:[.,]\d+)*/.exec(rest);
    if (number) return ['number', number[0], number[0].length];
    const name = /^\\?([A-Za-z]+)/.exec(rest);
    if (name) {
      const known = readWord(name[1]);
      // Letters side by side are values that are multiplied, as in 4ac.
      return known ? [...known, name[0].length] : ['letter', name[1][0], rest[0] === '\\' ? 2 : 1];
    }
    const sign = SIGNS.find(([typed]) => rest.startsWith(typed));
    if (sign) return ['sign', sign[1], sign[0].length];
    if ('^_/()[]{}√'.includes(rest[0])) return [rest[0], rest[0], 1];
    if (Object.hasOwn(BIG, rest[0])) return ['big', BIG[rest[0]], 1];
    const one = String.fromCodePoint(rest.codePointAt(0));
    return [/^\p{L}/u.test(one) ? 'letter' : 'sign', one, one.length];
  }
  function tokens(words) {
    const found = [];
    let rest = words.trimStart();
    while (rest) {
      const [type, value, length] = nextToken(rest);
      found.push({ type, value });
      rest = rest.slice(length).trimStart();
    }
    return found;
  }

  // Answers the parts of an equation, or an error that says what is missing.
  function readEquation(words) {
    const list = tokens(words);
    let at = 0;
    const bare = part => (part.type === 'group' && part.open !== '[' ? { type: 'row', parts: part.parts } : part);
    const need = what => {
      if (at >= list.length) throw new Error(`Something is missing after “${what}”.`);
    };
    function readRoot() {
      const { parts = [] } = atom();
      const comma = parts.findIndex(item => item.type === 'sign' && item.value === ',');
      if (comma < 1 || comma === parts.length - 1) throw new Error('Write a root as root(3, x): first which root, then what it is of.');
      return {
        type: 'root',
        which: { type: 'row', parts: parts.slice(0, comma) },
        of: { type: 'row', parts: parts.slice(comma + 1) }
      };
    }
    function atom() {
      const { type, value } = list[at];
      at += 1;
      if (['number', 'letter', 'sign', 'text', 'function', 'big'].includes(type)) return { type, value };
      if (['sqrt', '√', 'root'].includes(type)) {
        need(value);
        return type === 'root' ? readRoot() : { type: 'sqrt', of: bare(atom()) };
      }
      if (Object.hasOwn(CLOSES, type)) {
        const close = CLOSES[type];
        const parts = row(close);
        if (list[at]?.type !== close) throw new Error(`A “${type}” has no “${close}”.`);
        at += 1;
        return { type: 'group', open: type, close, parts };
      }
      if (')]}'.includes(type)) throw new Error(`A “${type}” has no opening one.`);
      throw new Error(`“${type}” needs something in front of it.`);
    }
    // What stands high or low. A minus sign goes along with what follows it, as in x^-1.
    function script(mark) {
      need(mark);
      if (list[at].value !== '−') return bare(atom());
      at += 1;
      need(mark);
      return {
        type: 'row',
        parts: [{ type: 'sign', value: '−' }, bare(atom())]
      };
    }
    function scripted() {
      const part = atom();
      const places = { below: null, above: null };
      while (list[at]?.type === '^' || list[at]?.type === '_') {
        const mark = list[at].type;
        at += 1;
        places[mark === '^' ? 'above' : 'below'] = script(mark);
      }
      if (part.type === 'big') return { ...part, ...places };
      return places.below || places.above ? { type: 'script', of: part, ...places } : part;
    }
    function row(end) {
      const parts = [];
      while (at < list.length && list[at].type !== end) {
        if (list[at].type === '/') {
          if (!parts.length || parts.at(-1).type === 'sign') throw new Error('A “/” needs something in front of it.');
          at += 1;
          need('/');
          parts.push({
            type: 'fraction',
            top: bare(parts.pop()),
            bottom: bare(scripted())
          });
        } else parts.push(scripted());
      }
      return parts;
    }
    const parts = row(null);
    if (!parts.length) throw new Error('Write an equation first.');
    return parts;
  }

  const safe = words => String(words).replace(/[&<>]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign]);
  // Puts limits or scripts on something. The three names are for below, above and both.
  function withScripts(of, { below, above }, [low, high, both]) {
    if (below && above) return `<${both}>${of}${mathml(below)}${mathml(above)}</${both}>`;
    if (below) return `<${low}>${of}${mathml(below)}</${low}>`;
    return above ? `<${high}>${of}${mathml(above)}</${high}>` : of;
  }
  const BESIDE = ['msub', 'msup', 'msubsup'];
  const UNDER = ['munder', 'mover', 'munderover'];
  const upright = value => `<mi mathvariant="normal">${safe(value)}</mi>`;
  const MATHML = {
    number: part => `<mn>${safe(part.value)}</mn>`,
    letter: part => `<mi>${safe(part.value)}</mi>`,
    function: part => `${upright(part.value)}<mspace width="0.17em"/>`,
    text: part => `<mtext>${safe(part.value)}</mtext>`,
    sign: part => `<mo>${safe(part.value)}</mo>`,
    row: part => `<mrow>${part.parts.map(mathml).join('')}</mrow>`,
    group: part => `<mrow><mo>${part.open}</mo>${part.parts.map(mathml).join('')}<mo>${part.close}</mo></mrow>`,
    sqrt: part => `<msqrt>${mathml(part.of)}</msqrt>`,
    root: part => `<mroot>${mathml(part.of)}${mathml(part.which)}</mroot>`,
    fraction: part => `<mfrac>${mathml(part.top)}${mathml(part.bottom)}</mfrac>`,
    big: part => withScripts(`<mo>${part.value}</mo>`, part, part.value === '∫' ? BESIDE : UNDER),
    script(part) {
      const name = part.of.type === 'function' ? part.of.value : '';
      return withScripts(name ? upright(name) : mathml(part.of), part, ['lim', 'max', 'min'].includes(name) ? UNDER : BESIDE);
    }
  };
  function mathml(part) {
    return MATHML[part.type](part);
  }
  const toMathml = words => `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">${readEquation(words).map(mathml).join('')}</math>`;

  // The same equation for Word, which can be changed there with its own equation tools.
  function toWord(docx, words) {
    const one = part => many([part]);
    const run = value => new docx.MathRun(value);
    const scripts = ({ below, above }) => ({
      ...(below ? { subScript: one(below) } : {}),
      ...(above ? { superScript: one(above) } : {})
    });
    const BRACKETS = {
      '(': docx.MathRoundBrackets,
      '[': docx.MathSquareBrackets,
      '{': docx.MathCurlyBrackets
    };
    function product(part) {
      let sign = run('∏');
      if (part.below)
        sign = new docx.MathLimitLower({
          children: [sign],
          limit: one(part.below)
        });
      return part.above ? new docx.MathLimitUpper({ children: [sign], limit: one(part.above) }) : sign;
    }
    const WORD = {
      row: part => many(part.parts),
      group: part => [new BRACKETS[part.open]({ children: many(part.parts) })],
      sqrt: part => [new docx.MathRadical({ children: one(part.of) })],
      root: part => [
        new docx.MathRadical({
          children: one(part.of),
          degree: one(part.which)
        })
      ],
      fraction: part => [
        new docx.MathFraction({
          numerator: one(part.top),
          denominator: one(part.bottom)
        })
      ],
      script(part) {
        const Kind = part.below && part.above ? docx.MathSubSuperScript : part.below ? docx.MathSubScript : docx.MathSuperScript;
        return [new Kind({ children: one(part.of), ...scripts(part) })];
      }
    };
    function many(parts) {
      const out = [];
      for (let at = 0; at < parts.length; at += 1) {
        const part = parts[at];
        if (part.type !== 'big') out.push(...(WORD[part.type] ? WORD[part.type](part) : [run(part.value)]));
        else if (part.value === '∏') out.push(product(part));
        else {
          // Word keeps what is added up inside the sum.
          at += 1;
          const Kind = part.value === '∑' ? docx.MathSum : docx.MathIntegral;
          out.push(
            new Kind({
              children: parts[at] ? one(parts[at]) : [run('')],
              ...scripts(part)
            })
          );
        }
      }
      return out;
    }
    return new docx.Math({ children: many(readEquation(words)) });
  }

  /* ---------- drawings ---------- */
  function drawStrokes({ width, height, strokes }) {
    const lines = strokes.map(({ colour: ink, size, soft, points }) => {
      const pairs = [];
      for (let at = 0; at + 1 < points.length; at += 2) pairs.push(`${points[at]} ${points[at + 1]}`);
      // A single tap is a dot.
      if (pairs.length === 1) pairs.push(pairs[0]);
      return `<path d="M${pairs.join('L')}" fill="none" stroke="${ink}" stroke-width="${size}" stroke-linecap="round" stroke-linejoin="round"${soft ? ' stroke-opacity="0.4"' : ''}/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${lines.join('')}</svg>`;
  }

  const SIGN = { width: 320, height: 132, line: 84 };
  const escape = words => String(words).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);
  function drawSignature({ name, role, signed, date, strokes }) {
    const { width, height, line } = SIGN;
    const words = (value, x, y, size, look = '') =>
      value ? `<text x="${x}" y="${y}" font-family="Carlito, Calibri, sans-serif" font-size="${size}" fill="#26262c" ${look}>${escape(value)}</text>` : '';
    const drawn = strokes.length ? drawStrokes({ width, height: line, strokes }).replace('<svg ', '<svg x="0" y="0" ') : '';
    const inside = [
      words('×', 10, line - 8, 24),
      drawn,
      words(signed, 34, line - 10, Math.min(34, Math.round(500 / Math.max(10, signed.length))), 'font-style="italic"'),
      words(date, width - 8, 14, 12, 'text-anchor="end"'),
      `<path d="M8 ${line}H${width - 8}" stroke="#26262c" stroke-width="1.5"/>`,
      words(name, 10, line + 20, 14),
      words(role, 10, line + 38, 13)
    ];
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside.join('')}</svg>`,
      width,
      height
    };
  }

  const SAYS = {
    wordart: object => `WordArt: ${object.words}`,
    icon: object => `Icon: ${object.name.replaceAll('-', ' ')}`,
    diagram: object =>
      `Diagram: ${object.words
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .join(', ')}`,
    signature: ({ name, role, signed, date, strokes }) =>
      `Signature line${name || role ? `: ${[name, role].filter(Boolean).join(', ')}` : ''}${signed || strokes.length ? `. Signed${signed ? ` by ${signed}` : ''}${date ? `, ${date}` : ''}` : ''}`,
    shape: object => `Shape: ${object.shape}${object.words ? `. ${object.words}` : ''}`,
    chart: object => `Chart${object.title ? `: ${object.title}` : ''}`,
    equation: object => `Equation: ${object.words}`,
    drawing: () => 'Drawing'
  };
  const describe = object => SAYS[object.kind](object).slice(0, 200);

  return Object.freeze({
    CHARTS,
    GREEK,
    normalize,
    read,
    isObjectAttribute,
    readEquation,
    toMathml,
    toWord,
    drawStrokes,
    SIGN,
    drawSignature,
    describe
  });
});
