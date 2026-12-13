# CSS gradient parsing foundation

Brightdesk Common-Libs provides a pinned, vendored CSS gradient parser at `css-gradient-parser`. It parses linear, radial and conic CSS gradient functions into structured data and serializes that data back to CSS.

See the [Common-Libs CSS gradient parser API](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/CSS_GRADIENT_PARSER_API.md).

## What Pages may use

- Read and normalize gradient fill definitions imported from supported document content.
- Parse gradient strings into color-stop and orientation data for a future document fill editor.
- Serialize a product-validated gradient AST back into CSS for the Brightdesk renderer.

## Product ownership and safety

Pages must own its document fill model, accessible fill controls, allowed colour syntax, renderer compatibility, undo/redo and document import/export behavior. Parsing a gradient does not mean the feature can be safely applied to an arbitrary document style. Validate colors, variables, positions and permitted syntax before rendering or exporting.

The parser operates on local strings and makes no network requests. It does not include ArtCraft palettes, Pattern Craft colors, logos, editor controls or hosted services. Its upstream MIT licence text remains in Common-Libs.
