"use strict";

// Brings the pictures of a Word file into the page, marked the way Pages marks its own pictures and in the
// size Word shows them. Large ones travel beside the page, because the window makes them smaller first.

const { MAX_PICTURE_LENGTH } = require("./pages-document-rules");

const KINDS = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpeg"],
  ["image/jpg", "jpeg"],
  ["image/pjpeg", "jpeg"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
]);
const EMU_IN_A_PIXEL = 9525;
const MAX_SIDE = 99999;
// Pictures up to this much stay inside the page. The page has its own limit, which must be left for the words.
const MAX_INSIDE_THE_PAGE = 4 * 1024 * 1024;

const side = (emu) => {
  const pixels = Math.round(Number(emu) / EMU_IN_A_PIXEL);
  return pixels >= 1 && pixels <= MAX_SIDE ? pixels : null;
};

// The size of each picture in the order the converter meets them. Like the converter, this reads the older
// copy where Word wrote two.
function pictureSizes(xml) {
  const read = xml.replace(/<mc:Choice\b[\s\S]*?<\/mc:Choice>/g, "");
  const sizes = [];
  const found =
    /<wp:(inline|anchor)\b[\s\S]*?<\/wp:\1>|<v:imagedata\b[^>]*\br:id=/g;
  for (const [drawing] of read.matchAll(found)) {
    if (drawing.startsWith("<v:")) {
      sizes.push(null);
      continue;
    }
    const pictures = drawing.match(/<a:blip\b/g)?.length || 0;
    const extent = /<wp:extent\b[^>]*>/.exec(drawing)?.[0] || "";
    const width = side(/\bcx="(\d+)"/.exec(extent)?.[1]);
    const height = side(/\bcy="(\d+)"/.exec(extent)?.[1]);
    for (let at = 0; at < pictures; at += 1)
      sizes.push(pictures === 1 && width && height ? { width: String(width), height: String(height) } : null);
  }
  return sizes;
}

function picturesIn(element, found = []) {
  if (element?.type === "image") found.push(element);
  for (const child of element?.children || []) picturesIn(child, found);
  return found;
}

function createWordPictures(documentXml) {
  const sizes = pictureSizes(documentXml);
  const sizeOf = new WeakMap();
  const large = [];
  let inside = 0;
  return {
    large,
    // If the counts differ, the pictures cannot be matched to their sizes, and each keeps its own size.
    match(document) {
      const pictures = picturesIn(document);
      if (pictures.length !== sizes.length) return;
      pictures.forEach((picture, at) => {
        if (sizes[at]) sizeOf.set(picture, sizes[at]);
      });
    },
    async convert(picture) {
      const look = { class: "pages-picture", ...sizeOf.get(picture) };
      const kind = KINDS.get(String(picture.contentType).toLowerCase());
      // A kind that no browser shows, such as a Windows metafile. The window leaves it out.
      if (!kind) return look;
      const source = `data:image/${kind};base64,${await picture.readAsBase64String()}`;
      if (
        source.length <= MAX_PICTURE_LENGTH &&
        inside + source.length <= MAX_INSIDE_THE_PAGE
      ) {
        inside += source.length;
        return { ...look, src: source };
      }
      large.push(source);
      return { ...look, src: `word-picture:${large.length - 1}` };
    },
  };
}

module.exports = { createWordPictures, pictureSizes };
