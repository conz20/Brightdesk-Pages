// Small choices of the Options window that are the same in every Brightdesk product:
//   the small toolbar by the text that is selected, keyboard shortcuts in the tips of buttons, animations, and the ribbon.
// Each one is kept on this computer. A product only gets the ones that it has something for.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    const choices = api.create({
      storage: () => root.localStorage,
      classes: root.document.documentElement.classList
    });
    root.document.addEventListener('DOMContentLoaded', () => api.addStyles(root.document));
    root.BrightdeskEverydayOptions = Object.freeze({
      isOn: choices.isOn,
      sections: () => api.sections(choices, root)
    });
  }
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Everything is on until somebody turns it off. The name is the class of the window while it is off.
  const CHOICES = {
    toolbar: 'bd-no-small-toolbar',
    keys: 'bd-no-keys-in-tips',
    motion: 'bd-no-motion'
  };
  const KEY = 'brightdesk-everyday-options';
  // The same as for somebody whose computer is set to show less motion. Slides keep their own transitions.
  const STYLES = `
html.bd-no-small-toolbar :is(.bd-mini-toolbar, .pages-mini-toolbar) { display: none !important; }
html.bd-no-motion :is(*, *::before, *::after) { scroll-behavior: auto !important; transition: none !important; animation: none !important; }`;

  function readOff(raw) {
    try {
      const saved = JSON.parse(raw);
      return Array.isArray(saved) ? Object.keys(CHOICES).filter(id => saved.includes(id)) : [];
    } catch {
      return [];
    }
  }

  // `storage` is asked for each time, as a window that may not keep anything throws when it is read.
  function create({ storage, classes }) {
    let off = [];
    try {
      off = readOff(storage().getItem(KEY));
    } catch {
      // Everything stays on.
    }
    const show = () => Object.entries(CHOICES).forEach(([id, name]) => classes.toggle(name, off.includes(id)));
    show();
    return Object.freeze({
      isOn: id => !off.includes(id),
      set(id, on) {
        off = Object.keys(CHOICES).filter(one => (one === id ? !on : off.includes(one)));
        show();
        try {
          storage().setItem(KEY, JSON.stringify(off));
        } catch {
          // The choice still holds until the window closes.
        }
      }
    });
  }

  function addStyles(document) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  // What the Options window shows, page by page.
  function sections(choices, window) {
    const shortcuts = window.BrightdeskShortcuts;
    // The button at the end of the tabs, which does the same.
    const ribbon = window.document.querySelector('.bd-ribbon-display, #pages-ribbon-toggle');
    const isCollapsed = () =>
      ribbon.hasAttribute('aria-pressed') ? ribbon.getAttribute('aria-pressed') === 'true' : ribbon.getAttribute('aria-expanded') === 'false';
    const item = (caption, id, then) => ({
      caption,
      current: () => choices.isOn(id),
      pick() {
        choices.set(id, !choices.isOn(id));
        then?.();
      }
    });
    return [
      (window.BrightdeskMiniToolbar || window.BrightdeskPagesMiniToolbar) && {
        page: 'general',
        title: 'Appearance',
        items: [item('Show the small toolbar when text is selected', 'toolbar')]
      },
      ribbon && {
        page: 'ribbon',
        title: '',
        items: [
          {
            caption: 'Collapse the ribbon',
            current: isCollapsed,
            pick: () => ribbon.click()
          }
        ]
      },
      {
        page: 'accessibility',
        title: 'Display',
        items: [shortcuts?.showKeys && item('Show keyboard shortcuts in tips', 'keys', shortcuts.showKeys), item('Show animations', 'motion')].filter(Boolean)
      }
    ].filter(Boolean);
  }

  return Object.freeze({ CHOICES, KEY, readOff, create, addStyles, sections });
});
