"use strict";

// Carries the font and size of each piece of text from a Word file into Pages.
// The Word converter reads both but leaves them out of its result. Each
// different pair gets a class during conversion, replaced by a style after it.

// The same plain names and sizes the editor accepts in app.js.
const FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;
const MAX_POINTS = 400;
const MAX_LOOKS = 500;
const CLASS_NAME = "brightdesk-word-font";
const SPAN = new RegExp(
  `<span class="${CLASS_NAME}-(\\d+)">([\\s\\S]*?)</span>`,
  "g",
);
const TEXT_PARTS = new Set(["text", "tab", "break"]);

function wordFontStyle(font, points) {
  const styles = [];
  if (typeof font === "string" && FONT_NAME.test(font))
    styles.push(`font-family: &quot;${font.replaceAll("&", "&amp;")}&quot;`);
  if (Number.isInteger(points * 2) && points >= 1 && points <= MAX_POINTS)
    styles.push(`font-size: ${points}pt`);
  return styles.join("; ");
}

function runFontStyle(properties = {}) {
  return wordFontStyle(
    properties.fonts?.ascii ?? properties.fonts?.hAnsi,
    properties.fontSizeHalfPoints / 2,
  );
}

function collectStyles(value, styles) {
  if (!value || typeof value !== "object" || styles.length >= MAX_LOOKS) return;
  if (value.kind === "run") {
    const { fonts, fontSizeHalfPoints } = value.properties || {};
    const style = wordFontStyle(fonts?.ascii, fontSizeHalfPoints / 2);
    if (style && !styles.includes(style)) styles.push(style);
    return;
  }
  for (const key of ["blocks", "inlines", "rows", "cells"])
    value[key]?.forEach((item) => collectStyles(item, styles));
  if (value.kind === "revision")
    value.runs.forEach((item) => collectStyles(item, styles));
}

function createWordFontCarrier(model) {
  const styles = [];
  collectStyles(model.body, styles);

  const carry = (element) => {
    if (
      !element ||
      typeof element !== "object" ||
      !Array.isArray(element.children)
    )
      return element;
    if (element.type !== "run")
      return { ...element, children: element.children.map(carry) };
    const at = styles.indexOf(wordFontStyle(element.font, element.fontSize));
    // Pictures and note numbers keep their own handling.
    if (
      at < 0 ||
      !element.children.length ||
      !element.children.every((child) => TEXT_PARTS.has(child.type))
    )
      return element;
    const inner = {
      type: "run",
      children: element.children,
      styleId: `${CLASS_NAME}-${at}`,
      styleName: `${CLASS_NAME}-${at}`,
      highlight: null,
      verticalAlignment: "baseline",
    };
    return { ...element, children: [inner] };
  };

  return {
    options: {
      styleMap: styles.map(
        (_, at) =>
          `r[style-name='${CLASS_NAME}-${at}'] => span.${CLASS_NAME}-${at}`,
      ),
      transformDocument: carry,
    },
    // A very large document keeps its words even when its fonts would take it over the limit.
    finish(html, maxBytes) {
      const styled = html.replace(
        SPAN,
        (_, at, words) => `<span style="${styles[at]}">${words}</span>`,
      );
      return Buffer.byteLength(styled, "utf8") <= maxBytes
        ? styled
        : html.replace(SPAN, "$2");
    },
  };
}

module.exports = { createWordFontCarrier, runFontStyle };
