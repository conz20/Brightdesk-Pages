'use strict';

(function attachPagesHtmlPreservation(root) {
  function childrenOf(node) {
    return Array.from(node.childNodes || []);
  }

  function attributesOf(node) {
    return Array.from(node.attributes || [])
      .map(attribute => [
        String(attribute.name || attribute.nodeName || '').toLowerCase(),
        String(attribute.value ?? attribute.nodeValue ?? '')
      ])
      .sort((left, right) => left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0);
  }

  function nodeSignature(node) {
    if (!node || typeof node !== 'object' || !Number.isInteger(node.nodeType)) {
      throw new TypeError('A valid DOM node is required for HTML preservation checks.');
    }

    if (node.nodeType === 1) {
      const name = String(node.localName || node.tagName || node.nodeName || '').toLowerCase();
      if (!name) throw new TypeError('An HTML element must have a name.');
      return ['element', name, attributesOf(node), childrenOf(node).map(nodeSignature)];
    }
    if (node.nodeType === 3) return ['text'];
    if (node.nodeType === 8) return ['comment', String(node.nodeValue || '')];
    if (node.nodeType === 9 || node.nodeType === 11) {
      return ['container', node.nodeType, childrenOf(node).map(nodeSignature)];
    }

    return [
      'other',
      node.nodeType,
      String(node.nodeName || ''),
      String(node.nodeValue || ''),
      childrenOf(node).map(nodeSignature)
    ];
  }

  function createStructureSignature(rootNode) {
    return JSON.stringify(nodeSignature(rootNode));
  }

  function haveSameStructure(originalRoot, candidateRoot) {
    return createStructureSignature(originalRoot) === createStructureSignature(candidateRoot);
  }

  const api = Object.freeze({ createStructureSignature, haveSameStructure });
  root.BrightdeskPagesHtmlPreservation = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window === 'object' ? window : globalThis);
