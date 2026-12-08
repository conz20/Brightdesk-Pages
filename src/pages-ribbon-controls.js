'use strict';

(function attachPagesRibbonControls(root, factory) {
  const controls = factory();
  if (typeof module === 'object' && module.exports) module.exports = controls;
  if (root) root.BrightdeskPagesRibbonControls = controls;
})(typeof globalThis === 'object' ? globalThis : this, function createPagesRibbonControls() {
  function getNextTabKey(availableTabs, currentTabKey, key) {
    if (!Array.isArray(availableTabs) || availableTabs.length === 0) return null;
    const currentIndex = availableTabs.indexOf(currentTabKey);
    if (currentIndex < 0) return null;

    let nextIndex;
    switch (key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % availableTabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + availableTabs.length) % availableTabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = availableTabs.length - 1;
        break;
      default:
        return null;
    }
    return availableTabs[nextIndex];
  }

  const WORD_RIBBON_ACCESS_KEYS = Object.freeze({
    h: 'home',
    n: 'insert',
    g: 'design',
    p: 'layout',
    s: 'references',
    m: 'mailings',
    r: 'review',
    w: 'view',
    l: 'developer'
  });

  function getAccessKeyTab(availableTabs, key) {
    if (!Array.isArray(availableTabs) || typeof key !== 'string') return null;
    const tabKey = WORD_RIBBON_ACCESS_KEYS[key.toLowerCase()];
    return tabKey && availableTabs.includes(tabKey) ? tabKey : null;
  }

  function getAccessKeyForTab(tabKey) {
    if (typeof tabKey !== 'string') return null;
    const entry = Object.entries(WORD_RIBBON_ACCESS_KEYS).find(([, value]) => value === tabKey);
    return entry ? entry[0].toUpperCase() : null;
  }

  function getPresentationState(appId, preferenceIsCollapsed) {
    const collapsed = appId === 'pages' && preferenceIsCollapsed === true;
    return Object.freeze({
      collapsed,
      toolbarHidden: collapsed,
      expanded: !collapsed
    });
  }

  function executeQuickCommand(command, adapters) {
    if (!adapters || adapters.appId !== 'pages') return false;
    if (command !== 'save' && command !== 'undo' && command !== 'redo') return false;
    if (typeof adapters.getDocument !== 'function'
      || typeof adapters.serializeDocument !== 'function'
      || typeof adapters.persist !== 'function') return false;

    const documentState = adapters.getDocument();
    if (!documentState) return false;

    if (command === 'save') {
      documentState.title = String(adapters.title || '');
      documentState.html = adapters.serializeDocument();
      return adapters.persist();
    }
    if (command !== 'undo' && command !== 'redo') return false;
    if (typeof adapters.focusEditor !== 'function' || typeof adapters.execCommand !== 'function') return false;

    adapters.focusEditor();
    adapters.execCommand(command);
    documentState.html = adapters.serializeDocument();
    const saved = adapters.persist();
    if (typeof adapters.refreshOutline === 'function') adapters.refreshOutline();
    if (typeof adapters.schedulePagination === 'function') adapters.schedulePagination();
    return saved;
  }

  return Object.freeze({ getNextTabKey, getAccessKeyTab, getAccessKeyForTab, getPresentationState, executeQuickCommand });
});
