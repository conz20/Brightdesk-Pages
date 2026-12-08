# Brightdesk Pages

<p align="center"><img src="assets/brand/brightdesk-logo.svg" alt="Brightdesk logo" width="420"></p>
<p align="center"><img src="assets/icons/pages.svg" alt="Brightdesk Pages application icon" width="112" height="112"></p>

<p align="center"><strong>Create letters, reports and formatted documents.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Pages/main/assets/previews/pages-workspace.svg"><img src="assets/previews/pages-workspace.svg" alt="Brightdesk Pages interface design" width="100%"></a></p>

<p align="center"><sub>Select the interface image to open the full-size design.</sub></p>

> **Interface design artwork — not a screenshot.** This image shows the intended Brightdesk interface. It is not a capture from the running desktop build. A genuine product screenshot will be added after the current desktop build has been launched and its primary workflow verified.

Brightdesk Pages is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Pages.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode uses the shared open/close overlay and closes immediately when reduced motion is requested.

## Shared motion foundation

This product bundles the canonical Brightdesk motion stylesheet locally at `src/motion.css`, loaded after `src/design-system.css`. Existing product controls use the shared fast timing and standard easing tokens (120 ms); the shared scale also defines 180 ms and 260 ms transitions. Reusable surface, interactive-control, overlay, progress and loading-indicator primitives are available for product-owned components.

The stylesheet is packaged with the desktop product and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting disables the shared transitions and spinner animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Product navigation

