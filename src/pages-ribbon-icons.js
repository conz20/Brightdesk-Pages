// Original Brightdesk line icons and lookup for the Pages ribbon.
(() => {
  'use strict';

  const ICON_PATHS = Object.freeze({
    save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
    macros: 'M5 3h10l4 4v14H5zM15 3v4h4M10 10.500l5 3.500-5 3.500z',
    record: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
    comment: 'M4 5h16v11H11l-4 4v-4H4zM12 8v5M9.500 10.500h5',
    comments: 'M3 4h13v9H9l-3 3v-3H3zM19 8h2v9h-3v3l-3-3h-4',
    trackChanges: 'M4 4h10v4M4 4v16h7M7 8h4M7 12h3M20 9l-8 8-1 3 3-1 8-8z',
    accept: 'M6 3h9l3 3v5M6 3v18h6M9 8h5M9 12h3M14 17l2.500 2.500L21 15',
    reject: 'M6 3h9l3 3v5M6 3v18h6M9 8h5M9 12h3M15 15l5 5M20 15l-5 5',
    previous: 'M12 19V6M7 11l5-5 5 5',
    next: 'M12 5v13M7 13l5 5 5-5',
    undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6',
    redo: 'm15 7 5 5-5 5M20 12H10a6 6 0 0 0-6 6',
    bullets: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
    numbering: 'M10 6h11M10 12h11M10 18h11M4 4l1.500-1v6M3.500 15h3l-3 4h3',
    quote: 'M5 5v14M10 8h10M10 12h10M10 16h6',
    alignLeft: 'M4 6h16M4 10h10M4 14h16M4 18h10',
    alignCentre: 'M4 6h16M7 10h10M4 14h16M7 18h10',
    alignRight: 'M4 6h16M10 10h10M4 14h16M10 18h10',
    justify: 'M4 6h16M4 10h16M4 14h16M4 18h16',
    find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5',
    export: 'M12 15V3M8 7l4-4 4 4M4 14v7h16v-7',
    columns: 'M4 5h7M4 9h7M4 13h7M4 17h7M13 5h7M13 9h7M13 13h7M13 17h7',
    textBox: 'M4 5h16v14H4zM8 9h8M12 9v7',
    wrapInline: 'M3 6h18M3 18h18M3 12h4M17 12h4M9 9h6v6H9z',
    wrapLeft: 'M3 7h8v8H3zM14 7h7M14 11h7M14 15h7M3 19h18',
    wrapCentre: 'M3 4h18M3 20h18M8 8h8v8H8z',
    wrapRight: 'M13 7h8v8h-8zM3 7h7M3 11h7M3 15h7M3 19h18',
    crop: 'M7 2v15h15M2 7h15v15',
    fill: 'M5 12l7-7 7 7-7 7zM12 5 9 2M20 16s2 2.500 2 4a2 2 0 0 1-4 0c0-1.500 2-4 2-4',
    shapes: 'M3 11h9v9H3zM15.500 4a5 5 0 1 1 0 10 5 5 0 0 1-3-1M8 8l3-5 3 4',
    chart: 'M4 4v16h17M8 16v-5M12 16V7M16 16v-7M20 16v-3',
    pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
    marker: 'M9 14l8-10 4 3-8 10zM9 14l4 3-2 2H6zM3 21h18',
    eraser: 'M8 20 3 15 14 4l7 7-9 9zM9 9l7 7M8 20h13',
    equation: 'M3 13h3l3 7L13 4h8M14 11l6 7M20 11l-6 7',
    levels: 'M3 5h3M9 5h12M7 11h3M13 11h8M11 17h3M17 17h4M3 5v12h4',
    tabs: 'M3 12h13M12 8l4 4-4 4M20 5v14',
    styleSet: 'M4 19 10 5l6 14M6.500 14h7M18 13l1 2.500 2.500.500-2 1.500.500 2.500-2-1.500-2 1.500.500-2.500-2-1.500 2.500-.500z',
    tableHead: 'M4 5h16v14H4zM4 10h16M4 7.500h16M10 10v9',
    tableTotal: 'M4 5h16v14H4zM4 14h16M4 16.500h16M10 5v9',
    tableBands: 'M4 5h16v14H4zM4 8h16M4 11h16M4 14h16M4 16.500h16',
    tableDelete: 'M4 5h16v6M4 5v14h7M4 10h12M10 5v14M15 15l6 6M21 15l-6 6',
    rowAbove: 'M4 12h16v8H4zM10 12v8M12 9V3M9 6h6',
    rowBelow: 'M4 4h16v8H4zM10 4v8M12 15v6M9 18h6',
    columnLeft: 'M12 4h8v16h-8zM12 10h8M9 12H3M6 9v6',
    columnRight: 'M4 4h8v16H4zM4 10h8M15 12h6M18 9v6',
    mergeCells: 'M4 5h16v14H4zM4 9h16M4 15h16M7 12h3M9 10.500 10.500 12 9 13.500M17 12h-3M15 10.500 13.500 12l1.500 1.500',
    splitCells: 'M4 5h16v14H4zM4 9h16M4 15h16M12 9v6',
    evenColumns: 'M4 5h16v14H4zM9.300 5v14M14.700 5v14M4 10h16',
    fitColumns: 'M4 5h16v14H4zM13 5v14M6.500 12h4M15.500 12h2',
    sum: 'M18 7V4H6l7 8-7 8h12v-3',
    repeatHead: 'M5 3h14v7H5zM5 6h14M5 14h14v7H5zM5 17h14M8 4.500h3M8 15.500h3',
    lineNumbers:
      'M10 6h10M10 12h10M10 18h10M4 4.500 5.500 4v4M4 11c0-1.500 2.500-1.500 2.500 0 0 1-2.500 2-2.500 3h2.500M4 17h2l-1 1.200c2 0 1.500 2.300-1 2.300',
    hyphen: 'M3 7h11M3 12h5M11 12h4M3 17h8M18 5v14M16 17l2 2 2-2',
    borders: 'M4 4h16v16H4zM8 9h8M8 12h8M8 15h5',
    letterSpace: 'M7 15 9.500 7l2.500 8M8 12.500h3M14 7l2 8 2-8M4 19h16M6 17l-2 2 2 2M18 17l2 2-2 2',
    pictureLook: 'M12 4a8 8 0 1 0 0 16zM12 4a8 8 0 0 1 0 16M12 8h5M12 12h7.500M12 16h5',
    cutout:
      'M12 5a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7M6 20c0-4 2.500-6 6-6s6 2 6 6M3 4h.01M7 4h.01M17 4h.01M21 4h.01M3 8h.01M21 8h.01M3 12h.01M21 12h.01M3 16h.01M21 16h.01',
    table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
    line: 'M4 12h16M7 7h10M7 17h10',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
    pageBreak: 'M6 10V3h12v7M6 14v7h12v-7M3 12h3M9 12h2M13 12h2M18 12h3',
    contents: 'M5 3h14v18H5zM8 8h8M8 12h5M8 16h5M16 12h.01M16 16h.01',
    count: 'M9 4 7 20M17 4l-2 16M4 9h17M3 15h17',
    proofing: 'M4 12l5 5L20 6',
    grammar: 'M4 5h16M4 9h10M4 18c1.300-2 2.700-2 4 0s2.700 2 4 0M14 16l3 3 5-6',
    thesaurus: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 9h6M12.500 6.500 15 9l-2.500 2.500',
    compare: 'M3 4h7v16H3zM14 4h7v16h-7zM5 8h3M5 12h3M16 8h3M16 12h3M16 16h3',
    envelope: 'M3 6h18v12H3zM3 6l9 7 9-7',
    labels: 'M3 4h8v6H3zM13 4h8v6h-8zM3 14h8v6H3zM13 14h8v6h-8zM5 7h4M15 7h4M5 17h4M15 17h4',
    speak: 'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11',
    stop: 'M6 6h12v12H6z',
    pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
    formText: 'M3 7h18v10H3zM7 10v4M10 14h6',
    formTick: 'M4 4h16v16H4zM8 12.500l3 3 5.500-7',
    formList: 'M3 7h18v10H3zM15 7v10M17 11l1.500 2 1.500-2M6 12h6',
    preview: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
    light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
    dark: 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z',
    computer: 'M3 5h18v12H3zM12 17v4M8 21h8',
    zoomOut: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5M8 11h6',
    zoomIn: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5M8 11h6M11 8v6',
    ruler: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4',
    focus: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    paste: 'M8 5H5v16h7M16 5h3v4M8 3h8v4H8zM12 11h8v10h-8zM14 14h4M14 17h4',
    cut: 'M8 16 17 3M16 16 7 3M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
    copy: 'M15 8V3H4v13h4M9 8h11v13H9z',
    eraser: 'M4 15 13 6l6 6-8 8H8zM8 11l6 6',
    outdent: 'M4 5h16M12 10h8M12 14h8M4 19h16M8 9l-3 3 3 3',
    indent: 'M4 5h16M12 10h8M12 14h8M4 19h16M5 9l3 3-3 3',
    lineSpacing: 'M11 6h9M11 12h9M11 18h9M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2',
    replace: 'M4 7h9M11 17h9M11 4l3 3-3 3M13 14l-3 3 3 3',
    select: 'M6 3l12 11h-6l3 6-3 1-3-6-3 4z',
    up: 'M7 14l5-5 5 5',
    down: 'M7 10l5 5 5-5',
    close: 'M6 6l12 12M18 6 6 18',
    pane: 'M4 5h16v14H4zM9 5v14',
    update: 'M19 12a7 7 0 1 1-2-5M18 3v5h-5',
    language: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c-5 6-5 12 0 18M12 3c5 6 5 12 0 18',
    cover: 'M5 3h14v18H5zM8 7h8M8 10h5M8 16h8v2H8z',
    blank: 'M6 3h8l4 4v14H6zM14 3v4h4',
    picture: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M16 8.5a1 1 0 1 0 .01 0',
    icons: 'M7 3.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M14 4h6v6h-6zM7 14l4 6H3zM17 20s-4-2.500-4-4.500a2 2 0 0 1 4-.5 2 2 0 0 1 4 .5c0 2-4 4.500-4 4.500',
    diagram: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
    wordArt: 'M4 17 10 4h1l6 13M6.500 12h8M3 20c5-2 12 2 18-1',
    textEffect: 'M5 18 11 5h1l6 13M7.500 13h8M19 5v3M17.500 6.500h3',
    splitWindow: 'M4 4h16v16H4zM4 12h16M8 8h8M8 16h8',
    bookmark: 'M6 3h12v18l-6-5-6 5z',
    indexMark: 'M3 19 8 5l5 14M5 14h6M16 5h5v9l-2.500-2-2.500 2z',
    indexList: 'M4 4h7M4 8h5M6 12h5M4 16h6M4 20h7M14 4h6M14 8h5M16 12h4M14 16h6M14 20h5',
    figureList: 'M3 4h7v6H3zM3 14h7v6H3zM13 5h2M17 5h1M20 5h1M13 9h8M13 15h2M17 15h1M20 15h1M13 19h8',
    quickPart: 'M4 5h16v5H4zM4 14h7v6H4zM15 17h6M18 14v6',
    fillIn: 'M3 7h18v10H3zM7 10v4M6 10h2M6 14h2M11 14h6',
    signature: 'M3 20h18M4 15c3-9 6-11 7-9s-5 9-3 9 4-6 5-5-1 4 0 4 2-2 3-2 0 2 4 1',
    lock: 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3M12 15v2',
    key: 'M8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12h9M18 12v4M15 12v3',
    inspect: 'M5 3h9l4 4v4M5 3v18h6M8 8h5M8 12h3M15 13a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M17.500 19 21 22',
    facts: 'M4 4h16v16H4zM8 9h.01M11 9h6M8 13h.01M11 13h6M8 17h.01M11 17h4',
    link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
    pageNumber: 'M6 3h12v18H6zM10.5 14l-1 5M13.5 14l-1 5M9 15.500h5.500M8.7 17.500h5.5',
    dropCap: 'M3 13 6.5 4 10 13M4.3 10h4.400M13 5h8M13 9h8M13 13h8M3 17h18M3 21h12',
    symbol: 'M5 20h4.500v-2.500a7 7 0 1 1 5 0V20H19',
    margins: 'M4 3h16v18H4zM8 3v18M16 3v18M4 7h16M4 17h16',
    orientation: 'M4 3h9v12H4zM9 15v6h12v-9h-8',
    paper: 'M8 3h12v18H8zM4 3v18M2.5 5 4 3l1.5 2M2.5 19 4 21l1.5-2',
    caption: 'M4 4h16v10H4zM7 18h10M9 21h6',
    people: 'M9 5a3 3 0 1 0 .01 0M3 20c0-5 2-7 6-7s6 2 6 7M16 6a2.5 2.5 0 1 1 1 5M17 13c3 .5 4 3 4 6',
    mergeField: 'M8 6 3 12l5 6M16 6l5 6-5 6M10 12h4',
    email: 'M3 5h18v14H3zM3 7l9 7 9-7',
    emailFile: 'M3 5h18v7M3 5v14h9M3 7l9 7 9-7M18 21v-6M15.5 17.5 18 15l2.5 2.5',
    share: 'M13 5l7 6-7 6v-4c-5 0-7 2-9 5 0-6 3-9 9-9z',
    microphone: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M6 11v1a6 6 0 0 0 12 0v-1M12 18v3M8 21h8',
    painter: 'M5 4h12v5H5zM17 6h3v6h-8v3M10.500 15h3v6h-3z',
    sort: 'M4 10 6.500 4 9 10M5 8h3M4 14h5l-5 6h5M17 4v16M13.500 16.500 17 20l3.500-3.500',
    proofStatus: 'M11 20H6V3h9l4 4v4M15 3v4h4M14 17.500l2.500 2.500 5-5.500',
    accessibility: 'M12 3a1.800 1.800 0 1 0 .01 0M4.500 8.500l5 1.500v4l-2 7M19.500 8.500l-5 1.500v4l2 7M9.500 14h5',
    printLayout: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 15h7M9 18h4',
    webLayout: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c-5 6-5 12 0 18M12 3c5 6 5 12 0 18',
    outlineView: 'M3 6h13M7 12h14M3 18h13',
    draftView: 'M3 5h13M3 10h8M3 15h5M20.500 6.500 11 17l-1 4 4-1.500 9-10z'
  });

  // The part of an icon drawn again in the app colour.
  const ICON_ACCENTS = Object.freeze({
    save: 'M8 4v5h7V4M8 20v-6h8v6',
    bullets: 'M4 6h.01M4 12h.01M4 18h.01',
    numbering: 'M4 4l1.5-1v6M3.5 15h3l-3 4h3',
    paste: 'M12 11h8v10h-8zM14 14h4M14 17h4',
    cut: 'M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
    copy: 'M9 8h11v13H9z',
    eraser: 'M8 11l6 6',
    outdent: 'M8 9l-3 3 3 3',
    indent: 'M5 9l3 3-3 3',
    lineSpacing: 'M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2',
    replace: 'M11 4l3 3-3 3M13 14l-3 3 3 3',
    speak: 'M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
    export: 'M12 15V3M8 7l4-4 4 4',
    table: 'M4 10h16',
    pane: 'M9 5v14',
    update: 'M18 3v5h-5',
    language: 'M3 12h18M12 3c-5 6-5 12 0 18M12 3c5 6 5 12 0 18',
    cover: 'M8 16h8v2H8z',
    blank: 'M14 3v4h4',
    picture: 'M3 16l5-5 4 4 3-3 6 6',
    link: 'M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
    pageNumber: 'M10.5 14l-1 5M13.5 14l-1 5M9 15.5h5.500M8.7 17.5h5.5',
    dropCap: 'M3 13 6.5 4 10 13M4.3 10h4.4',
    margins: 'M8 3v18M16 3v18M4 7h16M4 17h16',
    orientation: 'M9 15v6h12v-9h-8',
    paper: 'M4 3v18M2.5 5 4 3l1.5 2M2.5 19 4 21l1.5-2',
    caption: 'M7 18h10M9 21h6',
    people: 'M16 6a2.5 2.5 0 1 1 1 5M17 13c3 .5 4 3 4 6',
    mergeField: 'M10 12h4',
    email: 'M3 7l9 7 9-7',
    emailFile: 'M18 21v-6M15.5 17.5 18 15l2.5 2.5',
    microphone: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3'
  });

  // Keys starting with "=" are literal captions; the rest are common.* translation keys.
  const TOOL_ICONS = Object.freeze({
    bold: { glyph: 'B', layout: 'compact' },
    italic: { glyph: 'I', layout: 'compact' },
    underline: { glyph: 'U', layout: 'compact' },
    heading1: { glyph: 'H1', layout: 'compact' },
    heading2: { glyph: 'H2', layout: 'compact' },
    bullets: { icon: 'bullets', layout: 'compact' },
    numbering: { icon: 'numbering', layout: 'compact' },
    quote: { icon: 'quote', layout: 'compact' },
    alignLeft: { icon: 'alignLeft', layout: 'compact' },
    centre: { icon: 'alignCentre', layout: 'compact' },
    alignRight: { icon: 'alignRight', layout: 'compact' },
    justify: { icon: 'justify', layout: 'compact' },
    undo: { icon: 'undo', layout: 'compact' },
    redo: { icon: 'redo', layout: 'compact' },
    pdf: { icon: 'export', layout: 'large' },
    table: { icon: 'table', layout: 'large' },
    horizontalLine: { icon: 'line', layout: 'large' },
    date: { icon: 'calendar', layout: 'large' },
    wordCount: { icon: 'count', layout: 'large' },
    spellCheck: { icon: 'proofing', layout: 'large' },
    zoomOut: { icon: 'zoomOut', layout: 'large' },
    zoomIn: { icon: 'zoomIn', layout: 'large' },
    focusMode: { icon: 'focus', layout: 'large' },
    '=Find & Replace': { icon: 'find', layout: 'large' },
    '=Page break': { icon: 'pageBreak', layout: 'large' },
    '=Table of contents': { icon: 'contents', layout: 'large' },
    '=Read aloud / Pause': { icon: 'speak', layout: 'large' },
    '=Stop': { icon: 'stop', layout: 'large' },
    '=Check spelling': { icon: 'proofing', layout: 'large' },
    '=WordCraft Pages preview': { icon: 'preview', layout: 'large' },
    '=Original Word package preview': { icon: 'preview', layout: 'large' },
    '=Split': { icon: 'splitWindow', layout: 'large' },
    '=Light': { icon: 'light', layout: 'large' },
    '=Dark': { icon: 'dark', layout: 'large' },
    '=Use system setting': { icon: 'computer', layout: 'large' },
    '=100%': { glyph: '100%', layout: 'large' },
    '=Show ruler': { icon: 'ruler', layout: 'large' },
    '=Navigation pane': { icon: 'pane', layout: 'large' }
  });

  // Ribbon groups are named by translation key; a name without a translation is shown as written.
  function captionFor(name, translate) {
    const translated = translate(name);
    return translated === `common.${name}` ? name : translated;
  }

  function createLookup(translate) {
    const byCaption = new Map(Object.entries(TOOL_ICONS).map(([key, entry]) => [key.startsWith('=') ? key.slice(1) : translate(key), entry]));
    return caption => byCaption.get(caption) || null;
  }

  function createIcon(name, size = 18) {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    for (const [key, value] of Object.entries({
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false'
    }))
      svg.setAttribute(key, String(value));
    const drawing = document.createElementNS(namespace, 'path');
    drawing.setAttribute('d', ICON_PATHS[name]);
    svg.append(drawing);
    if (ICON_ACCENTS[name]) {
      const accent = document.createElementNS(namespace, 'path');
      accent.setAttribute('d', ICON_ACCENTS[name]);
      accent.setAttribute('class', 'icon-accent');
      svg.append(accent);
    }
    return svg;
  }

  function decorateTool(button, caption, entry) {
    if (!entry) return;
    button.classList.add(`tool-${entry.layout}`);
    const mark = entry.glyph ? document.createElement('span') : createIcon(entry.icon, entry.layout === 'large' ? 22 : 17);
    if (entry.glyph) {
      mark.className = 'tool-glyph';
      mark.textContent = entry.glyph;
      mark.setAttribute('aria-hidden', 'true');
    }
    if (entry.layout === 'compact' || entry.glyph === caption) {
      button.setAttribute('aria-label', caption);
      button.replaceChildren(mark);
      return;
    }
    const text = document.createElement('span');
    text.className = 'tool-caption';
    text.textContent = caption;
    button.replaceChildren(mark, text);
  }

  function countWords(text) {
    return (String(text || '').match(/\S+/g) || []).length;
  }

  const api = {
    ICON_PATHS,
    ICON_ACCENTS,
    TOOL_ICONS,
    captionFor,
    createLookup,
    createIcon,
    decorateTool,
    countWords
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskPagesRibbonIcons = api;
})();
