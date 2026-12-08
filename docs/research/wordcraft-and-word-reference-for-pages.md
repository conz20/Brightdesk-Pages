# Brightdesk Pages — WordCraft and Microsoft Word reference analysis

**Research date:** 4 December 2026  
**Purpose:** Translate the supplied WordCraft, Craft Wiki and Microsoft Word references into a practical product and engineering direction for Brightdesk Pages on macOS, Windows and Linux.

This is a product-research document, not a claim that the listed features are implemented. Brightdesk must remain an original product with its own UI, assets, code and release decisions.

## 1. Product direction

Brightdesk Pages should be a capable, offline-first desktop word processor with the familiarity and depth users expect from Microsoft Word. WordCraft is a useful open-source reference for its document model, ribbon workflows, OOXML handling and feature breadth. It is not a finished compatibility target: its own overview identifies it as alpha and warns that some documents may render differently and some imported charts remain read-only.

Use three references for different jobs:

- **Microsoft Word desktop** — the feature and workflow benchmark.
- **WordCraft** — an implementation and engineering reference, especially for document structure, DOCX preservation and cross-platform behaviour.
- **Craft Wiki** — a strong example of how to explain workflows, installation, language packs, recovery and troubleshooting to ordinary users.

Do not copy source code, artwork, icons, screenshots, product wording or branding. Build Brightdesk's own implementation from public format specifications and original design work.

## 2. What to learn from WordCraft

### 2.1 Interface and everyday workflows

WordCraft documents a ribbon organised around Home, Insert, Draw, Design, Layout, References, Mailings, Review, View, Developer, Zotero and Help. Contextual tabs appear when a selected object needs them. Its command search is a useful discoverability pattern.

For Pages, adopt the underlying principles rather than copying every tab:

- Keep common writing and formatting actions visible and grouped.
- Make paragraph styles discoverable with a live preview.
- Provide a navigation pane based on document headings.
- Support keyboard shortcuts and predictable list behaviour.
- Show contextual tools when a table, image or other object is selected.
- Keep page layout, review and reference features in clear, separate places.
- Make unsupported or partial features visibly unavailable instead of presenting them as complete.

Potential Brightdesk ribbon groups, subject to implementation and design review: File, Home, Insert, Layout, References, Review, View and Help. Do not add Developer, Zotero, Mailings or Draw tabs just to imitate WordCraft; add a tab only when Pages has a real, supported workflow for it.

### 2.2 Document model and DOCX fidelity

The most valuable engineering lesson is WordCraft's separation of the document model, layout, DOCX/format adapters, editing engine and UI. Its DOCX tests include passthrough checks for parts the editor does not model: unknown package parts, relationships and content types can survive a save.

Brightdesk has moved beyond the original conversion-only path in a series of merged milestones:

1. PR #171 hardens ZIP part names and relationship handling. Raw ZIP central-directory preflight before JSZip indexes package entries remains open in issue #173; do not describe that protection as implemented.
2. PR #174 retains the validated original DOCX locally and reuses it byte-for-byte for unchanged documents.
3. PR #176 adds a bounded OPC inventory of content types, relationships, main document part and opaque package parts.
4. PR #177 adds a bounded WordprocessingML source model for paragraphs/runs, styles, numbering, tables, sections, hyperlinks, revisions and fields.
5. PR #178 adds a copy-on-write transaction for existing direct Word text runs, preserving run properties and unrelated package parts.
6. PR #179 adds a strict source paragraph edit map.
7. PR #181 connects the map and transaction to the Pages editor/export path.

**Current verified capability on main:** eligible plain-text edits in simple, single-run paragraphs using Normal or built-in Heading 1–3 styles can be written back by patching the retained source package. The mapping and exact expected source text are revalidated in the main process. Page/design settings must remain unchanged. The original retained DOCX remains the preservation source; unrelated package parts are not rebuilt by this supported text-only operation.

**Important limitations:** this is not full DOCX round-trip parity. Multi-run paragraphs, direct character formatting, tables, hyperlinks, tracked revisions, fields, drawings, numbering, page breaks, tabs/line breaks, structural edits and page/layout changes are outside the first supported text-edit path. Unsupported changes retain an explicit cancel-first conversion warning; if the user chooses the conversion fallback, the simplified Mammoth/HTML-to-DOCX path may not preserve unsupported content. Keep the original file and never describe this fallback as lossless.

