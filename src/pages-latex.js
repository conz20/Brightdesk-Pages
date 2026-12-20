// LaTeX, both ways: a .tex file becomes a document, and a document becomes a .tex file that can be typeset.
((root, factory) => {
  const api = factory(typeof module === 'object' && module.exports ? require('./pages-objects') : root.BrightdeskPagesObjects);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesLatex = api;
})(typeof window === 'undefined' ? globalThis : window, objects => {
  'use strict';

  const LONGEST = 5_000_000;
  // An equation stands in the text as its number between two of these signs, until the window draws it.
  const MARK = '\ue000';
  const escape = words => String(words).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);

  /* ---------- equations ---------- */
  const SAME = [
    'sum',
    'prod',
    'int',
    'times',
    'cdot',
    'div',
    'pm',
    'in',
    'notin',
    'forall',
    'exists',
    'partial',
    'nabla',
    'approx',
    'to',
    'cup',
    'cap',
    'subset'
  ];
  const FUNCTIONS = ['sin', 'cos', 'tan', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'exp', 'lim', 'max', 'min'];
  const NAMES = {
    infty: '∞',
    leq: '≤',
    le: '≤',
    geq: '≥',
    ge: '≥',
    neq: '≠',
    ne: '≠',
    rightarrow: '→',
    Rightarrow: '⇒',
    leftarrow: '←',
    Leftrightarrow: '⇔',
    land: '∧',
    wedge: '∧',
    lor: '∨',
    vee: '∨',
    subseteq: '⊆',
    supset: '⊃',
    setminus: '∖',
    emptyset: '∅',
    equiv: '≡',
    sim: '∼',
    propto: '∝',
    perp: '⊥',
    parallel: '∥',
    angle: '∠',
    circ: '∘',
    ldots: '…',
    cdots: '⋯',
    dots: '…',
    mid: '∣',
    prime: '′',
    ast: '∗',
    star: '⋆',
    oplus: '⊕',
    otimes: '⊗',
    varepsilon: 'ε',
    varphi: 'φ',
    vartheta: 'ϑ',
    hbar: 'ℏ',
    ell: 'ℓ',
    quad: ' ',
    qquad: ' ',
    ',': ' ',
    ';': ' ',
    ':': ' ',
    '!': '',
    ' ': ' ',
    '{': '{',
    '}': '}',
    '%': '%',
    '|': '‖',
    '\\': ' ',
    displaystyle: '',
    limits: '',
    nolimits: '',
    left: '',
    right: '',
    big: '',
    Big: '',
    bigg: '',
    nonumber: '',
    notag: ''
  };
  // x^{2} \frac{a}{b} becomes x^(2) (a)/(b).
  function mathFromLatex(source) {
    let at = 0;
    const group = () => {
      while (/\s/.test(source[at] || '')) at += 1;
      if (source[at] === '{') {
        at += 1;
        const inside = many('}');
        at += 1;
        return inside;
      }
      if (source[at] === '\\') return command();
      at += 1;
      return source[at - 1] || '';
    };
    const raw = () => {
      while (/\s/.test(source[at] || '')) at += 1;
      if (source[at] !== '{') return '';
      let depth = 0;
      const from = at + 1;
      for (; at < source.length; at += 1) {
        if (source[at] === '{') depth += 1;
        if (source[at] === '}' && (depth -= 1) === 0) break;
      }
      at += 1;
      return source.slice(from, at - 1);
    };
    const command = () => {
      at += 1;
      const name = /^(?:[A-Za-z]+\*?|[^])/.exec(source.slice(at))?.[0] || '';
      at += name.length;
      if (['frac', 'dfrac', 'tfrac', 'cfrac'].includes(name)) return `(${group()})/(${group()}) `;
      if (name === 'sqrt') {
        if (source[at] !== '[') return `sqrt(${group()}) `;
        const end = source.indexOf(']', at);
        const which = source.slice(at + 1, end);
        at = end + 1;
        return `root(${which}, ${group()}) `;
      }
      if (['text', 'textrm', 'textit', 'textbf', 'mbox', 'mathrm', 'operatorname'].includes(name)) {
        const words = raw();
        return FUNCTIONS.includes(words) ? `${words} ` : `"${words.replaceAll('"', '')}" `;
      }
      if (['mathbf', 'mathit', 'mathcal', 'mathbb', 'mathsf', 'boldsymbol', 'bar', 'hat', 'vec', 'tilde', 'dot', 'overline', 'underline'].includes(name))
        return group();
      if (['label', 'tag', 'begin', 'end', 'hspace', 'vspace'].includes(name)) {
        raw();
        return '';
      }
      if (SAME.includes(name) || FUNCTIONS.includes(name) || Object.hasOwn(objects.GREEK, name)) return ` ${name} `;
      if (Object.hasOwn(NAMES, name)) return NAMES[name];
      throw new Error(`\\${name} is not known.`);
    };
    const many = end => {
      let out = '';
      while (at < source.length && source[at] !== end) {
        const sign = source[at];
        if (sign === '\\') out += command();
        else if (sign === '{') out += `{${group()}}`.replace(/^\{(.*)\}$/s, '$1');
        else if (sign === '^' || sign === '_') {
          at += 1;
          out += `${sign}(${group()}) `;
        } else {
          out += { '&': ' ', '~': ' ', '\n': ' ', "'": '′' }[sign] ?? sign;
          at += 1;
        }
      }
      return out;
    };
    const words = many(null).replace(/\s+/g, ' ').trim();
    objects.readEquation(words);
    return words;
  }

  const BACK = {
    ...Object.fromEntries(Object.entries(objects.GREEK).map(([name, sign]) => [sign, `\\${name}`])),
    ...Object.fromEntries(
      Object.entries(NAMES)
        .filter(([name, sign]) => sign.trim() && /^[A-Za-z]/.test(name))
        .reverse()
        .map(([name, sign]) => [sign, `\\${name}`])
    )
  };
  Object.assign(BACK, {
    '∑': '\\sum',
    '∏': '\\prod',
    '∫': '\\int',
    '×': '\\times',
    '⋅': '\\cdot',
    '÷': '\\div',
    '±': '\\pm',
    '∈': '\\in',
    '∉': '\\notin',
    '∀': '\\forall',
    '∃': '\\exists',
    '∂': '\\partial',
    '∇': '\\nabla',
    '≈': '\\approx',
    '→': '\\to',
    '∪': '\\cup',
    '∩': '\\cap',
    '⊂': '\\subset',
    '°': '^{\\circ}',
    '−': '-',
    '%': '\\%'
  });
  function mathToLatex(words) {
    const sign = value => (BACK[value] ? BACK[value] + (/^\\[A-Za-z]+$/.test(BACK[value]) ? ' ' : '') : value);
    const scripts = part => `${part.below ? `_{${one(part.below)}}` : ''}${part.above ? `^{${one(part.above)}}` : ''}`;
    const many = parts => parts.map(one).join('');
    const WRITE = {
      number: part => part.value,
      letter: part => sign(part.value),
      sign: part => sign(part.value),
      text: part => `\\text{${plain(part.value)}}`,
      function: part => `\\${part.value} `,
      big: part => `${sign(part.value).trim()}${scripts(part)} `,
      row: part => many(part.parts),
      group: part => `\\left${part.open === '{' ? '\\{' : part.open}${many(part.parts)}\\right${part.close === '}' ? '\\}' : part.close}`,
      sqrt: part => `\\sqrt{${one(part.of)}}`,
      root: part => `\\sqrt[${one(part.which)}]{${one(part.of)}}`,
      fraction: part => `\\frac{${one(part.top)}}{${one(part.bottom)}}`,
      script: part => `${one(part.of).trim()}${scripts(part)}`
    };
    const one = part => WRITE[part.type](part);
    return many(objects.readEquation(words)).trim();
  }

  /* ---------- a .tex file becomes a page ---------- */
  const SPECIAL = {
    '%': '%',
    '&': '&',
    _: '_',
    '#': '#',
    $: '$',
    '{': '{',
    '}': '}',
    ' ': ' ',
    ',': '\u2009',
    '-': '',
    '/': '',
    '@': ''
  };
  const SIGNS = {
    ldots: '…',
    dots: '…',
    textbackslash: '\\',
    textasciitilde: '~',
    textasciicircum: '^',
    textendash: '–',
    textemdash: '—',
    copyright: '©',
    texttrademark: '™',
    textregistered: '®',
    textdegree: '°',
    textbullet: '•',
    texteuro: '€',
    euro: '€',
    pounds: '£',
    S: '§',
    P: '¶',
    dag: '†',
    ss: 'ß',
    ae: 'æ',
    AE: 'Æ',
    oe: 'œ',
    OE: 'Œ',
    o: 'ø',
    O: 'Ø',
    aa: 'å',
    AA: 'Å',
    l: 'ł',
    L: 'Ł',
    i: 'ı',
    LaTeX: 'LaTeX',
    TeX: 'TeX',
    quad: '\u2003',
    qquad: '\u2003\u2003',
    textquotedblleft: '“',
    textquotedblright: '”'
  };
  const ACCENTS = {
    "'": '\u0301',
    '`': '\u0300',
    '^': '\u0302',
    '"': '\u0308',
    '~': '\u0303',
    '=': '\u0304',
    '.': '\u0307',
    c: '\u0327',
    v: '\u030c',
    u: '\u0306',
    H: '\u030b',
    r: '\u030a',
    k: '\u0328'
  };
  const STYLES = {
    textbf: 'strong',
    textit: 'em',
    emph: 'em',
    textsl: 'em',
    underline: 'u',
    textsuperscript: 'sup',
    textsubscript: 'sub',
    sout: 's'
  };
  const HEADINGS = {
    part: 'h1',
    chapter: 'h1',
    section: 'h1',
    subsection: 'h2',
    subsubsection: 'h3',
    paragraph: 'h3',
    subparagraph: 'h3'
  };
  const MATH_PARTS = ['equation', 'displaymath', 'align', 'gather', 'multline', 'eqnarray', 'math', 'flalign'];
  const SILENT = [
    'centering',
    'noindent',
    'indent',
    'newline',
    'par',
    'smallskip',
    'medskip',
    'bigskip',
    'hfill',
    'vfill',
    'maketitle',
    'tableofcontents',
    'listoffigures',
    'listoftables',
    'hline',
    'toprule',
    'midrule',
    'bottomrule',
    'small',
    'footnotesize',
    'scriptsize',
    'tiny',
    'normalsize',
    'large',
    'Large',
    'LARGE',
    'huge',
    'Huge',
    'raggedright',
    'raggedleft',
    'appendix',
    'frontmatter',
    'mainmatter',
    'backmatter',
    'protect',
    'null',
    'relax',
    'itshape',
    'bfseries',
    'normalfont',
    'selectfont',
    'sloppy',
    'onehalfspacing',
    'doublespacing',
    'singlespacing',
    'and'
  ];
  const WITH_WORDS = {
    label: 1,
    vspace: 1,
    'vspace*': 1,
    hspace: 1,
    'hspace*': 1,
    pagestyle: 1,
    thispagestyle: 1,
    usepackage: 1,
    documentclass: 1,
    bibliographystyle: 1,
    bibliography: 1,
    setlength: 2,
    setcounter: 2,
    addtolength: 2,
    color: 1,
    input: 1,
    include: 1,
    index: 1,
    pagenumbering: 1,
    hypersetup: 1,
    cline: 1,
    cmidrule: 1,
    addcontentsline: 3
  };

  function fromLatex(written) {
    if (typeof written !== 'string' || written.length > LONGEST) throw new Error('This LaTeX file is too large to open.');
    const source = written
      .replace(/\r\n?/g, '\n')
      .replace(/(^|[^\\])((?:\\\\)*)%[^\n]*\n[ \t]*/g, '$1$2')
      .replace(/(^|[^\\])((?:\\\\)*)%[^\n]*$/g, '$1$2');
    const start = source.indexOf('\\begin{document}');
    const equations = [];
    const lost = new Set();
    const facts = {};
    const own = new Map();
    const head = start < 0 ? '' : source.slice(0, start);
    let text = start < 0 ? source : source.slice(start + 16).split('\\end{document}')[0];
    let at = 0;

    const block = (open, close) => {
      while (/[ \t\n]/.test(text[at] || '') && text.slice(at).trimStart()[0] === open) at += 1;
      if (text[at] !== open) return null;
      let depth = 0;
      const from = at + 1;
      for (; at < text.length; at += 1) {
        if (text[at] === '\\') {
          at += 1;
          continue;
        }
        if (text[at] === open) depth += 1;
        if (text[at] === close && (depth -= 1) === 0) {
          at += 1;
          return text.slice(from, at - 1);
        }
      }
      throw new Error('A bracket in this LaTeX file is not closed.');
    };
    const given = () => block('{', '}');
    const option = () => (text[at] === '[' ? block('[', ']') : null);
    // Reads another piece of the file with the same rules.
    const inside = (piece, use) => {
      const [before, place] = [text, at];
      [text, at] = [piece, 0];
      try {
        return use();
      } finally {
        [text, at] = [before, place];
      }
    };
    const line = piece => inside(piece ?? '', () => readLine().trim());

    function equation(words, isOwnLine) {
      const clean = words.replace(/\\label\{[^}]*\}/g, '').trim();
      if (!clean) return '';
      const parts = isOwnLine ? clean.split(/\\\\(?:\[[^\]]*\])?/).filter(part => part.trim()) : [clean];
      return parts
        .map(part => {
          try {
            equations.push(mathFromLatex(part));
            return `${MARK}${equations.length - 1}${MARK}`;
          } catch {
            lost.add('some equations, which are kept as they were written');
            return escape(part.trim());
          }
        })
        .join('<br>');
    }

    // Words with their looks, up to the end of a paragraph or of this piece.
    function readLine(stop = () => false) {
      let out = '';
      const open = [];
      while (at < text.length) {
        if (stop()) break;
        const sign = text[at];
        if (sign === '\n' && /^\n[ \t]*\n/.test(text.slice(at))) break;
        if (sign === '\\') {
          const name = /^\\([A-Za-z]+\*?|[^])/.exec(text.slice(at))?.[1];
          if (name === undefined) break;
          if (isBlock(name)) break;
          at += name.length + 1;
          if (/^[A-Za-z]/.test(name)) while (/[ \t]/.test(text[at] || '')) at += 1;
          out += word(name);
          continue;
        }
        if (sign === '$') {
          const isDouble = text[at + 1] === '$';
          const mark = isDouble ? '$$' : '$';
          const end = text.indexOf(mark, at + mark.length);
          if (end < 0) throw new Error('An equation in this LaTeX file is not closed.');
          const words = text.slice(at + mark.length, end);
          at = end + mark.length;
          out += equation(words, isDouble);
          continue;
        }
        at += 1;
        if (sign === '{') open.push('{');
        else if (sign === '}') open.pop();
        else if (sign === '~') out += '\u00a0';
        else if (sign === '\n' || sign === '\t') out += ' ';
        else if (sign === '`') {
          out += text[at] === '`' ? '“' : '‘';
          if (text[at] === '`') at += 1;
        } else if (sign === "'") {
          out += text[at] === "'" ? '”' : '’';
          if (text[at] === "'") at += 1;
        } else if (sign === '-' && text[at] === '-') {
          out += text[at + 1] === '-' ? '—' : '–';
          at += text[at + 1] === '-' ? 2 : 1;
        } else out += escape(sign);
      }
      return out.replace(/ {2,}/g, ' ');
    }
    function word(name) {
      const plainName = name.replace(/\*$/, '');
      if (name === '\\') {
        option();
        return '<br>';
      }
      if (name === '(') {
        const end = text.indexOf('\\)', at);
        const words = text.slice(at, end < 0 ? undefined : end);
        at = end < 0 ? text.length : end + 2;
        return equation(words, false);
      }
      if (name === 'verb' || name === 'verb*') {
        const end = text.indexOf(text[at], at + 1);
        const words = text.slice(at + 1, end);
        at = end + 1;
        return `<span style="font-family: 'JetBrains Mono'">${escape(words)}</span>`;
      }
      if (Object.hasOwn(STYLES, plainName)) return `<${STYLES[plainName]}>${line(given())}</${STYLES[plainName]}>`;
      if (plainName === 'texttt') return `<span style="font-family: 'JetBrains Mono'">${line(given())}</span>`;
      if (plainName === 'href') return `<a href="${escape(given() || '')}">${line(given())}</a>`;
      if (plainName === 'url') {
        const address = given() || '';
        return `<a href="${escape(address)}">${escape(address)}</a>`;
      }
      if (plainName === 'footnote') {
        const note = line(given()).replace(/<[^>]*>/g, '');
        return `<sup class="pages-footnote" data-note="${note.replaceAll('"', '&quot;')}">1</sup>`;
      }
      if (['cite', 'citep', 'citet', 'ref', 'eqref', 'pageref', 'autoref'].includes(plainName)) {
        option();
        lost.add('citations and references, which show their names');
        return `[${escape(given() || '')}]`;
      }
      if (plainName === 'includegraphics') {
        option();
        lost.add('pictures, because they are files of their own');
        return `[Picture: ${escape(given() || '')}]`;
      }
      if (plainName === 'textcolor' || plainName === 'colorbox') {
        given();
        return line(given());
      }
      if (plainName === 'today') return new Date().toLocaleDateString();
      if (Object.hasOwn(SPECIAL, name)) return escape(SPECIAL[name]);
      if (Object.hasOwn(SIGNS, plainName)) {
        if (text.startsWith('{}', at)) at += 2;
        return SIGNS[plainName];
      }
      if (Object.hasOwn(ACCENTS, name)) {
        const letter = text[at] === '{' ? given() : text[at++] || '';
        const bare = letter.replace('\\i', 'i').replace('\\j', 'j');
        return escape((bare.slice(0, 1) + ACCENTS[name]).normalize('NFC') + bare.slice(1));
      }
      if (own.has(name)) return line(own.get(name));
      if (SILENT.includes(plainName)) return '';
      if (Object.hasOwn(WITH_WORDS, name)) {
        option();
        for (let count = 0; count < WITH_WORDS[name]; count += 1) given();
        return '';
      }
      // A command nobody knows: its words are kept.
      lost.add('some commands, of which only the words are kept');
      option();
      let words = '';
      while (text[at] === '{') words += line(given());
      return words;
    }
    const isBlock = name => {
      const plainName = name.replace(/\*$/, '');
      return (
        Object.hasOwn(HEADINGS, plainName) ||
        [
          'begin',
          'end',
          'item',
          'maketitle',
          'newpage',
          'clearpage',
          'pagebreak',
          'tableofcontents',
          'par',
          '[',
          'title',
          'author',
          'date',
          'newcommand',
          'renewcommand',
          'hrule',
          'caption',
          'bigskip',
          'medskip',
          'smallskip'
        ].includes(plainName)
      );
    };

    function table(words) {
      const rows = [];
      let cells = [];
      inside(words, () => {
        let cell = '';
        while (at < text.length) {
          cell += readLine(() => text[at] === '&' || (text[at] === '\\' && (text[at + 1] === '\\' || text.startsWith('\\multicolumn', at))));
          if (text[at] === '&') {
            at += 1;
            cells.push({ html: cell.trim() });
            cell = '';
          } else if (text.startsWith('\\multicolumn', at)) {
            at += 12;
            const across = Math.min(60, Math.max(1, Number(given()) || 1));
            given();
            cells.push({ html: line(given()), across });
            cell = null;
            while (/\s/.test(text[at] || '')) at += 1;
            if (text[at] === '&') at += 1;
            cell = '';
            if (text[at] === '\\' && text[at + 1] === '\\') {
              at += 2;
              option();
              rows.push(cells);
              cells = [];
            }
          } else if (text[at] === '\\' && text[at + 1] === '\\') {
            at += 2;
            option();
            cells.push({ html: cell.trim() });
            rows.push(cells);
            [cells, cell] = [[], ''];
          } else at += 1;
        }
        if (cells.length || cell.trim()) rows.push([...cells, { html: cell.trim() }]);
      });
      const wide = Math.max(1, ...rows.map(row => row.reduce((sum, { across = 1 }) => sum + across, 0)));
      return `<table><tbody>${rows
        .map(row => {
          const missing = wide - row.reduce((sum, { across = 1 }) => sum + across, 0);
          return `<tr>${[...row, ...Array.from({ length: missing }, () => ({ html: '' }))].map(({ html, across }) => `<td${across > 1 ? ` colspan="${across}"` : ''}>${html || '<br>'}</td>`).join('')}</tr>`;
        })
        .join('')}</tbody></table>`;
    }
    // Everything up to the end of a part such as \begin{itemize}.
    function partOf(name) {
      const marks = new RegExp(`\\\\(begin|end)\\{${name.replace('*', '\\*')}\\}`, 'g');
      marks.lastIndex = at;
      let depth = 1;
      for (let found = marks.exec(text); found; found = marks.exec(text)) {
        depth += found[1] === 'begin' ? 1 : -1;
        if (depth === 0) {
          const words = text.slice(at, found.index);
          at = marks.lastIndex;
          return words;
        }
      }
      const words = text.slice(at);
      at = text.length;
      return words;
    }
    function list(tag, words) {
      return inside(words, () => {
        const items = [];
        while (at < text.length) {
          if (/^\\item\b/.test(text.slice(at))) {
            at += 5;
            const name = option();
            items.push(name === null ? [] : [`<strong>${line(name)}</strong> `]);
          } else if (!items.length) {
            at += 1;
            continue;
          }
          const part = text.slice(at);
          const next = /^\\item\b/.test(part) ? '' : readBlock();
          if (next) items.at(-1).push(next);
        }
        const bare = html => html.replace(/^<p>(.*?)<\/p>/s, '$1').replace(/<p>(.*?)<\/p>/gs, '<br>$1');
        return `<${tag}>${items.map(parts => `<li>${bare(parts.join('')) || '<br>'}</li>`).join('')}</${tag}>`;
      });
    }
    function environment(name) {
      const plainName = name.replace(/\*$/, '');
      if (MATH_PARTS.includes(plainName)) return `<p style="text-align: center">${equation(partOf(name).replace(/^\{\d+\}/, ''), true)}</p>`;
      if (['itemize', 'enumerate', 'description'].includes(plainName)) {
        option();
        return list(plainName === 'enumerate' ? 'ol' : 'ul', partOf(name));
      }
      if (['tabular', 'tabularx', 'longtable', 'array', 'tabulary'].includes(plainName)) {
        if (['tabularx', 'tabulary'].includes(plainName)) given();
        option();
        given();
        return table(partOf(name));
      }
      if (['verbatim', 'lstlisting', 'minted'].includes(plainName)) {
        option();
        if (plainName === 'minted') given();
        return partOf(name)
          .replace(/^\n|\n$/g, '')
          .split('\n')
          .map(
            words =>
              `<p class="pages-doc-no-spacing"><span style="font-family: 'JetBrains Mono'">${escape(words).replaceAll(' ', '\u00a0') || '<br>'}</span></p>`
          )
          .join('');
      }
      option();
      if (['thebibliography', 'minipage', 'multicols'].includes(plainName)) given();
      const words = inside(partOf(name), readAll);
      if (['quote', 'quotation', 'verse'].includes(plainName)) return `<blockquote>${words}</blockquote>`;
      if (plainName === 'center') return words.replace(/<(p|h[1-3])>/g, '<$1 style="text-align: center">');
      if (plainName === 'abstract') return `<h2>Abstract</h2>${words}`;
      return words;
    }
    function readBlock() {
      while (/\s/.test(text[at] || '')) at += 1;
      if (at >= text.length) return '';
      const name = /^\\([A-Za-z]+\*?|\[)/.exec(text.slice(at))?.[1];
      if (name && isBlock(name)) {
        at += name.length + 1;
        const plainName = name.replace(/\*$/, '');
        if (Object.hasOwn(HEADINGS, plainName)) {
          option();
          return `<${HEADINGS[plainName]}>${line(given())}</${HEADINGS[plainName]}>`;
        }
        if (plainName === 'begin') return environment(given() || '');
        if (plainName === 'end') {
          given();
          return '';
        }
        if (plainName === '[') {
          const end = text.indexOf('\\]', at);
          const words = text.slice(at, end < 0 ? undefined : end);
          at = end < 0 ? text.length : end + 2;
          return `<p style="text-align: center">${equation(words, true)}</p>`;
        }
        if (['newpage', 'clearpage', 'pagebreak'].includes(plainName)) return '<hr data-pages-page-break="true">';
        if (plainName === 'hrule') return '<hr>';
        if (plainName === 'caption') {
          option();
          return `<p class="pages-doc-caption">${line(given())}</p>`;
        }
        if (['title', 'author', 'date'].includes(plainName)) {
          facts[plainName] = line(given());
          return '';
        }
        if (['newcommand', 'renewcommand'].includes(plainName)) {
          readOwn();
          return '';
        }
        if (plainName === 'maketitle') return titleOf();
        return '';
      }
      const words = readLine().trim();
      return words ? `<p>${words}</p>` : '';
    }
    function readOwn() {
      const name = (text[at] === '{' ? given() : /^\\[A-Za-z]+/.exec(text.slice(at))?.[0]) || '';
      if (text.startsWith(name, at) && name) at += name.length;
      const places = option();
      const words = given();
      if (words !== null && places === null) own.set(name.replace('\\', '').trim(), words);
    }
    const titleOf = () =>
      [
        facts.title && `<p class="pages-doc-title">${facts.title}</p>`,
        facts.author && `<p class="pages-doc-subtitle">${facts.author}</p>`,
        facts.date && `<p>${facts.date}</p>`
      ]
        .filter(Boolean)
        .join('');
    function readAll() {
      let out = '';
      while (at < text.length) {
        const before = at;
        out += readBlock();
        if (at === before) at += 1;
      }
      return out;
    }
    for (const found of head.matchAll(/\\(title|author|date|newcommand|renewcommand)(?![A-Za-z])/g)) {
      inside(head.slice(found.index + found[0].length), () => {
        if (found[1].endsWith('command')) readOwn();
        else facts[found[1]] = line(given());
      });
    }
    const html = readAll();
    const name = (facts.title || '').replace(/<[^>]*>/g, '').trim();
    return {
      html: html || '<p><br></p>',
      equations,
      ...(name && !name.includes(MARK) ? { title: name.slice(0, 200) } : {}),
      warnings: lost.size ? [`From this LaTeX file, these parts are different here: ${[...lost].join('; ')}.`] : []
    };
  }

  /* ---------- a page becomes a .tex file ---------- */
  const PLAIN = {
    '\\': '\\textbackslash{}',
    '{': '\\{',
    '}': '\\}',
    '%': '\\%',
    '&': '\\&',
    _: '\\_',
    '#': '\\#',
    $: '\\$',
    '~': '\\textasciitilde{}',
    '^': '\\textasciicircum{}',
    '“': '``',
    '”': "''",
    '‘': '`',
    '’': "'",
    '–': '--',
    '—': '---',
    '…': '\\ldots{}',
    '\u00a0': '~',
    '€': '\\texteuro{}',
    '°': '\\textdegree{}',
    '☒': '$\\boxtimes$',
    '☐': '$\\square$'
  };
  function plain(words) {
    return String(words).replace(/[\\{}%&_#$~^“”‘’–—…\u00a0€°☒☐]/g, sign => PLAIN[sign]);
  }
  const TAGS = {
    h1: 'section',
    h2: 'subsection',
    h3: 'subsubsection',
    h4: 'paragraph',
    h5: 'paragraph',
    h6: 'paragraph'
  };
  const PAPERS = { A4: 'a4paper', Letter: 'letterpaper', Legal: 'legalpaper' };
  function runWords(run) {
    if (run.footnote !== undefined) return `\\footnote{${plain(run.footnote)}}`;
    if (run.picture?.equation) {
      try {
        return `$${mathToLatex(run.picture.equation)}$`;
      } catch {
        return plain(run.picture.equation);
      }
    }
    if (run.picture) return `[${plain(run.picture.alt || 'Picture')}]`;
    if (!run.text) return '';
    const [, before, words, after] = /^(\s*)(.*?)(\s*)$/s.exec(run.text);
    if (!words) return run.text.includes('\n') ? '\\\\\n' : ' ';
    let out = plain(words).replaceAll('\n', '\\\\\n').replaceAll('\t', '\\quad ');
    if (run.raised === 'super') out = `\\textsuperscript{${out}}`;
    if (run.raised === 'sub') out = `\\textsubscript{${out}}`;
    if (run.strike) out = `\\sout{${out}}`;
    if (run.underline && !run.link) out = `\\underline{${out}}`;
    if (run.italic) out = `\\textit{${out}}`;
    if (run.bold) out = `\\textbf{${out}}`;
    if (/^(?:https?|mailto):/.test(run.link || '')) out = `\\href{${run.link.replace(/[%#\\{}]/g, sign => `\\${sign}`)}}{${out}}`;
    return `${before.includes('\n') ? '\\\\\n' : before && ' '}${out}${after && ' '}`;
  }
  const lineWords = block => (block.runs || []).map(runWords).join('').trim();

  function toLatex(rich, { title = '', page = {}, facts = {} } = {}) {
    const out = [];
    let lists = [];
    const closeLists = (to = 0) => {
      while (lists.length > to) out.push(`${'  '.repeat(lists.length - 1)}\\end{${lists.pop()}}`);
    };
    const write = blocks => {
      for (const block of blocks) {
        if (!block.list) closeLists();
        const words = lineWords(block);
        if (block.list) {
          const level = Math.min(3, block.level || 0);
          const kind = block.list === 'numbers' ? 'enumerate' : 'itemize';
          closeLists(level + 1);
          if (lists.length === level + 1 && lists[level] !== kind) closeLists(level);
          while (lists.length <= level) {
            out.push(`${'  '.repeat(lists.length)}\\begin{${kind}}`);
            lists.push(kind);
          }
          out.push(`${'  '.repeat(lists.length)}\\item ${words}`);
        } else if (block.type === 'break') out.push('\\newpage');
        else if (block.type === 'line') out.push('\\noindent\\rule{\\textwidth}{0.4pt}');
        else if (block.type === 'box') write(block.blocks);
        else if (block.type === 'table') out.push(writeTable(block));
        else if (TAGS[block.type] && words) out.push(`\\${TAGS[block.type]}{${words}}`);
        else if (block.look === 'title' && words) out.push(`\\begin{center}\n{\\Huge ${words}}\n\\end{center}`);
        else if (block.look === 'subtitle' && words) out.push(`\\begin{center}\n{\\Large ${words}}\n\\end{center}`);
        else if (block.type === 'quote' && words) out.push(`\\begin{quote}\n${words}\n\\end{quote}`);
        else if (words && block.runs.length === 1 && block.runs[0].picture?.equation) out.push(`\\[${words.slice(1, -1)}\\]`);
        else if (words)
          out.push(
            {
              center: `\\begin{center}\n${words}\n\\end{center}`,
              right: `\\begin{flushright}\n${words}\n\\end{flushright}`
            }[block.align] || words
          );
      }
    };
    const writeTable = ({ rows, spans }) => {
      const wide = Math.max(1, ...rows.map(row => row.length));
      const lines = rows.map((row, at) => {
        const cells = [];
        row.forEach((cell, column) => {
          const span = spans?.[at]?.[column];
          // Under a box that is joined downwards the place stays empty.
          if (span === null && spans[at].slice(0, column).some((one, before) => one?.across > column - before)) return;
          const words = cell.map(lineWords).filter(Boolean).join(' ');
          cells.push(span?.across > 1 ? `\\multicolumn{${span.across}}{|l|}{${words}}` : words);
        });
        return `${cells.join(' & ')} \\\\ \\hline`;
      });
      return `\\begin{center}\n\\begin{tabular}{|${Array(wide).fill('l').join('|')}|}\n\\hline\n${lines.join('\n')}\n\\end{tabular}\n\\end{center}`;
    };
    write(rich);
    closeLists();
    const head = [
      `\\documentclass[11pt,${PAPERS[page.size] || 'a4paper'}${page.orientation === 'landscape' ? ',landscape' : ''}]{article}`,
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage{amsmath,amssymb,textcomp}',
      '\\usepackage[normalem]{ulem}',
      '\\usepackage[margin=2.54cm]{geometry}',
      '\\usepackage{hyperref}',
      `\\hypersetup{pdftitle={${plain(title)}}${facts.author ? `,pdfauthor={${plain(facts.author)}}` : ''}}`,
      '\\setlength{\\parindent}{0pt}',
      '\\setlength{\\parskip}{6pt}'
    ];
    return `${head.join('\n')}\n\n\\begin{document}\n\n${out.join('\n\n').replace(/\n\n( *\\(?:item|begin\{(?:itemize|enumerate)\}|end\{(?:itemize|enumerate)\}))/g, '\n$1')}\n\n\\end{document}\n`;
  }

  return Object.freeze({
    MARK,
    mathFromLatex,
    mathToLatex,
    fromLatex,
    toLatex
  });
});
