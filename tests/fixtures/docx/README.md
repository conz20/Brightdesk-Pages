# Brightdesk Pages DOCX fixture catalogue

This folder contains two types of fixtures: synthetic OOXML packages authored by Brightdesk and two openly licensed real DOCX files.

## Synthetic fixtures

Small package XML, relationship files and binary test payloads are generated in the tests with the repository's declared JSZip dependency. These fixtures isolate specific structures and allow tests to cover malformed files, ordering, tables, package parts, and safe text transactions deterministically.

## Real CC0 fixtures

Both external documents come from the [Open Preservation Foundation format-corpus](https://github.com/openpreserve/format-corpus). The upstream corpus README states that all items are CC0 unless otherwise stated. No file-specific sidecar licence override was found for either DOCX.

### Lorem ipsum WordprocessingML sample

- **Local file:** `real/openpreserve-lorem-ipsum.docx`
- **Upstream path:** `variations/variations/application/vnd.openxmlformats-officedocument.wordprocessingml.document/lorem-ipsum.docx`
- **Upstream Git blob SHA-1:** `9e0db70765a6e01677e30007f12f16a6ebaf35ba`
- **Size:** 163,671 bytes
- **Creator provenance:** No file-specific creator metadata record was found, so no creator application is asserted for this document.

Its provenance record is `real/openpreserve-lorem-ipsum.docx.md`.

### Fully featured layout source DOCX

- **Local file:** `real/openpreserve-fully-featured-layout.docx`
- **Upstream path:** `fully-featured-pdf/PDF-Sample-Document-Fully-Featured-Layout.docx`
- **Upstream Git blob SHA-1:** `a1e0688afcb1a50300946b772ef1a95e11f4a5ba`
- **Size:** 421,335 bytes
- **Creator provenance:** The adjacent upstream `fully-featured-pdf/README.md` says the companion PDF was built from a DOCX created in Google Docs. This fixture is that source DOCX; the statement does not imply that its advanced PDF features are present or editable in the DOCX.
- **Package validation:** Pages intentionally rejects this DOCX because `[trash]/0000.dat` is present but has no declared content type in `[Content_Types].xml`. It remains a negative package-validation fixture, not a successful import or round-trip example.

Its provenance record is `real/openpreserve-fully-featured-layout.docx.md`.

## Reproducibility and use

The exact upstream Git blob SHA-1 and byte size for each external document are checked by automated tests. Both binaries are committed locally so CI does not need internet access.

- Treat `manifest.json` as the index of known fixture scenarios, provenance and named tests.
- Keep synthetic fixture source material small, deterministic and hand-authored.
- Record exact source paths, checksums, licence basis and any per-file exceptions for every external fixture.
- Include the expected handling for each scenario: supported edit, read-only inspection, opaque preservation, explicit rejection or planned interoperability work.
- Add a test reference before changing a fixture's coverage status.
- Do not copy Microsoft Word, WordCraft or other third-party code or assets into the corpus.
- No user or customer documents are included.

## Current limits

Two real CC0 DOCX files are still only a small sample, not a complete interoperability corpus. The lorem-ipsum sample passes import, retained-package and unchanged byte-for-byte round-trip testing. The Google Docs source sample is intentionally rejected because `[trash]/0000.dat` has no declared content type. These two cases do not establish general Word visual fidelity, arbitrary editing support, or behaviour across Windows, macOS and Linux. Additional legally reusable DOCX files with varied tables, fields, revisions, themes, equations, media and section layouts remain planned, as does rendered-page comparison in Microsoft Word.
