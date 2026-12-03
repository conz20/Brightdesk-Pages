# ADR: Loss-aware DOCX / OPC preservation architecture

- **Status:** Proposed; architecture decision for issue #163
- **Date:** 4 December 2026
- **Scope:** Brightdesk Pages DOCX import, editing, save and reopen
- **Decision owners:** Brightdesk Pages maintainers
- **Related:** [Issue #163](https://github.com/conz20/Brightdesk-Pages/issues/163), [Microsoft Word parity matrix](./MICROSOFT_WORD_PARITY_MATRIX.md)

## Context

Pages currently validates a DOCX ZIP package, checks required parts and declared uncompressed sizes, scans selected XML/package parts for known unsupported features, converts the document body to HTML with Mammoth, and builds a new DOCX on export with the `docx` package.

The current preflight bounds compressed input at 50 MiB and aggregate declared uncompressed content at 200 MiB. It rejects malformed packages and packages missing `[Content_Types].xml` or `word/document.xml`. The inspection scan also has separate limits for the main document XML and relationship XML.

These are useful safety and warning controls, but the import/export pipeline is a conversion pipeline, not a package-preserving editor. Rebuilding a DOCX from simplified HTML can discard package parts, relationship targets, style definitions, revision markup, comments, headers/footers, fields, drawings and other content that Pages does not model.

## Decision

Implement a Pages-owned, loss-aware Open Packaging Conventions (OPC) package layer and a document model that is separate from the editor's HTML/rendering representation.

The package layer owns the original package inventory and relationship graph. The document model owns only the structures Pages explicitly supports for editing. Every package part not safely and intentionally transformed remains opaque and is retained during save.

Do not replace the current import path in one large change. Deliver the migration in independently testable slices, beginning with read-only package inspection and no-op preservation.

## Architectural boundaries

```text
DOCX file bytes
    |
    v
Bounded ZIP/package loader
    |
    +--> OPC inventory: parts, content types, relationships
    |       |
    |       +--> opaque part store (unmodified parts)
    |       +--> relationship graph (internal + inert external refs)
    |
    +--> WordprocessingML reader
            |
            +--> supported Pages document model
            +--> unsupported-feature / loss report
                        |
                        v
                Pages editor projection
                        |
                  edit transactions
                        |
                        v
                supported-part writer
                        |
              clone original package
                        |
           replace only owned/changed parts
                        |
                package validation
                        |
                   DOCX bytes
```

### 1. OPC package inventory

Create a package abstraction that exposes:

- Normalised part names and original ZIP entry metadata.
- Original uncompressed part bytes for opaque preservation.
- `[Content_Types].xml` defaults and overrides.
- `_rels/.rels` and per-part relationship files.
- A relationship index keyed by source part and relationship ID.
- The main office-document part resolved through the package root relationship rather than assumed from a filename alone.
- A deterministic package manifest suitable for tests and loss reports.

Do not treat ZIP entry order, compressed byte streams or archive timestamps as semantic document content. The preservation promise is for untouched part payloads and relationship meaning; JSZip may re-serialise the outer ZIP container.

### 2. Safe part and relationship handling

- Reject absolute paths, drive-letter paths, backslashes, NUL bytes, traversal segments and duplicate normalised part names.
- Resolve internal relationship targets relative to their source part and normalise the result before lookup.
- Reject relationships that resolve outside the package namespace.
- Preserve external relationship targets as inert metadata. Never dereference, preview-fetch or download them.
- Treat macros, ActiveX, OLE/embedded objects, custom XML and digital-signature parts as opaque or explicitly unsupported. Never execute them.
- Do not follow embedded package relationships automatically.
- Keep the current compressed and aggregate uncompressed size limits until separately measured evidence supports a change. Add bounded counts for entries, XML depth/token counts and relationship counts before parsing untrusted XML.
- Avoid expanding the entire archive into unbounded strings or buffers. Read each part through explicit per-part and aggregate budgets.

### 3. Content types and relationships

The writer must not invent relationship IDs or content-type declarations.

When a supported part is changed:

1. Preserve all existing relationship IDs that remain valid.
2. Add new relationships using collision-free IDs scoped to the source part.
3. Remove a relationship only when the corresponding reference is intentionally removed from an edited, Pages-owned structure.
4. Keep unknown relationships and their target parts unless a documented package-integrity rule proves them orphaned and safe to remove.
5. Preserve content-type defaults and overrides for opaque parts.
6. Add or change content-type declarations only for parts created or replaced by Pages.
7. Validate that every internal relationship target exists and every referenced part has a valid content type before writing.

Unknown relationship types are not errors by themselves. They are preserved, not interpreted.

### 4. Document model and editor projection

Define a versioned, serialisable Pages document model. It must not use HTML as its canonical storage format.

Initial model scope:

- Document metadata and default section properties.
- Paragraphs, runs and text.
- Run and paragraph properties with explicit supported-property lists.
- Style references and style definitions.
- Numbering references and numbering definitions.
- Tables, rows, cells and cell properties.
- Bookmarks and hyperlink references as inert document metadata.
- Section boundaries and references to headers/footers.
- Drawing/media references as package relationships, even before full image editing exists.

The HTML editor view is a projection of this model. It must not become the source of truth for unsupported OOXML. Editing a supported paragraph must update only the corresponding model node and its owned OOXML range.

Unknown XML children, extension namespaces and unsupported attributes inside an otherwise supported structure must be retained as opaque fragments where their placement can be represented safely. If safe placement cannot be guaranteed, mark the structure non-editable and require explicit confirmation before a lossy operation.

### 5. Save strategy

Use copy-on-write package updates:

- Start from the original package inventory.
- Keep untouched part payloads unchanged.
- Serialise only parts owned by the current edit transaction.
- Update relationships and content types only as required by those changed parts.
- Keep unrecognised parts and their relationships.
- Re-open the generated ZIP and validate package structure before returning it to the user.

The first release of this architecture must support no-op open/save preservation without requiring the document model to understand the document body. Subsequent slices can replace selected parts while leaving every unrelated part intact.

### 6. Loss report and strict mode

Return a structured report, not only user-facing strings. Each finding should contain:

- Stable code and schema version.
- Severity: informational, warning or blocking.
- Affected part name (sanitised and bounded).
- Feature category.
- Whether the feature is preserved opaquely, rendered read-only, editable, or not preserved.
- The operation that would cause loss (open, edit, save, export).
- A plain-language explanation and safe next action.

Strict mode must block a save when the operation would discard source content or break package relationships. The user may explicitly choose a documented lossy export only after seeing the affected feature categories. The original source file must remain untouched.

Never put raw XML, document text, relationship URLs, embedded metadata or unbounded part names into logs or diagnostic telemetry. Pages has no telemetry; diagnostics remain local and sanitised.

## Migration plan

| Slice | Deliverable | Exit criteria |
|---|---|---|
| 0 | Architecture and threat model | This ADR reviewed; limits and preservation contract agreed |
| 1 | OPC inventory and relationship graph | Fixture packages enumerate parts/content types/relationships deterministically; hostile paths rejected |
| 2 | Read-only inspection and structured loss report | Findings map to exact package parts; external targets remain inert |
| 3 | No-op package round-trip | Every untouched part payload and relationship meaning is preserved; package validates after reopen |
| 4 | Supported text edit transaction | Editing text changes only owned document parts; comments, revisions, media and opaque parts survive |
| 5 | Styles, numbering and tables | Round-trip fixtures preserve supported properties and unsupported adjacent structures |
| 6 | Sections, headers/footers, fields, notes and drawings | Each feature has explicit read/edit/preserve/loss semantics and fixtures |
| 7 | Review markup, charts and equations | Safe read-only or editable support proven per feature; unsupported content remains retained |

Do not combine these slices into a single broad rewrite. Keep the existing Mammoth conversion path as a clearly labelled compatibility fallback only until the package-preserving path meets its acceptance criteria. The fallback must keep its current warning and explicit export-confirmation behaviour.

## Test strategy

Build a synthetic, legally usable fixture corpus. Do not commit customer documents or datasets with unclear redistribution terms.

For each fixture, assert:

- Package inventory and relationship graph are correct.
- No-op open/save preserves all untouched part payloads.
- Every internal relationship resolves to an existing part.
- Content types cover all package parts.
- External relationships are not fetched.
- Unknown parts and relationships survive.
- A supported edit changes only the expected owned parts.
- A lossy operation produces a blocking finding in strict mode.
- Malformed, encrypted, oversized, duplicate-name, traversal and hostile XML packages fail safely within resource limits.

Include fixtures for simple paragraphs, mixed formatting, styles/themes, multilevel numbering, nested/complex tables, sections, headers/footers, fields, images/drawings, hyperlinks/bookmarks, footnotes/endnotes, comments, tracked changes, charts, equations, embedded objects, macros, custom XML, signatures and unknown extension parts.

Use property-based or generated tests for relationship path resolution and package-name normalisation. Include deterministic regression cases for every discovered parser or writer defect.

A successful Node test suite is not proof of Word compatibility. For supported fixtures, compare open/save results in Microsoft Word on controlled test systems and inspect the resulting package. Keep Windows, macOS and Linux runtime acceptance separate from shared unit tests.

## Security and privacy

- All parsing, editing and saving stays local/offline.
- No remote conversion, hosted AI, customer file upload, account, telemetry or cloud document storage.
- No macro, script, ActiveX, OLE or embedded executable execution.
- External relationships remain inert and are never fetched.
- Encrypted documents fail with a clear unsupported/encrypted message unless a separately reviewed local decryption design is approved.
- Resource limits are enforced before expensive parsing and during each parser stage.
- The original file is never overwritten implicitly. Save As and export show the destination and overwrite consequence.

## Non-goals

- Implementing every OOXML feature in the first iteration.
- Claiming full Microsoft Word compatibility based on a parser or unit test.
- Importing or executing VBA macros, ActiveX controls or embedded code.
- Fetching external images, templates, linked data or other relationship targets.
- Using WordCraft or Microsoft source/assets as implementation donors.
- Changing Node.js, Electron, electron-builder or dependency pins as part of this architecture decision.

## Decision consequences

This design adds an explicit package-preservation layer and requires the editor to stop treating converted HTML as the canonical document. It is more work than rebuilding a DOCX from HTML, but it gives Pages a safe path to incremental feature support without silently destroying document content that it does not yet understand.
