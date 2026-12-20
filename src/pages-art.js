// WordArt, icons, diagrams and effects on letters: what each may hold, and how it is drawn. Nothing here touches the window.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./slide-diagrams') : root.BrightdeskSlideDiagrams, isNode ? require('./shape-library') : root.BrightdeskShapeLibrary);
  if (isNode) module.exports = api;
  else root.BrightdeskPagesArt = api;
})(typeof window === 'undefined' ? globalThis : window, (diagrams, shapes) => {
  'use strict';

  const escape = words => String(words).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);
  const tidy = value => Math.round(value * 100) / 100;
  const colour = (value, other) => (/^#[0-9a-f]{6}$/.test(value) ? value : other);
  const between = (value, low, high, other) => (Number.isFinite(value) ? Math.min(high, Math.max(low, Math.round(value))) : other);
  const FONT = "Inter,'Segoe UI',Helvetica,Arial,sans-serif";
  const sheet = (width, height, inside) => ({
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}</svg>`,
    width,
    height
  });

  /* ---------- WordArt ---------- */
  const BENDS = [
    ['none', 'Straight'],
    ['up', 'Arch up'],
    ['down', 'Arch down'],
    ['circle', 'Circle'],
    ['wave', 'Wave'],
    ['rise', 'Rising'],
    ['fall', 'Falling']
  ];
  // Fill is one colour, or several that run into each other.
  const STYLES = [
    ['Indigo', { fill: ['#4642b8'] }],
    ['Ink', { fill: ['#1f1f24'] }],
    ['White with an indigo edge', { fill: ['#ffffff'], line: '#4642b8', weight: 2 }],
    ['Only an edge', { fill: [], line: '#2b52c0', weight: 2 }],
    ['Blue with a shadow', { fill: ['#2b52c0'], shadow: true }],
    ['Violet with a dark edge', { fill: ['#9a8cf0'], line: '#2b2870', weight: 1.5, shadow: true }],
    ['Sunrise', { fill: ['#f2994a', '#d6336c'] }],
    ['Sunrise with a shadow', { fill: ['#f2994a', '#d6336c'], shadow: true }],
    ['Sea', { fill: ['#2b52c0', '#14a3a8'] }],
    ['Meadow', { fill: ['#1e7b45', '#9bbf3b'], line: '#1f1f24', weight: 0.8 }],
    ['Glowing', { fill: ['#ffffff'], line: '#4642b8', weight: 1, glow: '#8a7bd8' }],
    ['Green, leaning', { fill: ['#107c41'], italic: true, shadow: true }]
  ];
  function readWords(value) {
    const words = typeof value.words === 'string' ? value.words.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    return (
      words && {
        kind: 'wordart',
        words,
        style: between(value.style, 0, STYLES.length - 1, 0),
        bend: BENDS.some(([id]) => id === value.bend) ? value.bend : 'none',
        size: between(value.size, 12, 120, 40)
      }
    );
  }
  // How large the drawing is, and the line the letters stand on. `long` is how wide the words are when they are straight.
  function placeWords({ bend, size }, long) {
    const high = size * (4 / 3);
    const edge = Math.ceil(high * 0.3);
    if (bend === 'circle') {
      const radius = Math.max(high * 1.2, (long * 1.08) / (2 * Math.PI));
      const middle = tidy(radius + high + edge);
      const whole = Math.ceil(middle * 2);
      const [low, top, round] = [tidy(middle + radius), tidy(middle - radius), tidy(radius)];
      // It begins at the bottom, so the middle of the words is at the top.
      return {
        width: whole,
        height: whole,
        way: `M${middle} ${low}A${round} ${round} 0 0 1 ${middle} ${top}A${round} ${round} 0 0 1 ${middle} ${low}`
      };
    }
    const width = Math.ceil(long + edge * 2);
    const right = width - edge;
    if (bend === 'up' || bend === 'down') {
      const deep = tidy(Math.max(high * 0.6, long * 0.22));
      const height = Math.ceil(deep + high * 1.5 + edge);
      const [from, over] = bend === 'up' ? [height - edge - high * 0.2, -1] : [high + edge, 1];
      return {
        width,
        height,
        way: `M${edge} ${tidy(from)}Q${tidy(width / 2)} ${tidy(from + over * deep * 2)} ${right} ${tidy(from)}`
      };
    }
    const swing = { wave: high * 0.75, rise: long * 0.12, fall: long * 0.12 }[bend] || 0;
    const height = Math.ceil(high * 1.4 + edge + swing * 2);
    const middle = height / 2 + high * 0.33;
    const at = (x, y) => `${tidy(x)} ${tidy(y)}`;
    if (bend === 'wave') {
      const part = long / 2;
      const up = `${at(edge + part * 0.36, middle - swing * 1.5)} ${at(edge + part * 0.64, middle - swing * 1.5)} ${at(edge + part, middle)}`;
      return {
        width,
        height,
        way: `M${at(edge, middle)}C${up}S${at(right - part * 0.36, middle + swing * 1.5)} ${at(right, middle)}`
      };
    }
    const tilt = bend === 'rise' ? swing : bend === 'fall' ? -swing : 0;
    return {
      width,
      height,
      way: `M${at(edge, middle + tilt)}L${at(right, middle - tilt)}`
    };
  }
  function drawWords(object, long) {
    const { width, height, way } = placeWords(object, long);
    const { fill, line, weight = 0, shadow, glow, italic } = STYLES[object.style][1];
    const high = tidy(object.size * (4 / 3));
    const defs = [`<path id="way" d="${way}"/>`];
    if (fill.length > 1) {
      const stops = fill.map((one, at) => `<stop offset="${at / (fill.length - 1)}" stop-color="${one}"/>`);
      defs.push(`<linearGradient id="fill" x1="0" y1="0" x2="1" y2="0.35">${stops.join('')}</linearGradient>`);
    }
    const drop = look => defs.push(`<filter id="look" x="-20%" y="-30%" width="140%" height="160%"><feDropShadow ${look}/></filter>`);
    if (shadow) drop(`dx="${tidy(high * 0.05)}" dy="${tidy(high * 0.06)}" stdDeviation="${tidy(high * 0.04)}" flood-opacity="0.45"`);
    if (glow) drop(`dx="0" dy="0" stdDeviation="${tidy(high * 0.12)}" flood-color="${glow}"`);
    const look = [
      `font-family="${FONT}" font-size="${high}" font-weight="800" text-anchor="middle" fill="${fill.length > 1 ? 'url(#fill)' : fill[0] || 'none'}"`,
      italic && 'font-style="italic"',
      line && `stroke="${line}" stroke-width="${tidy((weight * high) / 40)}" stroke-linejoin="round" paint-order="stroke"`,
      (shadow || glow) && 'filter="url(#look)"'
    ].filter(Boolean);
    return sheet(
      width,
      height,
      `<defs>${defs.join('')}</defs><text ${look.join(' ')}><textPath href="#way" startOffset="50%">${escape(object.words)}</textPath></text>`
    );
  }

  /* ---------- icons ---------- */
  // Only the letters and numbers that draw lines.
  const WAY = /^m[achlmqstvz\d\s.,e+-]*$/i;
  function readIcon(value) {
    if (typeof value.way !== 'string' || value.way.length > 50_000 || !WAY.test(value.way)) return null;
    return {
      kind: 'icon',
      name: typeof value.name === 'string' ? value.name.replace(/[^a-z0-9-]/gi, '').slice(0, 60) : '',
      way: value.way,
      solid: value.solid === true,
      colour: colour(value.colour, '#1f1f24'),
      size: between(value.size, 16, 600, 96)
    };
  }
  function drawIcon({ way, solid, colour: ink, size }) {
    const look = solid ? `fill="${ink}" fill-rule="evenodd"` : `fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;
    return sheet(size, size, `<svg x="0" y="0" width="${size}" height="${size}" viewBox="-4 -4 108 108"><path d="${way}" ${look}/></svg>`);
  }

  /* ---------- diagrams ---------- */
  const isDark = value => [1, 3, 5].reduce((sum, at, n) => sum + parseInt(value.slice(at, at + 2), 16) * [0.3, 0.59, 0.11][n], 0) < 140;
  function readDiagram(value) {
    if (!diagrams.has(value.type) || !diagrams.check(value.words)) return null;
    return {
      kind: 'diagram',
      type: value.type,
      words: value.words.replace(/\s+$/, ''),
      colour: colour(value.colour, '#4642b8'),
      many: value.many === true,
      width: between(value.width, 120, 1000, 560),
      height: between(value.height, 80, 1000, 300)
    };
  }
  function drawDiagram({ type, words, colour: accent, many, width, height }, { bare = false } = {}) {
    const parts = diagrams.partsOf({
      kind: type,
      text: words,
      accent,
      colours: many ? 'many' : 'one',
      width,
      height
    });
    const inside = parts.map(part => {
      const way =
        diagrams.wayOf(part)?.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${tidy((x * part.width) / 100)} ${tidy((y * part.height) / 100)}`) ||
        shapes.pathsOf(part.form, part.width, part.height).d;
      const turn = `translate(${part.x} ${part.y}) rotate(${part.rotation} ${part.width / 2} ${part.height / 2})`;
      const edge = part.stroke ? ` stroke="${part.stroke}" stroke-width="${part.strokeWidth}"` : '';
      const look = [
        'box-sizing:border-box;display:flex;flex-direction:column;width:100%;height:100%;white-space:pre-wrap;overflow-wrap:anywhere',
        `justify-content:${part.isLow ? 'flex-end' : 'center'}`,
        `padding:4px ${part.inset + 8}px`,
        `font:${tidy((part.size * 4) / 3)}px/1.2 ${FONT}`,
        `color:${isDark(part.fill) ? '#ffffff' : '#1f1f24'}`,
        `text-align:${part.align === 'left' ? 'left' : 'center'}`
      ].join(';');
      const text =
        part.text && !bare
          ? `<foreignObject width="${part.width}" height="${part.height}"><div xmlns="http://www.w3.org/1999/xhtml" style="${look}">${escape(part.text)}</div></foreignObject>`
          : '';
      return `<g transform="${turn}"><path d="${way}" fill="${part.fill}" fill-opacity="${part.seeThrough || 1}"${edge}/>${text}</g>`;
    });
    return sheet(width, height, inside.join(''));
  }

  /* ---------- effects on letters ---------- */
  const SOLID = value => `<w14:solidFill><w14:srgbClr w14:val="${value}"/></w14:solidFill>`;
  const CLEAR = (value, clear) => `<w14:srgbClr w14:val="${value}"><w14:alpha w14:val="${clear}"/></w14:srgbClr>`;
  const named = values =>
    Object.entries(values)
      .map(([name, value]) => `w14:${name}="${value}"`)
      .join(' ');
  const EFFECTS = Object.freeze({
    shadow: {
      caption: 'Shadow',
      word: [
        `<w14:shadow ${named({ blurRad: 50800, dist: 38100, dir: 2700000, sx: 100000, sy: 100000, kx: 0, ky: 0, algn: 'tl' })}>${CLEAR('000000', 60000)}</w14:shadow>`
      ]
    },
    glow: {
      caption: 'Glow',
      word: [`<w14:glow ${named({ rad: 101600 })}>${CLEAR('8A7BD8', 45000)}</w14:glow>`]
    },
    outline: {
      caption: 'Outline',
      word: [
        `<w14:textOutline ${named({ w: 9525, cap: 'flat', cmpd: 'sng', algn: 'ctr' })}>${SOLID('4642B8')}<w14:prstDash w14:val="solid"/><w14:round/></w14:textOutline>`,
        '<w14:textFill><w14:noFill/></w14:textFill>'
      ]
    }
  });

  return Object.freeze({
    BENDS,
    STYLES,
    EFFECTS,
    DIAGRAMS: diagrams.NAMES,
    startOf: diagrams.startOf,
    readWords,
    drawWords,
    readIcon,
    drawIcon,
    readDiagram,
    drawDiagram
  });
});
