# Brightdesk Pages DOCX fixture catalogue

This folder records the initial synthetic OOXML fixture corpus for Brightdesk Pages.

## Provenance and reuse

All fixture XML, part payloads and package-building logic are authored specifically for Brightdesk tests. Test packages are generated locally with the repository's declared JSZip dependency. The corpus does not include copied Microsoft Word documents, third-party DOCX binaries, WordCraft code or WordCraft assets.

The fixture manifest lists the related automated tests and states whether each area is covered, partially covered or still planned.

## How to use the catalogue

- Treat `manifest.json` as the index of known fixture scenarios and test references.
- Keep fixture source material small, deterministic and hand-authored.
- Include the expected handling for each scenario: supported edit, read-only inspection, opaque preservation, explicit rejection or planned interoperability work.
- Add a test reference before changing a fixture's coverage status.
- Keep real-world documents out of this folder unless their reuse licence and provenance have been reviewed and recorded.

## Current limits

This is an initial synthetic test catalogue, not the completed real-world fixture corpus required by issue #163. It does not establish full Word rendering compatibility. The planned Microsoft Word interoperability and rendered-page comparison group remains open.
