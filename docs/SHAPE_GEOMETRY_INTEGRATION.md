# Shape geometry foundation

Brightdesk Common-Libs provides pure SVG path geometry for rectangles, ellipses, regular polygons and stars. It is a geometry layer only; it does not create a Pages drawing toolbar, insert or edit document objects, render a canvas, apply fill/stroke styles or persist document content.

See the [Common-Libs shape geometry API](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/SHAPE_GEOMETRY_API.md).

## What Pages may use

- Generate bounded path data for built-in shape objects.
- Create polygon and star vertices for a product-owned SVG renderer.
- Reuse consistent geometry for document previews and selection outlines.

## Product ownership

Pages must own the shape-insertion controls, document object model, selection/transform handles, fill/stroke settings, text wrapping and anchoring, accessibility descriptions, undo/redo commands and DOCX/PDF-independent document serialization/export. The shared geometry helper does not make those features implemented.

The library contains no ArtCraft UI, icons, palette, React components or service integrations. Source provenance and the selected MIT attribution are recorded in Common-Libs.
