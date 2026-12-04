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

  function getPresentationState(appId, preferenceIsCollapsed) {
    const collapsed = appId === 'pages' && preferenceIsCollapsed === true;
    return Object.freeze({
      collapsed,
      toolbarHidden: collapsed,
      expanded: !collapsed
    });
  }

  return Object.freeze({ getNextTabKey, getPresentationState });
});
