// Reads the words of a document in pieces, and can put other words in the same pieces. When a changed
// Word file is saved, the words that were changed are put back in a copy. If that copy is exactly the
// document that was opened, only words were changed, so they can be written into the original file.
(function attachBrightdeskPagesDocxText() {
  const BLOCKS = new Set(
    (
      "P H1 H2 H3 H4 H5 H6 LI UL OL DIV BLOCKQUOTE PRE HR " +
      "TABLE THEAD TBODY TFOOT TR TD TH CAPTION FIGURE FIGCAPTION"
    ).split(" "),
  );

  // The places with words, for each paragraph, list item and table cell in order.
  function read(html) {
    const template = document.createElement("template");
    template.innerHTML = html;
    template.content.normalize();
    const blocks = [];
    let block = [];
    const finish = () => {
      if (block.length) blocks.push(block);
      block = [];
    };
    const visit = (parent) => {
      for (const child of parent.childNodes) {
        if (child.nodeType === Node.TEXT_NODE || child.nodeName === "BR")
          block.push(child);
        else if (BLOCKS.has(child.nodeName)) {
          finish();
          visit(child);
          finish();
        } else visit(child);
      }
    };
    visit(template.content);
    finish();
    return { template, blocks };
  }

  function pieces(html) {
    return read(html).blocks.map((block) =>
      block.map((node) => (node.nodeName === "BR" ? "\n" : node.data)),
    );
  }

  // The same document with other words, or null when they do not fit in its pieces.
  function withPieces(html, words) {
    const { template, blocks } = read(html);
    if (!Array.isArray(words) || words.length !== blocks.length) return null;
    for (const [at, block] of blocks.entries()) {
      if (words[at].length !== block.length) return null;
      for (const [index, node] of block.entries()) {
        if (node.nodeName !== "BR") node.data = words[at][index];
        else if (words[at][index] !== "\n") return null;
      }
    }
    return template.innerHTML;
  }

  window.BrightdeskPagesDocxText = { pieces, withPieces };
})();