The active engineering parent remains issue [#163 — loss-aware OOXML and DOCX round-trip support](https://github.com/conz20/Brightdesk-Pages/issues/163). A draft extension in PR #258 adds a structured loss-report panel, persistence of its findings, per-document strict DOCX preservation, bounded custom-style inspection through the validated styles relationship, and detection of theme-based formatting that could change during conversion. In strict mode, lossy conversion is blocked in the main process; unchanged original-package export and verified copy-on-write text edits remain allowed. This work is not on main until reviewed and merged, and it does not provide general DOCX round-trip parity. The same draft branch also adds a provenance-labelled fixture catalogue containing synthetic cases and two CC0 DOCX samples from Open Preservation Foundation's format-corpus. Git blob IDs and byte sizes are checked. The lorem-ipsum sample passes import, retained-source no-op export and reopen; the Google Docs source sample is intentionally rejected because `[trash]/0000.dat` has no declared content type. These are narrow package-validation cases, not broad Word visual-fidelity, arbitrary-edit or cross-platform interoperability evidence.

The architecture still needs to provide:

- A package inventory for every part, content type and relationship.
- Safe, bounded ZIP and XML parsing.
- Inert external relationships: never fetch targets.
- No execution of macros, ActiveX or embedded code.
- Opaque preservation of parts Pages cannot yet interpret.
- A canonical document model separate from the editor's HTML projection.
- Copy-on-write saves for every deliberately supported edit type.
- A structured loss report and a strict mode for operations that would discard content.
- A legally usable fixture corpus with open → edit → save → reopen comparisons, including real Word interoperability checks.

The exact-head test suites for PR #178, #179 and #181 passed, but native Windows/macOS/Linux runtime and installer acceptance, broad real-world DOCX fixture coverage and Word interoperability remain outstanding. WordCraft's own roadmap still calls for real-world DOCX corpus testing and work to preserve unsupported content. This is a difficult compatibility problem even for a dedicated word processor; Brightdesk must not claim full Word fidelity based on a handful of synthetic files.

### 2.3 Writing, formatting and layout

WordCraft's documented workflows are a useful capability checklist:

- Smart quotes, AutoCorrect, list autoformat, find and replace.
- Character formatting, paragraph spacing, indents, tabs and borders.
- Reusable paragraph and character styles, style sets and themes.
- Bulleted, numbered and multilevel lists.
- Tables with merged/split cells, repeated header rows, styles and formulas.
- Page size, margins, orientation, columns and section breaks.
- Headers, footers, page numbers, watermarks and page borders.
- Pictures, shapes, text boxes and text wrapping.
- Navigation, outline, read, focus and print-layout views.

Pages already has some foundations, including headings, page layout, rulers, pagination, style sets, themes, find/replace, read-aloud and basic DOCX import/export. The current README also records known boundaries: the style gallery is not a full editable Styles manager; long paragraphs, tables and tables of contents are not yet split across pages; several advanced review and reference features are not included in this feature slice.

Prioritise editing reliability, document structure and pagination before expanding the ribbon with many shallow commands.

### 2.4 References, review and Zotero

WordCraft documents tables of contents, footnotes/endnotes, citations, bibliographies, captions, cross-references, indexes, comments, tracked changes, accept/reject and document comparison. Its Zotero workflow connects to the locally running Zotero desktop app and stores citations in a Word-compatible way.

For Brightdesk:

- First build dependable headings, page numbering, navigation and internal links.
- Treat footnotes, endnotes, citations, bibliography, comments and tracked changes as separate engineering features with DOCX round-trip fixtures.
- Zotero integration is a possible later local-desktop integration, not a requirement for the first release. It must not become a cloud account or document-upload dependency.
- Do not show Review or References controls as complete until the corresponding editing, persistence and DOCX interoperability tests exist.

### 2.5 Language and proofing workflow

WordCraft's language guide has a strong user experience: English proofing is ready after install; other languages are installed only after the user asks; language packs include spelling and hyphenation data; downloads are checksum-checked; users can remove packs or set a default language; selected text can be assigned its own language.

Brightdesk should follow the user-control pattern while using Brightdesk-controlled resources only:

- Offline dictionaries are the primary proofing source.
- Language-resource discovery and downloads must use official Brightdesk-controlled resources.
- Do not fetch third-party dictionaries at runtime.
- Verify each resource's provenance, licence, version and SHA-256 before packaging or installation.
- Let users install, remove and select a default language.
- Preserve per-paragraph or per-run language metadata in the document model and DOCX.
- Show a clear “dictionary not installed” state rather than silently skipping proofing.

The WordCraft guide's count of available packs is not a Brightdesk target. Brightdesk must publish only packs whose assets and redistribution rights have been verified.

### 2.6 Recovery

WordCraft describes local recovery copies for documents with unsaved changes, made at most every ten seconds. Recovery is local, restored as a new unsaved document and removed after a successful save or explicit discard. Its guide excludes password-protected documents when the recovery copy would not remain protected.

Microsoft Word also documents AutoRecover and a recovery view after an unexpected close.

Brightdesk already has local recovery for the active Pages document. The README records that limitation. The next recovery design review should consider:

- Multiple open documents, each with its own recovery state.
- A clear recovery screen after an unexpected shutdown.
- Restore as a separate unsaved copy, never silently overwrite the original.
- Explicit discard confirmation.
- Bounded storage and crash-safe atomic writes.
- A documented recovery interval and maximum data-loss window.
- Clear handling for protected or sensitive documents.
- No cloud backup, telemetry or document-text reporting.

Do not copy a ten-second interval without measuring write cost, document size and recovery reliability.

### 2.7 AI agents and automation

WordCraft offers a local CLI/MCP route with folder-root restrictions, command discovery and document inspection. This is an interesting automation architecture, but it is not a reason to add remote AI to Brightdesk.

Brightdesk's established privacy requirements remain controlling:

- No remote AI service, cloud document processing or customer-text upload.
- No telemetry or analytics.
- Any future local automation must be opt-in, local-only, narrowly permissioned and limited to user-selected file roots.
- A missing write permission must mean read-only behaviour.
- Every automated action must be inspectable, reversible where practical and tested through the same application command layer as the UI.

Do not add an AI Agents ribbon tab or an MCP server to the first release.

## 3. What to learn from Microsoft Word and Microsoft Editor

Microsoft Word remains the desktop parity benchmark for professional document workflows. Microsoft's own feature comparison shows that desktop Word has deeper support than Word for the web in areas such as advanced page layout, offline authoring, citations and bibliography, mail merge, indexes, SmartArt, watermarks and advanced printing. Brightdesk is a desktop product, so the desktop workflow is the relevant comparison.

Microsoft's Word and Editor material highlights these user-facing capabilities:

- Create and edit documents with templates.
- Format text and paragraphs.
- Use styles and document navigation.
- Add tables, pictures, page layout and references.
- Check spelling, grammar, punctuation and writing clarity.
- Dictate speech into a document.
- Read and review documents accessibly.
- Recover unsaved work after an unexpected close.

Microsoft Editor describes spelling and grammar checks plus higher-level suggestions such as clarity, conciseness and formality. Some advanced assistance is tied to Microsoft 365 sign-in or subscription features. Brightdesk should treat those as workflow examples, not as dependencies or a reason to connect customer documents to Microsoft services.

### Dictation versus transcription

Microsoft's current Dictate guide describes live speech-to-text and notes that the feature requires a reliable internet connection and a Microsoft 365 subscription. Its Transcribe workflow records audio and produces a transcript separately.

Brightdesk has a different requirement: offline dictation. The correct first target is explicit, user-started local microphone capture that inserts recognised words into the current document. Keep transcription of existing audio files as a separate later feature. Do not send audio or document text to a remote service.

The current microphone-permission PR is security groundwork only. It does not yet provide audio capture, a recogniser or a working dictation experience.

## 4. Install, update and help experience

WordCraft's installation guide explains each platform separately, provides standalone installers, checks published checksums and explains update and uninstall behaviour. Its launcher is optional.

Brightdesk must use its own release policy:

- Publish official installers and updates from Brightdesk-controlled GitHub/Cloudflare infrastructure.
- Never depend on the owner's MacBook to host a release.
- Provide clear platform-specific install, update and uninstall instructions.
- Publish checksums and verify downloads.
- Preserve user documents during uninstall.
- Explain where settings and local recovery data are stored.
- Do not require an account, subscription, launcher or third-party update service.

Craft Wiki's WordCraft guide structure is a useful model for Brightdesk Help:

1. Getting started.
2. Product overview.
3. Install, update and uninstall.
4. Everyday workflows.
5. Languages and proofing.
6. Document recovery.
7. Troubleshooting.

Add Zotero or AI-agent guides only if Brightdesk later ships those integrations. Help should describe real, released behaviour, use genuine Brightdesk screenshots and separate everyday guidance from deeper technical documentation.

## 5. Prioritised Brightdesk Pages work

| Priority | Work | Why it comes first |
|---|---|---|
| P0 | DOCX package safety and bounded parsing | Prevent unsafe or oversized packages from reaching conversion code |
| P0 | OPC inventory, relationship graph and opaque-part preservation | Stop silently deleting content Pages does not understand |
| P0 | No-op and edited DOCX round-trip fixture suite | Prove preservation rather than assuming it |
| P1 | Canonical document model and structured editing operations | Reduce dependence on lossy HTML conversion |
| P1 | Pagination, page breaks, tables and section layout | Core desktop word-processing behaviour |
| P1 | Full editable Styles manager and navigation pane | Consistent documents and efficient navigation |
| P1 | Local recovery beyond the active document | Protect real multi-document work |
| P2 | Local spelling and language selection improvements | Reliable offline writing support |
| P2 | Offline dictation proof of concept and native acceptance | Deliver voice input without cloud services |
| P2 | Review and reference features | Comments, tracked changes, footnotes and citations need durable DOCX support |
| Later | Zotero or local agent automation | Optional integrations with explicit local permissions |

## 6. Release and quality gates

A feature is not complete because a toolbar button exists. Each feature needs:

- A defined user workflow and supported/unsupported states.
- Keyboard access and clear focus behaviour.
- macOS, Windows and Linux verification.
- Unit and integration tests for persistence and failure cases.
- DOCX fixtures where document content or formatting is involved.
- Offline behaviour verified with network access unavailable.
- Clear user-facing Help documentation.
- No false parity claims.

Keep the product free, offline-first and account-free. Do not add collaboration, cloud sync, advertising, telemetry, customer accounts or remote AI to chase Word feature counts.

## 7. Reference links

### WordCraft source and product

- [WordCraft source repository](https://github.com/storytold/wordcraft)
- [WordCraft product page](https://getartcraft.com/apps/wordcraft)
- [WordCraft overview](https://craft.wiki/apps/wordcraft/overview/)

### Craft Wiki WordCraft guides

- [Getting started](https://craft.wiki/apps/wordcraft/getting-started/)
- [Install and update](https://craft.wiki/apps/wordcraft/install-update/)
- [Workflows](https://craft.wiki/apps/wordcraft/workflows/)
- [Languages and spelling](https://craft.wiki/apps/wordcraft/languages/)
- [Zotero](https://craft.wiki/apps/wordcraft/zotero/)
- [Document recovery](https://craft.wiki/apps/wordcraft/recovery/)
- [AI agents](https://craft.wiki/apps/wordcraft/ai-agents/)
- [Troubleshooting](https://craft.wiki/apps/wordcraft/troubleshooting/)

### Microsoft Word and Editor

- [Microsoft Word help and learning](https://support.microsoft.com/en-us/word/)
- [What is a word processor?](https://www.microsoft.com/en-au/microsoft-365/word/word-processor)
- [Microsoft Word](https://www.microsoft.com/en-us/microsoft-365/word)
- [Microsoft Editor](https://www.microsoft.com/en-au/microsoft-365/microsoft-editor)
- [Dictate in Word](https://support.microsoft.com/en-us/word/dictate-your-documents-in-word-for-the-web)
- [Recover Word files and documents](https://support.microsoft.com/en-us/word/recover-your-word-files-and-documents)

### Brightdesk implementation tracking

- [DOCX preservation engineering issue #163](https://github.com/conz20/Brightdesk-Pages/issues/163)
- [DOCX package preservation architecture PR #169](https://github.com/conz20/Brightdesk-Pages/pull/169)
- [Unsafe DOCX package path guard PR #171](https://github.com/conz20/Brightdesk-Pages/pull/171)


## Current assessment handover — 7 December 2026

Use [the current WordCraft upstream assessment and continuation order](../WORDCRAFT_UPSTREAM_SNAPSHOT_2026-12-07.md) for release, main-branch, alpha-readiness and open-issue evidence. This reference analysis is the background comparison; it is not the live status record. Microsoft Word desktop remains the primary user-experience benchmark, while WordCraft remains a secondary technical and workflow reference.

The updated Microsoft desktop feature inventory and Brightdesk decisions are in [MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md](MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md), the [Pages product experience blueprint](../PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md), the [feature completeness catalogue](../PAGES_FEATURE_COMPLETENESS_CATALOG.md), and the [local Office Suite integration contract](../PAGES_SUITE_INTEGRATION_CONTRACTS.md). The latter distinguishes proposed logical contract design from transport/provider implementation; do not assume a cross-product IPC/API exists until a reviewed shared-foundation contract is merged and tested.

The four current follow-up work items are [#211 ribbon and keyboard shortcut customisation](https://github.com/conz20/Brightdesk-Pages/issues/211), [#212 reusable content and AutoCorrect](https://github.com/conz20/Brightdesk-Pages/issues/212), [#213 offline translation evaluation](https://github.com/conz20/Brightdesk-Pages/issues/213) and [#214 local integration contract](https://github.com/conz20/Brightdesk-Pages/issues/214). Each remains planned/research-only until implemented and accepted. The current main branch remains the product baseline; draft/open PR work is not main-branch functionality.
