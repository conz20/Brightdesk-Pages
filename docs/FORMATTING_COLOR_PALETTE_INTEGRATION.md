# Formatting colour palette integration

Brightdesk Design System provides an optional, local formatting palette in `css/formatting-palette.css`. It supplies 242 swatches in 22 hue families for document content, not workspace or product branding.

Canonical source: [Brightdesk Design System formatting palette](https://github.com/conz20/Brightdesk-Design-System/blob/main/css/formatting-palette.css).
Reference: [palette API and usage guide](https://github.com/conz20/Brightdesk-Design-System/blob/main/docs/FORMATTING_COLOR_PALETTE.md).

## Pages use cases

- Text colour and highlight colour.
- Shape and border colour.
- Table shading and decorative document elements.
- Future gradient and solid-fill controls.

## Product rules

- Keep the palette optional; do not import it into the global workspace theme by default.
- Preserve Pages' own UI, selection, text styles and document schema.
- Do not use formatting colours as application chrome, toolbar, navigation or status colours.
- Keep the selected colour stored as document content and preserve it during save/reopen and supported export.
- Provide accessible labels and contrast checks for the chosen foreground/background combination.
- A palette swatch is not automatically an accessible foreground/background pair; evaluate contrast in the actual context.

This is an integration reference only. It does not claim Pages' colour picker, highlight UI or shape-fill UI has been implemented by this documentation change.