Individual Pages windows use the canonical [Brightdesk Design System product-window shell](https://github.com/conz20/Brightdesk-Design-System/blob/main/css/product-window.css). Navigation expands to 232 px at 1008 px and wider, and starts compact at 76 px between 641 px and 1007 px. Compact labels remain available to assistive technology. Brightdesk is desktop-only for Windows, macOS and Linux; no mobile application, mobile edition or mobile navigation mode is built or supported. The Suite keeps its fixed 192 px labelled rail and does not receive the individual-product window class.

The product stylesheet is mirrored into the Pages source so the installed product works offline. It does not load the Design System over the network at runtime. Keep `src/product-window.css` aligned with the canonical Design System file.

## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.


**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed.

## Current first-use workflows

- Open File to access New, Open, Save, Save project as, Export, Export PDF and Print, plus local document information. Use Alt+F for File, Ctrl/Command+N for New and Ctrl/Command+P for Print.
- In Print, select a printer, copies and a validated list of page numbers/ranges (for example `1-3, 5, 8-10`), plus colour/grayscale, duplex, pages per sheet, background printing and collation. The print job uses the document's current paper size and orientation; use More printer options for driver-specific paper or tray settings. On macOS, direct printing is limited to one effective range. For multiple separate ranges, open More printer options and re-enter the ranges in the system dialog; Pages does not forward its range list to that dialog.
- Print options are capability-dependent on the selected operating-system printer. Missing driver or queue capabilities must be shown as unavailable rather than simulated. The automated Pages tests do not replace native printer checks; full Windows, macOS and Linux printer acceptance remains outstanding until each packaged application is exercised on that platform.
- Direct-print controls use an allow-listed capability summary. Linux reads explicit IPP supported attributes from the installed printer queue. Windows now has an optional PowerShell/PrintCapabilities helper, and macOS has a CUPS/IPP helper that is built as a universal native executable on a macOS build host. These native helpers are present in the Pages source but have not yet been compiled and exercised on their target operating systems; if a helper is missing, fails or cannot verify an attribute, that capability remains unknown. Native build and integration evidence is tracked in [#228](https://github.com/conz20/Brightdesk-Pages/issues/228). When paper size, orientation or a requested page range cannot be confirmed, use More printer options. Printer URIs, device paths, commands and raw vendor options stay in the main process and are not sent to the renderer.
- Use New document to start a blank document; Pages asks to save non-empty work as a separate Brightdesk project first.
- Use the Pages Quick Access Toolbar to save the current document locally or run Undo and Redo without changing ribbon tabs.
- Search supported Pages commands locally with Alt+Q; use the arrow keys to choose a result, Enter to run it and Escape to close search.
- Collapse or expand the ribbon with its control or Ctrl+F1; the display preference is stored locally on this device.
- Align paragraphs left, centre, right or justified, change indentation, and use bullets, numbering and quotation formatting.
- Apply a local system font family, point size, text colour and highlight colour to selected text from the Home ribbon.
- Move between ribbon tabs with the Left/Right Arrow keys, or jump to the first/last tab with Home and End.
- Check the live Pages status bar for the current page, total page count, word count and document zoom; use its controls to zoom in, zoom out or return to 100%.
- Keep Heading 1–3 paragraphs with the following paragraph during automatic page flow when the heading would otherwise be left at the bottom of a page.
- Write and format documents with headings, lists, tables and the existing document editor.
- Browse a document outline of Heading 1–3 paragraphs, search headings and jump to a selected section.
- Find text locally and use Find next, Replace and Replace all, with match-case and whole-word options.
- Use the Home style gallery and searchable Styles pane to apply built-in styles, then create, edit, delete and apply up to 20 local custom paragraph styles. Custom styles support safe font, size, text and optional background colours, alignment, spacing and line-height properties, inheritance, and local document/recovery persistence. Use New style from selection to copy a paragraph's supported formatting into the form, review it and then save it. Character styles, advanced linked styles and full DOCX style round-trip are not yet supported. When a document uses a custom paragraph style, DOCX conversion displays a cancel-first warning naming the styles because they are not yet mapped to Word styles; Pages does not use its text-only source-preserving shortcut for those documents. Apply local custom character styles to selected text, including font, size, text colour, highlight, bold, italic and underline; these definitions remain on this device and are not yet mapped to DOCX styles.
- Use the one-shot Format Painter to copy a supported paragraph's style and approved paragraph formatting to another paragraph. When source text is selected, it also copies supported font, size, text colour, highlight, bold, italic and underline formatting to a selected target text range. Mixed-format source selections use the formatting at the selection's anchor text node; press Escape to cancel.
- Export Heading 1–3 paragraphs to DOCX using the corresponding Word heading styles.
- Use the View ruler to measure the selected page width and margins in centimetres.
- Choose a Brightdesk, Editorial or Modern document design preset, set Draft or Confidential watermarks, and adjust page colour and border.
- Insert or refresh a linked table of contents from Heading 1–3 paragraphs.
- Switch the Pages workspace between Light and Dark, while keeping page paper readable.
- Use local Read Aloud controls when the operating system provides a local speech voice.
- Recover a recent unsaved copy of the active Pages document after an unexpected close; recovery data remains on this device.
- Flow content onto multiple paper pages and insert explicit page breaks. PDF export uses the selected paper size and orientation.

**DOCX import safety:** DOCX files are checked as Office Open XML ZIP packages before conversion. Imports reject malformed packages, missing required package parts, ZIP directories declaring more than 20,000 entries, unsafe or traversal-based ZIP part names, internal relationship targets that escape the package root, relationship XML containing DTD declarations, and packages whose declared total uncompressed content exceeds 200 MB. Relationship XML inspection is bounded to 2 MB per part and 8 MB in total; the existing 50 MB source-file limit also applies. This is a defensive import boundary, not a guarantee of full DOCX fidelity or malware detection. Pages also inspects the package for content that the current conversion pipeline does not reliably preserve—such as tracked changes, comments, notes, headers/footers, tables, list numbering, links, page layout, pictures, charts, embedded fonts, embedded objects and external links—and displays a local warning before the document is edited. Before conversion, Pages now builds a bounded read-only OPC inventory from [Content_Types].xml and every package/part relationship file. It resolves the unique root officeDocument relationship, validates internal targets and content-type mappings, leaves external relationships inert, and records non-main parts as opaque preservation candidates. This is package-structure validation, not a claim that those parts are editable. Pages also extracts a bounded, read-only WordprocessingML source model for paragraph/run formatting, style and numbering definitions, table structure, section settings, hyperlinks, revision markers and field instructions. The model is stored beside the retained original DOCX in the private application data folder, associated with the source package SHA-256, and validated on read; it is not copied into browser local storage or uploaded. It remains a source snapshot, not the editor's current content or a claim that these structures are editable. The reader recognises both Transitional and Strict WordprocessingML namespaces. If a valid document uses Strict conformance or a non-standard main document part path, Pages builds a safe, simplified preview from the source model instead of assuming that the document is located at /word/document.xml. This fallback is not a full visual renderer: advanced drawing, layout, numbering, fields and revision display remain incomplete. Pages is also adding a deliberately narrow copy-on-write text transaction layer. Its first supported operation replaces text in existing plain Word runs only, requires the exact expected old run text, retains the original run formatting and patches only the resolved main document part. Every unrelated package part (including unknown XML, relationships, styles, numbering, headers/footers and binary media) remains unchanged at the uncompressed part-content level. Paragraphs containing hyperlinks, tracked revisions, fields, drawings, markers, tabs/breaks or other unsupported structures are rejected for this first edit operation. The copy-on-write transaction is now wired to a restricted DOCX export path for eligible simple paragraphs. At import, Pages binds stable source paragraph indexes; a separate layout fingerprint prevents a text-only export from ignoring page-setup changes; and the main process revalidates expected text against the retained package before applying the transaction. The path accepts only simple paragraphs with one direct, unformatted text run. Structural edits, formatting changes, tables, lists, sections and ambiguous mappings remain outside this path and continue to use the cancel-first loss warning and explicit conversion fallback. This is a narrow safe text-edit capability, not full DOCX round-trip parity. For the usual Transitional package path, Mammoth is used for the HTML preview with embedded style maps disabled. The main process exposes the model only through a source-ID-validated read operation. External resources are never fetched. This report is a best-effort feature scan, not a full OOXML validator. After a validated DOCX is opened, Pages can retain a content-addressed copy of the original package in this device's private application data folder (up to 50 MB per file and 500 MB total). An unchanged document can then be exported by copying that verified original package, preserving all its source parts exactly. Pages checks the current document against the saved edit baseline before using this path. If the document has changed, the source copy is unavailable, or local retention could not be completed, DOCX export uses the current conversion writer and displays a cancel-first warning. Retained package copies stay local and are not uploaded or fetched from external services. A .bdesk project stores only the local package reference, not another copy of the original DOCX; when that project is moved to a Brightdesk installation without the retained source, Pages warns and falls back to conversion.

**Known boundaries:** The local Reusable Content gallery is implemented in draft PR #271: users can search and manage local text/image snippets, save selected document content, insert saved entries, update, rename and delete items, and transfer a validated versioned collection. It is not yet part of the released desktop build; DOCX round-trip for reusable entries and AutoCorrect/AutoFormat remain outstanding. This is not full Word feature parity. A long paragraph, table or table of contents is not split across pages; recovery currently covers the active document only; local Read Aloud voice availability varies by operating system and installed voices. The Styles pane supports built-in and local custom paragraph styles; character styles, advanced linked styles, update-from-selection and full DOCX style mapping remain incomplete. Before DOCX conversion, Pages warns about custom paragraph styles actually used in the document and disables the retained-source text-only shortcut for those documents; this is a warning-and-conversion safeguard, not full custom-style round-trip. The Format Painter's mixed-source range handling and one-step undo behaviour have not been proven; a mixed-format source uses the selected range's starting text style. Footnotes, citations, bibliography, tracked changes, comments, document comparison, Zotero, macros, collaboration and customer AI services are not included in this feature slice. DOCX conversion is not a guarantee of perfect round-trip fidelity.

## Desktop installers

Choose the installer for your computer:

| Computer | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) or archive (.zip) |
| Linux | x64 AppImage (.AppImage) or Debian package (.deb) |

Installers are published here after the release checks have passed and a release has been approved.

## Run from source

Use Node.js **26.14.0**. The exact-head support validation workflow uses the same version as its fallback when a checked-out source manifest does not declare an engine.

```sh
npm ci
npm start
```

To build and verify an installer on its native operating system:

```sh
npm run dist:desktop:mac
npm run verify:desktop:mac
```

Use `win` on Windows or `linux` on Linux instead of `mac`.

## Project files

- `src/` — the Brightdesk Pages editor and supporting desktop code.
- `assets/icons/pages.svg` — original Brightdesk Pages application icon.
- `assets/previews/pages-workspace.svg` — workspace interface design.
- `scripts/` — build and release verification tools.
- `tests/` — automated checks.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings the approved Brightdesk products together in one desktop installation.


The automated dependency check runs on GitHub-hosted runners with read-only repository permissions. It verifies the committed package lock, installs the locked dependency tree and checks high-severity advisories; it does not rewrite or push dependency files.

## Private Brightdesk-AI exact-head validation

The public Pages controller includes an owner-approved GitHub-hosted exact-head validator for private support repositories. The current support request now pins [Brightdesk-AI PR #39](https://github.com/conz20/Brightdesk-AI/pull/39) to its current head `e97bc201fba07250d88a49459af4c7ae7ba7025e` and base `3ce481efd01a37fc67b288074683ddd1318ce8c0`. It uses the existing App installation with Contents: read restricted to Brightdesk-AI, verifies the exact commit and base ancestry, and runs its Node.js, Rust and native tests on temporary GitHub-hosted Linux and macOS runners. Its source pins are Node.js 26.14.0 and Rust 1.100.1. Raw private logs are kept only on the temporary runner; no source artifacts are published. The AI regression check runs `node --test --test-reporter=tap` directly so failed test titles can be extracted. If the tests fail, up to 20 sanitised TAP test titles are printed as separate job-log lines and included in the step summary; assertion messages, stack traces, source contents and the raw log are never published. The broad portfolio audit is explicitly skipped because this single-repository check does not receive the separate broad read-only token.

**Owner gate:** editing the request file does not execute private code. The support matrix runs only after the owner approves and merges a Pages-main change whose commit title contains `[validate-support-policy-prs]`. This draft does not dispatch the workflow, modify permissions or change any backup configuration.

## Maintainer documentation

The [Brightdesk Pages maintainer operations guide](docs/MAINTAINER-OPERATIONS.md) records exact-head validation, source-pinned runtimes, dependency-free package handling and automatic native Windows toolchain setup.

The portfolio archive mirror is designed to cover **28 working repositories** (13 public and 15 private), excluding Brightdesk-Archives itself. This includes the private [Brightdesk-Resource-Delivery repository](https://github.com/conz20/Brightdesk-Resource-Delivery), which provides shared secure resource downloading and installation infrastructure. The source-read token must have read access to all 15 private source repositories before an activated mirror can include them. Configuration and test coverage do not prove that a backup has run or completed.\n\nThe owner-only GitHub App access diagnostic runs from `main` and creates one short-lived, repository-scoped Contents: Read token for each of the 15 private working repositories, plus separate Contents: Write tokens for Brightdesk-Archives and Brightdesk-Release-Tools. Each source is checked independently, so one missing repository does not prevent the other source and destination checks from running. The summary reports the number of readable sources and the outcome of both destination write probes without printing token values or private repository names. Temporary probe refs are removed after the checks. The diagnostic does not run the full mirror, populate Version History or restore a source repository. A successful diagnostic proves only the App's tested access paths at that time; it is not evidence of a portfolio backup or restore.


## Local image preview fallbacks

App Centre preview cards now use a shared Brightdesk placeholder when a local preview image cannot be loaded. The browser component, stylesheet and eight original SVG placeholder files are bundled locally under `src/vendor/brightdesk-design-system/`; they do not use a CDN, remote image service or runtime network request. The `UPSTREAM.json` file records the exact Design System source commit and file hashes. The fallback is for unavailable preview media and is not a verified product screenshot.

## Portfolio backup and Version History

Brightdesk Pages contains the GitHub-hosted controller for the Brightdesk portfolio archive. Its intended source scope is **28 working repositories** (13 public and 15 private), with the separate private Brightdesk-Archives repository as the destination. The complete portfolio count is **29 repositories** (13 public and 16 private). Brightdesk-Resource-Delivery is included as a private supporting source; it is not an additional customer product. Brightdesk-Archives is never mirrored into itself.

The controller verifies copied Git refs by exact name and commit SHA, checks Git object integrity, and separately verifies Git LFS payloads when they are present. After those checks pass, the optional `BRIGHTDESK_ARCHIVE_VERSION_HISTORY_ENABLED` feature appends an idempotent snapshot event to the private Archive's Version History register. The write is limited to Brightdesk-Archives, preserves the Safe designation and verifies the stored event by reading it back. The register is present on Archive `main` but starts empty; it is populated only by a successful live mirror.

**Owner setup and status:** backup and Version History ingestion remain inactive until the owner confirms the existing GitHub App has the required repository access and the Pages Actions variable `BRIGHTDESK_APP_ID` plus secret `BRIGHTDESK_APP_PRIVATE_KEY` are configured. The Version Register is now available on Archive `main`; keep `BRIGHTDESK_ARCHIVE_VERSION_HISTORY_ENABLED` false until the owner has completed the first full mirror and verified its refs, Git objects and Git LFS payloads. A passing code test is not evidence that any repository has been backed up. Do not describe the first backup, Safe checkpoint or restore as complete until the corresponding live verification has succeeded.

The Pages Controller runs on standard GitHub-hosted runners; it does not require a MacBook, self-hosted runner, paid runner or external server.


## WordCraft reference plan

Keyboard shortcut customisation and the Customise Ribbon editor are under development in stacked draft feature branches. The ribbon draft supports creating, renaming, reordering and removing custom tabs and groups, arranging supported command IDs, hiding eligible built-in tabs, previewing changes, and applying or cancelling staged settings. Ribbon and shortcut settings remain local and imported JSON is bounded and validated; core Home and File access remain protected. The released desktop build does not yet include these editors. Automated source-level UI tests are included in the draft; real Electron visual review, keyboard-only and screen-reader checks, and packaged Windows/macOS/Linux acceptance remain separate required gates.

The [Microsoft Word parity matrix](docs/MICROSOFT_WORD_PARITY_MATRIX.md) tracks current Pages coverage, gaps and acceptance requirements. The [WordCraft reference and Pages implementation plan](docs/WORDCRAFT_PARITY_PLAN.md) records supporting workflows, local-first constraints and staged engineering work. These documents are research and planning references, not a claim of complete Word feature parity.

The [offline speech engine evaluation](docs/PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md) records the current offline dictation/transcription research and the cross-platform proof-of-concept requirements. Offline dictation is not implemented or verified yet.

## Current desktop runtime

Brightdesk Pages uses Electron **45.6.0** (stable) with electron-builder **26.18.1**. The development runtime is Node.js **26.14.0 LTS**. Electron bundles Node.js **24.23.0** internally; that embedded runtime is separate from the development runtime. Customers do not need Node.js installed to use the desktop application.


## Current unmerged feature stack

The current feature branches contain an editable local custom paragraph Styles manager (PR #202), Heading 1–3 keep-with-next pagination (PR #203), paragraph Format Painter (PR #204), and selected-text Format Painter extension (PR #205). These pull requests are stacked for review and are not part of the released product or `main` yet. The custom Styles manager supports up to 20 locally stored paragraph styles with bounded formatting properties and inheritance. DOCX style mapping/round-trip, character styles and advanced linked styles remain incomplete.

The selected-text Format Painter extension reads the computed formatting from the selection's anchor text node. It does not preserve mixed-format runs. Real Electron selection behaviour, accessibility, and undo grouping still require separate acceptance.

The unmerged File workspace now opens on a **Start** page with local Recent documents. It records supported files opened through Pages and Brightdesk project files saved or opened on this device. The list shows the file name, type and last-opened date; it supports pin/unpin, remove and clear, keeps at most 40 entries and allows up to 12 pinned items. Full paths and document contents are not sent to the renderer's Recent list. Removing an entry or clearing the list never deletes the original file. Missing files remain visible but cannot be opened. This feature is in the open draft PR and still needs real Electron and cross-platform acceptance.

The Print action in the same unmerged stack opens a local Print workspace with installed-printer selection, copies, a single page or page-range field, colour/grayscale, duplex, pages per sheet and a local page overview. More printer options opens the operating system's print dialog. Driver support and the final printed layout vary by system; native printer acceptance on Windows, macOS and Linux is still outstanding.
