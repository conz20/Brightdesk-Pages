# Real Google Docs DOCX fixture provenance

- **Local path:** `tests/fixtures/docx/real/openpreserve-fully-featured-layout.docx`
- **Source repository:** [Open Preservation Foundation format-corpus](https://github.com/openpreserve/format-corpus)
- **Source path:** `fully-featured-pdf/PDF-Sample-Document-Fully-Featured-Layout.docx`
- **Upstream Git blob SHA-1:** `a1e0688afcb1a50300946b772ef1a95e11f4a5ba`
- **File size:** 421,335 bytes
- **Licence basis:** The upstream corpus README states that all items are CC0 licensed unless otherwise stated. No file-specific sidecar licence override was found for this DOCX.
- **Creator provenance:** The adjacent `fully-featured-pdf/README.md` states that the PDF example was built from a DOCX created in Google Docs. This fixture is that source DOCX.
- **Reproducibility:** The upstream Git blob SHA-1 and file size are checked by the automated test. The binary is committed locally so CI does not download it.

This fixture is used for bounded import, retained-package and unchanged round-trip testing. Its name refers to the companion PDF example; it does not assert that all advanced PDF features are present or editable in the DOCX itself.

**Package validation note:** Pages intentionally rejects this source because `[trash]/0000.dat` is present without a declared content type in `[Content_Types].xml`. The fixture tests that this package is refused rather than silently repaired; it is not a successful import or no-op round-trip fixture.
