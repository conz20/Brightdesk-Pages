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

  function getPresentationState(appId, preferenceIsCollapsed, opened = false) {
    const collapsed = appId === 'pages' && preferenceIsCollapsed === true;
    // A collapsed ribbon can be opened for a moment by clicking a tab; it then floats over the page.
    const peeking = collapsed && opened === true;
    return Object.freeze({
      collapsed,
      peeking,
      toolbarHidden: collapsed && !peeking,
      expanded: !collapsed
    });
  }

  // Whether a collapsed ribbon is opened for a moment after this happens: a tab opens it, and a command,
  // a click outside it, Escape or collapsing and expanding it close it again.
  function nextPeek(collapsed, opened, happening) {
    if (collapsed !== true) return false;
    if (happening === 'tab') return true;
    if (happening === 'command' || happening === 'outside' || happening === 'escape' || happening === 'toggle') return false;
    return opened === true;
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

  return Object.freeze({ getNextTabKey, getPresentationState, nextPeek, executeQuickCommand });
});
