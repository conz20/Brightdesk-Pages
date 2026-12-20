// Shows the words of the Pages window in the chosen language. The words are in src/window-words.
// Only the window itself is translated. A document, a file name or a style somebody made never is.
(function attachBrightdeskWindowWords() {
  // The parts of the window that Brightdesk wrote. Anything outside them stays as it is.
  const PLACES = [
    '#pages-autosave-control',
    '#pages-command-search',
    '#pages-ribbon-utility-bar',
    '#pages-quick-access',
    '#pages-file-button',
    '#save-status',
    '#ribbon-tabs',
    '#toolbar',
    '#pages-navigation-pane',
    '#pages-status-bar',
  ];
  // Words of the person inside those places: headings, pages of the document and fonts.
  const OWN_WORDS =
    '[contenteditable="true"], .pages-document-page, .pages-outline-item, .pages-page-link span, [data-style^="own-"], .language-card';
  const ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'data-tooltip'];
  const SHORTCUTS =
    /^(.*?)((?: \((?:(?:Ctrl|Alt|Shift|Cmd)\+[^)]*|F\d{1,2}|(?:Shift|Alt|Ctrl)\+F\d{1,2})\))+)$/;

  function makeTranslator(words) {
    const patterns = Object.keys(words)
      .filter((key) => key.includes('{'))
      .map((key) => ({
        names: [...key.matchAll(/\{(\w+)\}/g)].map((match) => match[1]),
        // Numbers for counts and pages, a known word for a style.
        match: new RegExp(
          `^${key
            .split(/\{\w+\}/)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('(.+?)')}$`,
        ),
        shown: words[key],
      }));
    const known = (text) => (Object.hasOwn(words, text) ? words[text] : null);
    return function translate(text) {
      const whole = known(text);
      if (whole !== null) return whole;
      const shortcut = SHORTCUTS.exec(text);
      if (shortcut) return translate(shortcut[1]) + shortcut[2];
      // 'Margins: Normal' is two known words.
      const pair = text.split(': ');
      if (pair.length === 2 && known(pair[0]) !== null)
        return `${known(pair[0])}: ${translate(pair[1])}`;
      for (const { names, match, shown } of patterns) {
        const found = match.exec(text);
        if (!found) continue;
        const values = found.slice(1);
        if (
          !values.every(
            (value) =>
              /^[\d.,\s\u00a0\u202f’']+$/.test(value) || known(value) !== null,
          )
        )
          continue;
        return shown.replace(
          /\{(\w+)\}/g,
          (mark, name) =>
            known(values[names.indexOf(name)]) ?? values[names.indexOf(name)],
        );
      }
      return text;
    };
  }

  let translate = (text) => text;
  // Some buttons are written in the chosen language from the start. This finds their English names.
  let englishNames = {};
  // What the program wrote and what is shown instead, for each text and attribute.
  const texts = new WeakMap();
  const attributes = new WeakMap();

  function put(written, shownNow, write) {
    const english =
      written && written.shown === shownNow ? written.english : shownNow;
    const trimmed = english.trim();
    const shown = trimmed
      ? english.replace(trimmed, () => translate(trimmed.replace(/\s+/g, ' ')))
      : english;
    const unchanged =
      translate(trimmed.replace(/\s+/g, ' ')) === trimmed.replace(/\s+/g, ' ');
    const next = unchanged ? english : shown;
    if (next !== shownNow) write(next);
    return { english, shown: next };
  }
  function translateText(node) {
    const parent = node.parentElement;
    if (
      !parent ||
      parent.closest(OWN_WORDS) ||
      /^(?:SCRIPT|STYLE|TEXTAREA)$/.test(parent.tagName)
    )
      return;
    // Without a value of its own, a choice would be saved as the translated word.
    if (parent.tagName === 'OPTION' && !parent.hasAttribute('value'))
      parent.setAttribute('value', parent.textContent.trim());
    texts.set(
      node,
      put(texts.get(node), node.data, (next) => {
        node.data = next;
      }),
    );
  }
  function translateAttributes(element) {
    if (element.closest(OWN_WORDS)) return;
    for (const name of ATTRIBUTES) {
      if (!element.hasAttribute(name)) continue;
      const written = attributes.get(element) || {};
      written[name] = put(written[name], element.getAttribute(name), (next) =>
        element.setAttribute(name, next),
      );
      attributes.set(element, written);
    }
  }
  function translateAll(root) {
    if (root.nodeType === Node.TEXT_NODE) return translateText(root);
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    translateAttributes(root);
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      if (walker.currentNode.nodeType === Node.TEXT_NODE)
        translateText(walker.currentNode);
      else translateAttributes(walker.currentNode);
    }
  }

  let observer = null;
  let active = false;
  function setWords(words, names = {}) {
    englishNames = names;
    const next = words && typeof words === 'object' ? words : {};
    const isEmpty = !Object.keys(next).length;
    // English needs no work at all, unless another language was shown before.
    if (isEmpty && !active) return;
    active = !isEmpty;
    translate = makeTranslator(next);
    observer?.disconnect();
    const places = PLACES.map((selector) =>
      document.querySelector(selector),
    ).filter(Boolean);
    places.forEach(translateAll);
    if (!active) return;
    observer = new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === 'childList')
          change.addedNodes.forEach((node) => {
            if (node.isConnected) translateAll(node);
          });
        else if (change.type === 'characterData') translateText(change.target);
        else translateAttributes(change.target);
      }
    });
    places.forEach((place) =>
      observer.observe(place, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ATTRIBUTES,
      }),
    );
  }

  // The English name of a button, whatever language it is shown in.
  function nameOf(element) {
    const name = writtenNameOf(element);
    return Object.hasOwn(englishNames, name) ? englishNames[name] : name;
  }
  function writtenNameOf(element) {
    if (element.hasAttribute('aria-label')) {
      const label = element.getAttribute('aria-label');
      const written = attributes.get(element)?.['aria-label'];
      return (written?.shown === label ? written.english : label).trim();
    }
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let name = '';
    while (walker.nextNode()) {
      const written = texts.get(walker.currentNode);
      name +=
        written?.shown === walker.currentNode.data
          ? written.english
          : walker.currentNode.data;
    }
    return name.trim();
  }

  window.BrightdeskWindowWords = {
    setWords,
    nameOf,
    say: (text) => translate(text),
    makeTranslator,
  };
})();
