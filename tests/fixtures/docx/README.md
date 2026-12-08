# Brightdesk Pages DOCX fixture catalogue

This folder contains two types of fixtures: synthetic OOXML packages authored by Brightdesk and one openly licensed real DOCX file.

## Synthetic fixtures

Small package XML, relationship files and binary test payloads are generated in the tests with the repository's declared JSZip dependency. These fixtures isolate specific structures and allow tests to cover malformed files, ordering, tables, package parts, and safe text transactions deterministically.

## Real CC0 fixture

- **Local file:** `real/openpreserve-lorem-ipsum.docx`
- **Source:** [Open Preservation Foundation format-corpus](https://github.com/openpreserve/format-corpus)
- **Upstream path:** `variations/variations/application/vnd.openxmlformats-officedocument.wordprocessingml.document/lorem-ipsum.docx`
- **Upstream Git blob SHA-1:** `9e0db70765a6e01677e30007f12f16a6ebaf35ba`
- **Size:** 163,671 bytes
- **Licence:** The source corpus README states that all items are CC0 unless otherwise stated. No file-specific sidecar licence override was found for this DOCX.

The matching provenance record is in `real/openpreserve-lorem-ipsum.docx.md`. The automated test recomputes the Git blob SHA-1, verifies the file size, imports the DOCX, exports it unchanged byte-for-byte and reopens it. The binary is committed locally so CI does not need internet access.

No creator application is asserted for this exact DOCX file because no file-specific creator metadata record was found. Metadata for related DOC/RTF/PDF variants must not be assumed to describe this DOCX.

## How to use the catalogue

- Treat `manifest.json` as the index of known fixture scenarios and named tests.
- Keep synthetic fixture source material small, deterministic and hand-authored.
- Record exact source paths, checksums, licence basis and any per-file exceptions for every external fixture.
- Include the expected handling for each scenario: supported edit, read-only inspection, opaque preservation, explicit rejection or planned interoperability work.
- Add a test reference before changing a fixture's coverage status.
- Do not copy Microsoft Word, WordCraft or other third-party code or assets into the corpus.

## Current limits

One real CC0 DOCX file is not a complete interoperability corpus. Current tests prove only the documented import/no-op preservation path for that file. They do not establish general Word visual fidelity, arbitrary editing support, or behaviour across Windows, macOS and Linux. Additional legally reusable DOCX files with varied tables, fields, revisions, themes, equations, media and section layouts remain planned, as does rendered-page comparison in Microsoft Word.
