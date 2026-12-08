# Brightdesk Pages — WordCraft Reference and Parity Plan

**Companion specification:** [Microsoft Word parity matrix](MICROSOFT_WORD_PARITY_MATRIX.md) records the feature-by-feature Pages assessment, engineering gaps and acceptance requirements. Microsoft Word is the primary product/workflow reference; WordCraft is the supporting feature and technical reference.

**Current reference snapshot:** [WordCraft upstream status and Brightdesk Pages continuation, latest live recheck 8 December 2026](WORDCRAFT_UPSTREAM_SNAPSHOT_2026-12-07.md). The filename is retained as the original dated assessment; its final section carries the 8 December live correction.

**Status:** Active Brightdesk Pages feature plan, refreshed 5 December 2026. Main includes the copy-on-write DOCX text transaction (PR #178, merge b1cc65b60a710d9df3c7779aa976ca5966c431a0), strict source-paragraph edit map (PR #179, merge e88f56c963394666db9c0665d40ebfbcb24bc797), and editor-integrated safe text-only DOCX export (PR #181, merge 63a8a7a5c6b52e426aa8f06f9db8dd6aa230cc5c). PR #181 exact-head validation passed 530 tests: 528 passed, 0 failed, 2 skipped; README freshness and archive checks passed. The current main documentation follow-up is commit `c437f59f517570edf0c9552e65ee5f54dfaf903a`; native installer and visual acceptance remain separate gates. The capability supports only simple direct-text paragraphs with Normal or built-in Heading 1–3 styles; it is not full DOCX round-trip parity. Visual review and native Windows/macOS/Linux acceptance remain outstanding.  
**Reference reviewed:** all nine supplied Craft Wiki WordCraft guides, the WordCraft product page and upstream repository, and Microsoft Word support documentation  
**Target repository:** `conz20/Brightdesk-Pages`  
**Target product:** Brightdesk Pages  
**Baseline inspected:** pre-parity `main` at `f659732e09defb43d2c0611315d4f612df8c4774`; current verified source head: `c437f59f517570edf0c9552e65ee5f54dfaf903a`

This document turns the supplied WordCraft guides into a Brightdesk Pages implementation plan. It is not a claim that the listed features have already been implemented or verified.

## Product direction

Use Microsoft Word as the primary product, interaction, ribbon and document-workflow reference. Use WordCraft only as a supporting feature and technical reference where it adds useful editing, document-model, DOCX or workflow capabilities that complement the Word-first experience. WordCraft must not become a second customer-facing editor or override familiar Word interaction patterns.

Keep Brightdesk Pages recognisably Brightdesk: original product name, SVGs, typography, icons, accent colour, source code and interface details. Do not copy Microsoft or Craft/ArtCraft branding, proprietary assets, source code or distinctive trade dress.

The target is a polished desktop word processor that feels familiar to Microsoft Word users: familiar ribbon organisation, command placement, document canvas, page layout, selection behaviour, keyboard conventions, Backstage and print workflows. Do not deliberately simplify the target just because the current Pages editor is smaller.

## Brightdesk requirements that remain in force

- Pages remains one of exactly ten approved Brightdesk products.
- Windows, macOS and Linux desktop support; do not introduce a mobile edition.
- Keep documents, spelling, recovery and ordinary editing local and usable offline.
- No customer accounts, sign-in, subscriptions, billing, telemetry, advertising, cloud document storage, collaboration service or customer-text upload.
- The only approved customer internet uses remain official Brightdesk update and language-resource discovery/download/update flows. Do not introduce third-party runtime dictionary downloads.
- Keep Node.js 26.14.0, Electron 45.6.0 and electron-builder 26.18.1 aligned with current `main`; preserve the existing installer/release approval gates.
- Brightdesk-AI remains private engineering/tooling, not an eleventh customer product. Any future Pages agent bridge must be local, opt-in, permission-bounded and must not upload document text to a hosted model.
- Do not add Microsoft or Adobe dependencies, logos, code or copied assets. Use original Brightdesk artwork.

## Baseline audit — Pages before the parity work

This table records the starting point at pre-parity commit `f659732e09defb43d2c0611315d4f612df8c4774`. It is historical baseline evidence, not a description of the current `main` branch.

| Area | Evidence in current Pages source | Current assessment |
|---|---|---|
| Editing surface | `src/index.html`, `src/app.js`: contenteditable document surface | Basic rich-text editing |
| Ribbon | Home, Insert, Layout, Review and View tabs for Pages | Basic ribbon only |
| Text formatting | Bold, italic, underline, Heading 1/2, bullets, numbering, quote, alignment, undo/redo | Basic commands; no full style system |
| Tables | Insert a simple 2×2 HTML table | No table design/layout workflow found in the audited Pages toolbar |
| Page setup | A4, US Letter, US Legal; portrait/landscape; four margin presets | Basic page settings |
| Review | Word count and browser spellcheck toggle; dictionary check command when a dictionary is installed | No tracked changes, comments, compare-documents or Read Aloud workflow found in the audited source |
| View | Zoom and focus mode | No read mode, outline/draft/print/web view, navigation pane, rulers or multi-window workflow found |
| Files | `src/file-service.js`: DOCX import/export; other modules support spreadsheet/presentation formats and Brightdesk project files; PDF export is wired separately | DOCX conversion exists, but this is not full-fidelity round-trip editing |
| Local data | `brightdesk-docs-v3` local persistence and Brightdesk project storage | Local-first foundation exists |
| Language UI | Four bundled interface translations: en-AU, fr-FR, de-DE and es-ES | Useful start; not 27-language parity |
| Proofing | Bundled language packs and a Hunspell dictionary service are present | Audit catalogue entries, legally approved packs and actual installed pack coverage separately; catalogue entries are not proof of installed packs |
| Zotero | No Zotero integration found in the audited Pages source | Missing |
| Document recovery | No recovery workflow at the audited baseline | A bounded local, single-active-document recovery slice is now on `main`; automated tests pass, while crash/relaunch and multi-document acceptance remain outstanding |
| AI/automation | No Pages-specific local CLI/MCP document command surface found in the audited source | Missing |
| Troubleshooting | Existing engineering/release documentation; no complete customer troubleshooting guide matching the reference | Missing |

**Audit boundary:** This is a source inspection of the Pages default branch and the named files, not a running-build test. “Not found” means not found in the inspected source; it is not a claim about every branch or uninspected dependency.

## Current implementation progress on `main` — 3 December 2026

The following first implementation slices are present on the current Pages `main`. The full automated test suite passed on exact commit `281fe5e71abfde831cf417b9f7f916cd791c798e`; this is automated-test evidence, not a substitute for live Electron visual review or native-platform acceptance.

| Slice | Implementation on current `main` | Verification boundary |
|---|---|---|
| Local recovery | Recovery service, size/shape validation, safe local files, sender-validated IPC, a Recover/Discard prompt, 10-second snapshots and blur/hidden attempts | Included in the passing exact-main automated suite. Only the active Pages document is covered; crash/relaunch and multi-document acceptance remain outstanding. |
| Document navigation | A left outline lists Heading 1–3 paragraphs, supports heading search and jumps to a selected heading | Automated regression tests pass on current `main`; live keyboard, focus and running-window inspection remain outstanding. |
| Paragraph styles | Home ribbon shortcuts apply Normal, Title, Heading 1 and Heading 2 block formatting | Automated regression tests pass; this is not yet a full style manager or live style-preview engine. |
| Find & Replace | Local document search, Find next, Replace and Replace all; match-case and whole-word options; matches across inline runs in a paragraph | Automated helper and UI regression tests pass on current `main`. Regular expressions, match highlighting and cross-document search are not included; live desktop interaction review remains outstanding. |
| Page ruler | Optional metric ruler aligned to the selected paper size/orientation, with half-centimetre ticks, labels and shaded margin areas | Automated ruler-scale and UI tests pass; draggable markers are not included and live desktop visual inspection remains outstanding. |
| Multi-page editing | Vertically stacked paper surfaces; whole-block automatic flow; explicit paragraph-boundary page breaks; selected page size and orientation carried into PDF export | Automated block-packing and UI tests pass. Long individual blocks are not split and can extend a page; live Electron interaction and actual PDF-output inspection remain outstanding. |
| Document design presets | Design tab with Brightdesk, Editorial and Modern preview cards; local Draft and Confidential watermark settings; metadata preserved by local recovery | Automated normalisation and UI integration tests pass; live Electron visual inspection remains outstanding. Full user-editable styles remain future work. |
| Table of contents | References tab builds a linked contents block from Heading 1–3, assigns safe local heading IDs, updates an existing contents block and preserves only approved internal links during sanitisation | Automated helper, UI and sanitiser regression tests pass. Footnotes/citations/bibliography and cross-reference fields remain future work. |
| Home style gallery | Six visible paragraph-style preview cards for Normal, No Spacing, Heading 1, Title, Heading 2 and Subtitle; Heading 3 remains available as a command | Automated style-mapping, sanitiser and UI regression tests pass; running-window visual comparison remains outstanding. |
| Dark workspace | View tab switches the Pages shell/ribbon/navigation/ruler into a dark theme while keeping document paper light; preference is local to the computer | Automated theme and UI/CSS regression tests pass; live Electron appearance check remains outstanding. |
| Read Aloud | Review tab reads the active Pages document using only system voices marked local; supports pause, resume and stop | Text chunking and local-voice selection tests pass; actual voice availability and playback must still be checked on each supported operating system. |

These first slices are present in `main`, and the exact-main automated checks pass. Do not call the product release-ready until the Electron workspace has been captured and visually inspected, critical workflows have been exercised on desktop, and native Windows/macOS/Linux installer acceptance has passed.

## Dark workspace and page appearance correction

The Pages View tab includes a saved Light/Dark switch. Dark mode changes the application chrome, ribbon, navigation pane, ruler and surrounding work area while retaining document pages as a light reading surface. The theme preference is stored locally and is not written into each document. The page appearance model supplies concrete background and border values to the pagination renderer; this fixes the earlier CSS-versus-inline-style override. Unit and UI tests cover the new values and renderer wiring.

## References implementation slice

The current `main` branch includes a References tab with an **Insert or update table of contents** command. It extracts visible Heading 1–3 entries, assigns safe generated heading IDs where needed, and creates internal links. Running the command again refreshes the existing contents block. Reopening a document preserves only heading IDs and internal anchor URLs matching the Pages allowlist; external URLs and arbitrary HTML attributes are stripped by the document sanitizer. The contents list is kept as document HTML, not an external index or cloud service.

Automated tests on current `main` cover safe IDs, heading levels, whitespace, duplicate IDs, internal-only links, UI wiring and sanitisation. The live running-Electron interaction review remains outstanding. This first contents block is one page-layout block and is not split across pages. Footnotes, citation management, bibliography, captions, index and generated page-number fields remain future work.

## Latest visual implementation slice

The current `main` branch includes the Pages Design tab. The selectable Brightdesk, Editorial and Modern cards preview their type treatment before application. Draft and Confidential watermark choices, page colour and page border are stored with the local document and recovery snapshot. Presets are implemented with system-safe fonts and original Brightdesk colour treatments; no third-party font, image, icon or brand asset is introduced. The source model rejects unknown preset and watermark identifiers by falling back to Brightdesk and no watermark.

The pure-model and UI regression tests pass as part of the current-main suite. A visual inspection of the running Electron window remains pending. The screenshot runner successfully captured a real Electron workspace on its previous baseline, but GitHub artifact storage quota prevented the image upload; no screenshot visual review is claimed.

## Feature target derived from the nine supplied guides and supporting references

### 1. Overview and everyday writing

**Multi-page editing slice on current `main`:** Pages now groups content into vertically stacked paper surfaces using measured top-level block heights, automatically moves following blocks to the next page when they no longer fit, and preserves explicit **Insert → Page break** markers. Page wrappers are transient: document HTML stored in local state and exports is flattened back to the original content blocks. PDF export receives the selected A4/Letter/Legal size and portrait/landscape setting, and print CSS isolates the page surfaces. Ctrl+Enter (Windows/Linux) and Command+Enter (macOS) invoke the same page-break command from the document editor. This is not yet full paginated word-processing: a single long paragraph, table or other oversized block is kept intact and may extend its page rather than being split. Page sections, headers/footers and draggable margins are not yet implemented. Automated tests pass on current `main`; real Electron interaction and visual PDF inspection remain outstanding.

**First ruler slice on current `main`:** the Pages View tab now has an accessible Show ruler toggle. It renders a horizontal centimetre scale for the selected paper width and orientation, with half-centimetre ticks and shaded page margins. The scale recalculates when page settings change. It is a visual measuring aid only; draggable margin/indent markers and vertical rulers remain planned. Tests for metric and inch scale calculations and the View toggle pass on current `main`; live desktop visual review is still outstanding.

**First Find & Replace slice on current `main`:** Pages now has a Home-ribbon command that opens local Find & Replace controls. It supports Find next, Replace, Replace all, match case and whole-word matching. The range mapper supports inline formatting runs without joining separate paragraphs. This is a first literal-search implementation; regular expressions, search-result highlighting, document-wide navigation and cross-document search remain planned. Unit and UI regression tests pass on current `main`; live Electron interaction review remains outstanding.

Build toward:
- A familiar ribbon with Home, Insert, Draw, Design, Layout, References, Mailings, Review, View, Developer and Help; show contextual tabs only when relevant.
- Command search/help so users can find a command without hunting through tabs.
- Smart quotes, AutoCorrect, automatic list continuation/indentation, find and replace, useful keyboard shortcuts and repeat-last-action behaviour.
- Extend the new document style-set previews into a full Styles pane with live style hover previews, editable paragraph/character styles, custom theme/style sets, and Format Painter.
- Full table workflows: insert, select, style, merge/split cells, repeat header rows, sort and supported formulas.
- Page layout: margins, columns, headers/footers, page numbers, watermarks, borders, drop caps, line numbers and automatic hyphenation.
- Pictures and shapes: insert, crop, recolour, remove background where safely supported, wrap text and control positioning.
- Readable document canvas, visible page boundaries, multiple-page layout and stable pagination.
- Open/save `.docx`; plan honest support for `.doc` import, `.odt`, `.rtf`, `.html`, `.md`, `.tex` and `.txt`, with PDF export for final sharing. WordCraft's documentation also lists these formats; every Brightdesk format needs its own tested round-trip contract.
- Preserve unsupported OOXML elements instead of silently discarding them wherever feasible. Expose conversion warnings when fidelity is partial.
- PDF export with selectable text, links and heading bookmarks.
- Add equation editing, Developer content controls, document protection/restrict editing and repeatable macro workflows only when their data model and security boundaries are fully tested.
- Include a polished File/start page with blank documents, templates, recent documents and clear Open/Save/Export actions.

### 2. Install, update and remove

Keep Brightdesk's existing native desktop installer model rather than copying ArtCraft Launcher:
- Document only the Windows, macOS and Linux desktop installer formats already configured and supported by Brightdesk Pages; do not copy WordCraft's extra architectures, package managers or ArtCraft Launcher.
- Explain first install, update checks, explicit download/install approval, repair and removal.
- Preserve documents and user settings during upgrades and uninstall unless the user explicitly chooses to remove settings.
- Verify SHA-256 integrity for release assets. Add signing/notarisation only through an approved Brightdesk release process and keep release-signing work separate from product runtime.
- Never imply an installer or platform is verified until its native checks have passed.

### 3. Workflows

Add the workflows as real commands and visible user journeys, not just ribbon labels:
- Styles, themes and Format Painter.
- Tables, pictures, shapes and page layout.
- Read/Focus/Outline/Draft/Print/Web views, navigation/search pane, rulers, zoom and multiple document windows.
- Print using the operating system's visible print dialog.
- General, Display, Save, Accessibility and Advanced settings with explicit descriptions of what is local and what is stored.
- Customisable keyboard shortcuts, ribbon and Quick Access Toolbar only after a stable command registry exists.

### 4. Languages and spelling

- Keep interface language separate from document proofing language.
- Detect mixed-language text ranges and allow users to assign a language to selected text.
- Show clear states for not-installed, unavailable, unreadable and installed dictionaries.
- Install/remove/set-default language resources without restarting where technically safe.
- Support standard Hunspell `.aff` and `.dic` resources, with provenance, licence, attribution and integrity verification.
- WordCraft's guide describes 75 spelling/hyphenation packs and a 27-language interface. Treat those as comparison targets, not promises to duplicate a pack count before Brightdesk has verified assets.
- Keep approved Brightdesk language packs shared across the ten Brightdesk products through the shared engine where it supports them.
- Show install prompts only when useful, never download until the user explicitly chooses Install/Add/Refresh, and verify every pack's known checksum before use.
- Support mixed-language text ranges and clear states for missing or unreadable dictionaries. Keep interface language independent from each document's proofing language.
- Do not describe a catalogue entry or candidate locale as a usable language pack until the actual files, licence, checksum, engine compatibility and offline behaviour are verified.
- Do not silently download third-party dictionaries at runtime. Only official Brightdesk-controlled, reviewed language resources may be discovered or updated online.

### 5. Zotero

Plan an optional local integration with the Zotero desktop application:
- Add/Edit Citation using Zotero's citation dialog.
- Add/Edit Bibliography and refresh citations.
- Document Preferences for citation style and footnote/in-text behaviour.
- Add Note, unlink citations and move past citation where supported.
- Detect Zotero availability and explain how to start it; do not require a Zotero account inside Brightdesk.
- Keep communication local to the user's machine. No document or library upload to Brightdesk services.
- Treat missing Zotero, incompatible versions and cancelled dialogs as recoverable states.

### 6. Document recovery

Implement local recovery for unsaved drafts and documents with unsaved changes:

**Current Pages implementation on `main`:** a bounded local recovery service uses sender-validated Electron IPC, a 10-second dirty-snapshot cycle, extra attempts on window blur/hidden state, and a non-blocking Recover copy/Discard prompt. The snapshot is stored under the Pages user-data folder. Restore sanitises the saved HTML and opens it as an unsaved Pages working copy; it does not replace the original file. The service rejects unsafe IDs, unsupported products, oversized HTML, corrupt snapshots and symlink files. Automated recovery tests pass on the current main head. Current limits remain: only the active Pages document is recovered; real crash/relaunch, disk-full and simultaneous-document scenarios still need acceptance testing.

**Remaining parity work:**
- Write a recovery snapshot no more often than every 10 seconds, and only after content changes.
- Extend the current single-active-document snapshot to separate snapshots for each simultaneously open document and a dedicated Recover page/list.
- Restore as a new unsaved document; never overwrite the original file.
- Discard only after explicit confirmation.
- Continue without restoring while retaining the snapshots.
- Delete the matching snapshot after a successful save or an explicit discard.
- Keep snapshots local and do not expire them silently.
- Exclude password-protected documents unless recovery data can be protected to the same standard.
- Test crash/relaunch, multiple documents, corrupt snapshots, disk-full/write errors, rapid edits during a pending write and preservation of the original.

### 7. AI agents and automation

Provide an opt-in local command interface that can be driven by a compatible local assistant:
- Define a stable, documented command registry for creating, editing, formatting and saving documents.
- Expose only the minimum operations required through a local CLI and MCP-compatible stdio bridge; no network listener should be enabled by default.
- Use a stable command registry with machine-readable command discovery, structured JSON inputs/results, and document operations that match the ribbon's available commands.
- Support explicit read and write roots (separate folders), read-only mode when no write root is supplied, and clear command-level permission boundaries.
- Validate all inputs, file paths, document sizes and command permissions.
- Require explicit user approval before destructive operations, overwrites, external launches or printing.
- Give agent edits a distinct author identity for Track Changes/comments and keep agent actions visible and undoable where possible.
- Do not add a hosted model, account, API key requirement, remote agent service or customer-document upload.
- Keep Brightdesk-AI as the separate private engineering assistant. It is not Pages and must not become a customer product.

### 8. Troubleshooting and customer help

Create clear, task-based help for:
- Window fails to open, graphics-driver issues, rendering glitches and graphics-backend workarounds.
- Slow editing, large documents, page breaks, layout and missing-font substitutions.
- File import/export compatibility, unsupported objects and formatting differences.
- Native file-dialog or drag/drop problems on Linux desktop environments.
- Missing/unreadable dictionaries and language packs, with a clear route to install the approved pack.
- Zotero not detected, citation dialog failures or bibliography refresh errors.
- Recovery after a crash and recovery-file handling.
- Printing, missing printers and stuck print submissions.
- Update, installation, repair and uninstall failures.
- Where to find local diagnostic information, with safe redaction and no automatic log upload.

## Visual direction — what to carry across

Use the supplied WordCraft screenshots and the upstream WordCraft README's Home, Review, References, Design, Layout, Dark and File screenshots as the visual quality bar. The screenshots describe these concrete visual states:
1. **Home/editor:** the Open Studio Handbook is shown across two pages; the ribbon is across the top, the left Navigation pane lists headings, rulers are visible, and the live Styles gallery shows Normal, Heading 1, Title and Subtitle previews. A selected word demonstrates editing context.
2. **Review:** a distinct markup area to the right of the page; inserted text is coloured, deleted text is struck through, comment balloons are anchored to highlighted text, and accept/reject controls are easy to locate.
3. **References:** a two-page example with a table of contents, dotted leaders and page numbers on one page, and a table, numbered list and link on the next. The References tab groups footnotes, citations, bibliography, captions, cross-references, table of figures and index.
4. **Design:** visible style-set previews, a serif type treatment, plum-coloured headings, paragraph spacing choices and a pale diagonal DRAFT watermark; page colour and border controls are grouped coherently.
5. **Layout:** drop cap at the start of a paragraph, a floating shape with text wrapping, visible automatic hyphenation, line numbers and a subtle page border.
6. **Dark mode:** a genuinely dark shell and document surface with formatting marks visible and the Insert ribbon still usable.
7. **File/start page:** clear blank-document and template tiles (handbook, letter, résumé, report), recent documents, and easy open/save/export actions.

**Top shell and ribbon acceptance criteria:**
- Keep a compact Quick Access Toolbar independent of the selected ribbon tab. Default placement is above the ribbon, with a later option to move it below; default commands should include only real, working Save, Undo, Redo and Print actions. Do not put a fake Save action there: real file-path/save semantics must exist first.
- Keep File as the separate first/leftmost backstage entry, not an ordinary reorderable ribbon tab. The backstage should provide local New/blank/template choices, Open, Save/Save As, Export, Print and document properties/recent local files. Do not add OneDrive, cloud sharing, Microsoft accounts, subscriptions or Copilot.
- Use recognisable tabs and grouped commands: Home, Insert, Design, Layout, References, Review and View, with contextual tabs when a table, image or shape is selected. Maintain consistent group labels, icons, tooltips and keyboard access.
- Provide a collapsible ribbon with a familiar Ctrl+F1 shortcut and tab double-click behaviour. Keep the document canvas central, with a left Navigation pane, horizontal/vertical rulers where relevant, a live Styles gallery, page boundaries and a useful status/zoom bar.
- The Quick Access Toolbar must remain independent of the active ribbon tab; Microsoft documents it as a command set that can sit above or below the ribbon. Microsoft also documents ribbon collapse and tab ordering/customisation. Brightdesk may adopt these familiar behaviours with original implementation and local-only preferences: [Quick Access Toolbar](https://support.microsoft.com/en-us/office/customize-the-quick-access-toolbar) and [ribbon customisation](https://support.microsoft.com/en-us/office/customize-the-ribbon-in-office-00f24ca7-6021-48d3-9514-a31a460ecb31).

Do not copy screenshot pixels, Craft/ArtCraft logos, typography or assets. Recreate their information architecture, hierarchy, spacing and interaction patterns using original Brightdesk components, icons, accent and artwork.

Brightdesk should follow the same overall information architecture and interaction rhythm, but use its own original Pages icon, approved Pages accent, Brightdesk typography, component shapes, spacing tokens and illustrations. Keep controls discoverable, keyboard accessible and consistent across Windows, macOS and Linux. Do not use Craft or ArtCraft screenshots as Brightdesk product screenshots.

**Reference quality caveat:** WordCraft's current README describes a broad feature catalogue and a layered document/layout/OOXML/render/engine/UI architecture, but its own project status labels it alpha and identifies real-world DOCX fidelity, pagination, stability and native printing as remaining beta work. Treat its feature list and screenshots as research inputs, not proof that every feature is production-ready. Brightdesk must independently verify behaviour and preserve its own architecture and release requirements.

## Implementation order

1. **Document foundation:** robust DOCX fidelity and file-format round-trip tests; structured document model; undo/redo history; save/recovery safety.
2. **Editor and visual shell:** WordCraft-inspired ribbon architecture, command search, navigation pane, Styles gallery, page rendering and contextual tabs using original Brightdesk design.
3. **Core writing/layout:** find/replace, AutoCorrect/smart quotes, tables, page headers/footers/numbers, columns, images/shapes and layout controls.
4. **Review and references:** comments, tracked changes, compare, TOC, footnotes, citations, bibliography, captions and index.
5. **Language and accessibility:** mixed-language proofing, approved offline dictionaries, Read Aloud and reader views.
6. **Integrations and automation:** local Zotero bridge and permission-bounded CLI/MCP command surface.
7. **Reliability and release:** recovery, print, diagnostics, customer help and native Windows/macOS/Linux acceptance.

Each new phase must add behaviour tests before implementation, update the README in the same change, capture genuine running Pages screenshots after the interface is built, and verify the exact current `main` head before completion. For the visual implementation, capture the same Home, Review, References, Design, Layout, Dark and File states from the actual Pages desktop runtime. Keep incomplete capabilities labelled as planned rather than implemented.

## Reference material and screenshot sources

The references below have different roles. WordCraft and its guides are feature/workflow references; Microsoft Word support is a task-discovery and help-structure reference. None authorises copying another product's code, branding, assets or proprietary implementation.

- WordCraft's product page describes its advertised feature set and positioning: [ArtCraft WordCraft product page](https://getartcraft.com/apps/wordcraft).
- The WordCraft upstream repository provides its README, implementation context, project status and UI-tour screenshots: [storytold/wordcraft](https://github.com/storytold/wordcraft), [README UI tour](https://github.com/storytold/wordcraft#-a-tour), and [screenshot assets](https://github.com/storytold/wordcraft/tree/main/docs/images). Treat the repository as read-only research. Do not copy its code or assets into Brightdesk.
- Microsoft's Word support centre is useful for identifying common user tasks and help topics such as creating, formatting, printing, reviewing and recovering documents: [Microsoft Word support](https://support.microsoft.com/en-us/word/). Use it only as a workflow and documentation benchmark; do not add Microsoft dependencies, accounts, cloud services, Copilot or copied assets.
- The WordCraft AI-agent guide's folder-root limits, stdio transport and optional control port are architectural references only. Brightdesk must default to local stdio, restrict read/write folders, require explicit opt-in, and must not silently expose a network port or upload document content.
- The [Pages offline speech engine evaluation](PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md) records the current local dictation/transcription candidates, per-model licence gates, Australian-English benchmark plan and Electron native-addon risks. It is a POC decision record, not a claim that Pages can dictate or transcribe audio yet.
- The WordCraft language, recovery and troubleshooting guides inform requirements, but Brightdesk must meet its own offline, privacy, licensing, recovery and platform acceptance criteria before claiming equivalent behaviour.

## Full reference inventory

### WordCraft product and source

- [WordCraft product page](https://getartcraft.com/apps/wordcraft)
- [WordCraft upstream GitHub repository](https://github.com/storytold/wordcraft)

### Craft Wiki — all nine supplied WordCraft guides

- [Getting started](https://craft.wiki/apps/wordcraft/getting-started/)
- [Overview](https://craft.wiki/apps/wordcraft/overview/)
- [Install and update](https://craft.wiki/apps/wordcraft/install-update/)
- [Workflows](https://craft.wiki/apps/wordcraft/workflows/)
- [Languages and spelling](https://craft.wiki/apps/wordcraft/languages/)
- [Zotero](https://craft.wiki/apps/wordcraft/zotero/)
- [Document recovery](https://craft.wiki/apps/wordcraft/recovery/)
- [AI agents](https://craft.wiki/apps/wordcraft/ai-agents/)
- [Troubleshooting](https://craft.wiki/apps/wordcraft/troubleshooting/)

### Additional workflow/help benchmark

- [Microsoft Word support centre](https://support.microsoft.com/en-us/word/)
- [Customize the ribbon in Office](https://support.microsoft.com/en-us/office/customize-the-ribbon-in-office-00f24ca7-6021-48d3-9514-a31a460ecb31)
- [Customize the Quick Access Toolbar](https://support.microsoft.com/en-us/office/customize-the-quick-access-toolbar)
- [Word for Mac Help](https://support.microsoft.com/en-au/word/word-for-mac-help)
- [Use Immersive Reader in Word](https://support.microsoft.com/en-us/accessibility/word/use-immersive-reader-in-word)
- [Recover an earlier version of a Word file](https://support.microsoft.com/en-us/word/recover-an-earlier-version-of-a-word-file)
- [About content controls](https://support.microsoft.com/en-au/word/about-content-controls)
- [WordprocessingML document structure and revisions](https://learn.microsoft.com/en-us/office/open-xml/word/how-to-accept-all-revisions-in-a-word-processing-document)

## Current-main and safe DOCX text-export integration boundary — 4 December 2026

The companion [Microsoft Word parity matrix](MICROSOFT_WORD_PARITY_MATRIX.md) remains the feature inventory. The primary user-facing target is a familiar Microsoft Word-style desktop workflow: ribbon tabs and command groups, a document canvas with page boundaries, navigation and rulers, live style previews, contextual object tools, and clear Review/References/Layout workflows. The product must feel recognisable to Word users while using original Brightdesk branding, assets, typography and implementation. WordCraft is the secondary reference for implementation structure and detailed interaction patterns; Craft Wiki remains a help-documentation benchmark.

Main baseline: PR #178 and PR #179 are merged. PR #178 introduced the low-level copy-on-write text transaction; its exact-head suite passed 509 tests (507 passed, 0 failed, 2 skipped). PR #179 introduced the strict source-paragraph mapper; its exact-head suite passed 521 tests (519 passed, 0 failed, 2 skipped). README freshness and archive checks passed for both.

Active integration: [PR #181](https://github.com/conz20/Brightdesk-Pages/pull/180), branch `feat/pages-safe-docx-text-save-2026-12-04`. It binds eligible paragraph positions at import, stores markers in the local document/recovery state, fingerprints page-layout settings separately, revalidates source mappings in the main process, and applies the copy-on-write transaction only for supported text-only edits. Exact-head CI is still pending.

- Eligible documents must consist entirely of simple paragraphs with one direct unformatted Word text run each. The editor projection must retain the same paragraph count, order and expected tag, with no inline formatting or structural edits.
- The layout baseline covers page settings, style set, watermark, page colour and page border. Any layout change disables the text-only transaction and keeps the cancel-first loss warning.
- The main process re-reads the retained source model and derives exact expected-text edits from the current source markers. The transaction then checks those expected values against the original DOCX package before writing a new copy.
- The source package remains unchanged. The transaction changes only mapped existing text runs; other package parts and relationships remain preserved. Internal source markers are removed from exported HTML.
- Tables, lists/numbering, fields, hyperlinks, revisions, drawings, comments markers in the body, formatting changes, added/removed/reordered paragraphs and unsupported text remain outside this path. These changes must not be guessed or silently flattened.
- Old .bdesk projects without source markers/layout baseline remain eligible for unchanged original-package export, but edited exports continue through the existing warning and explicit conversion fallback.
- Add and validate real open → edit → save → reopen fixtures using representative Word files. Verify comments, revisions, headers/footers, numbering, sections, styles, media, relationships and unknown package parts remain intact where the text-only path applies.
- Visual implementation remains incomplete. Capture genuine Pages runtime states for Home, Insert, Design, Layout, References, Review, View/Dark and File/start, then compare hierarchy, spacing, grouping, page canvas, navigation and Quick Access behaviour against the supplied references. Do not copy WordCraft screenshots or assets.

The reference set includes all nine supplied Craft Wiki WordCraft guides, [WordCraft upstream](https://github.com/storytold/wordcraft), [ArtCraft WordCraft product page](https://getartcraft.com/apps/wordcraft), and the Microsoft Word desktop/support sources listed above.


## Familiar desktop workspace — specification opened 5 December 2026

The next product-facing milestone is tracked in [issue #183](https://github.com/conz20/Brightdesk-Pages/issues/183). Its detailed interaction and layout specification is [PAGES_WORD_STYLE_WORKSPACE_SPEC.md](PAGES_WORD_STYLE_WORKSPACE_SPEC.md).

The target is a recognisable desktop word-processing workflow: File/backstage, Quick Access Toolbar, grouped and keyboard-accessible ribbon, local command search, page-oriented document canvas, navigation/ruler and persistent status/zoom bar. Use Microsoft Word as the primary workflow benchmark and WordCraft as a supporting interaction/engineering reference. Keep all Brightdesk branding, assets, code and visual details original.

The current main source already has a basic Home/Insert/Design/Layout/References/Review/View tab strip, grouped toolbar, document title/local-save bar, navigation/Find & Replace pane, centimetre ruler and zoom controls. File/backstage, Quick Access Toolbar, persistent status bar, local command search and complete ribbon keyboard/collapse behaviour are not yet evidenced as implemented. The new specification separates target design from current implementation; it does not claim these gaps are already closed.

Existing PRs #42/#43 (older design-contract alignment) and #62 (real Electron screenshot capture) require current-head and runner-policy review before reuse. Do not merge stale branches blindly or make a private self-hosted Mac runner a required dependency.

## Complete Word desktop scope and integration blueprint — 7 December 2026

The research and requirements handover has been expanded. Use these as the joined-up source of truth rather than maintaining separate, incomplete lists of UI, feature, print and dictation requirements:

- [Complete Pages product experience and interface blueprint](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md) — all ribbon tabs/groups, QAT, backstage, task panes, contextual tabs, document canvas, status bar, local workflows, suite integrations and accessibility.
- [Pages feature completeness catalogue](PAGES_FEATURE_COMPLETENESS_CATALOG.md) — the complete target feature register with priorities, current evidence and acceptance expectations.
- [Pages print and output specification](PAGES_PRINT_AND_OUTPUT_SPEC.md) — native printer workflow, preview, settings, markup, PDF, platform behaviour and acceptance.
- [Microsoft Word desktop research, 7 December 2026](research/MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md) — official Microsoft feature comparison and support references translated into Brightdesk decisions.
- [Customer Help and onboarding plan](PAGES_USER_HELP_CONTENT_PLAN.md) — offline, plain-language guidance for every released workflow, with accurate screenshots and support topics.
- [Word-style workspace shell specification](PAGES_WORD_STYLE_WORKSPACE_SPEC.md) — first implementation slice for the familiar desktop shell.
- [WordCraft upstream snapshot and continuation](WORDCRAFT_UPSTREAM_SNAPSHOT_2026-12-07.md) — latest release, open work and current Pages branch handover.

### Scope additions confirmed by the Microsoft desktop comparison

The target Pages feature set is not limited to the current Home/Insert/Design/Layout/References/Review/View tab strip. It includes:
- Full File backstage, start page, local templates, recent local files, document information and recovery.
- Customisable Quick Access Toolbar and ribbon, stable command IDs, access keys, keyboard navigation, command search and contextual object tabs.
- Draw/ink and object editing, with device-specific pressure support only where verified.
- Mailings for local-source mail merge, letters, envelopes, labels, directories and personalised email merge through the shared Brightdesk Email Delivery Service.
- Accessibility Checker for document content, separate from application UI accessibility.
- Print Layout, Read, Web, Draft, Outline, Focus and immersive reading modes.
- Full Reviews: comments/replies, Track Changes, reviewing pane, accept/reject, compare documents and print-markup choices.
- References: footnotes/endnotes, citations, bibliography, captions, cross-references, table of figures and index.
- Section-aware layout, page numbering, headers/footers and true paragraph/table pagination.
- Dictation and audio transcription as separate local workflows; Read Aloud remains separate again.
- Complete printing/preview, printer properties, page ranges, duplex, pages per sheet, copies/collation, markup and error/cancel handling.
- Safe content controls and reusable building blocks; never execute VBA, ActiveX or arbitrary embedded scripts.
- Local integrations with Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace through versioned local contracts.

### Product boundaries

Microsoft's Dictate documentation describes a signed-in Microsoft 365 workflow that requires a reliable internet connection and sends speech utterances to Microsoft for text results. Brightdesk must not copy that service model. The Pages requirement is an offline local recogniser, explicit microphone permission, local model installation, transcript preview and undoable insertion. Australian English remains unverified until an authorised en-AU test subset produces measured results and the packaged app passes on Windows, macOS and Linux.

Cloud storage, co-authoring, share links, Microsoft 365 product/service integration, Microsoft Office Add-ins, Copilot/hosted AI, telemetry, accounts, subscriptions, PDF-to-editable conversion and macro/ActiveX execution remain excluded. Provider-neutral email delivery through a user-connected existing email sender is allowed as a shared Brightdesk capability; it is not an Outlook application integration, Brightdesk mailbox or Microsoft 365 dependency. PDF output is supported.

### Evidence and implementation rule

The new catalogue includes a capability even when it is missing from main. Do not display unfinished commands as active. For every feature, record specification, main-branch implementation, exact-head automated tests, real Electron visual review, native platform acceptance and format interoperability as separate states. A test result applies only to the tested commit. All new/rebased commits require fresh checks.


## Live upstream and Pages implementation refresh — 7 December 2026

The current WordCraft upstream and release state is recorded in the [dated live assessment](WORDCRAFT_UPSTREAM_SNAPSHOT_2026-12-07.md). Use that snapshot as the authoritative source for the 7 December release/main SHAs, generated command checklist, older readiness estimate, open issue reports and exact scope of what is not yet independently verified. In particular, do not treat command registration coverage as feature parity, and do not treat the 28 November readiness report as a fresh measurement of the 7 December build.

The Pages product direction remains Microsoft Word desktop first. The new Microsoft reference and feature register add more detailed requirements for ribbon/keyboard customisation, local reusable content, AutoCorrect/AutoFormat, offline-only translation, native print workflows and local Suite object integration. The user journeys and transport boundary for the nine other Brightdesk products are defined in [PAGES_SUITE_INTEGRATION_CONTRACTS.md](PAGES_SUITE_INTEGRATION_CONTRACTS.md). The shared provider-neutral email contract, common Email compose/preview UI and trusted local delivery runtime are separately specified in [PAGES_EMAIL_INTEGRATION_AND_MAIL_MERGE_SPEC.md](PAGES_EMAIL_INTEGRATION_AND_MAIL_MERGE_SPEC.md); they are not runtime dependencies already present.

Focused follow-ups under [umbrella issue #200](https://github.com/conz20/Brightdesk-Pages/issues/200): [#211 ribbon/keyboard customisation](https://github.com/conz20/Brightdesk-Pages/issues/211), [#212 reusable content/AutoCorrect](https://github.com/conz20/Brightdesk-Pages/issues/212), [#213 offline translation research](https://github.com/conz20/Brightdesk-Pages/issues/213) and [#214 shared local integration contract](https://github.com/conz20/Brightdesk-Pages/issues/214).

The current code branches must be read separately from the main baseline. PR #184 is the full Word-first documentation/research branch; #185–#190 are the shell and ribbon work; #201–#207 and #210 are the canonical custom Styles/pagination stack; #209 is now an incremental Start/Recent and Print Backstage continuation of #207. All remain unmerged at the time of this refresh. Recheck the exact head and native acceptance gates before any future merge.


## Current continuation status — 8 December 2026

**Direction confirmed:** Microsoft Word desktop is the primary customer-facing reference. WordCraft remains a supporting technical and feature reference; do not put a WordCraft editor beside Word or let its interaction patterns override the Word-first experience. Brightdesk Pages must be its own original, local-first desktop application.

### Current combined Word-style feature branch

The active combined feature branch is [PR #220](https://github.com/conz20/Brightdesk-Pages/pull/220), head `8af12de3cd93f12a10ad63c99e2a0f50e0515011`. It is based on the custom paragraph Styles stack and carries the earlier Quick Access, File Backstage, Home ribbon, local command search, status bar, Styles pane and custom-style work. [Integration PR #230](https://github.com/conz20/Brightdesk-Pages/pull/230) merged the printer-capability provider branch into this feature branch.

The combined branch now includes:
- Word-first shell, Quick Access and grouped ribbon work.
- File/Start/Recent and Print Backstage.
- Local command search, status bar and Styles pane.
- Custom paragraph and character Styles.
- Capability-aware direct-print gating.
- Linux IPP, Windows System.Printing and macOS CUPS capability providers.

Exact combined-head CI passed **686 tests, 684 passed, 0 failed, 2 skipped**. Windows System.Printing validation and the macOS CUPS helper build/self-test passed; README freshness and archive validation passed. The feature branch remains draft and is **not merged into main**. Physical printer, packaged installer, visual and accessibility acceptance remain separate gates. PR #229 was closed as superseded after its code was integrated through #230; PR #231 was validation-only and has been closed after its checks passed.

### Current microphone and dictation foundation

The older microphone policy branch was behind and diverged from current main. Its permission work and the missing `PRODUCT_SLUGS` startup import were carried onto current main in [PR #233](https://github.com/conz20/Brightdesk-Pages/pull/233), exact head `70b80f8e69e069900d97adda4a3453cbee6cf625`.

PR #233 passed **539 tests, 537 passed, 0 failed, 2 skipped**, dependency lockfile verification, README freshness and archive validation. It provides default-deny audio permission, explicit user-gesture arming for 10 seconds, main-frame/local-file/audio-only checks, disarming and a macOS microphone purpose string. It does **not** capture audio, run a recogniser or provide working dictation.

The offline engine research remains separate: sherpa-onnx is the primary local streaming ASR proof-of-concept candidate; sherpa-ncnn is a comparator, not a second default engine. en-AU is the first quality baseline. No model weights, recogniser runtime or language packs are shipped yet.

### Remaining integration and product acceptance

- The Suite launch contract specifies that clicking Pages opens/focuses its own top-level application window/process. The Suite-side launcher and end-to-end handoff are not yet verified.
- The nine other Brightdesk product integration journeys are specified in [PAGES_SUITE_INTEGRATION_CONTRACTS.md](PAGES_SUITE_INTEGRATION_CONTRACTS.md), but the shared local transport and product adapters are not implemented. The Common-Libs capability broker decision remains open under [issue #214](https://github.com/conz20/Brightdesk-Pages/issues/214).
- The full Word feature catalogue is a target register, not a statement that every command is implemented. Remaining work includes complete DOCX/OOXML fidelity, true section-aware pagination, footnotes/endnotes, citations, mail merge, tracked changes, comments, compare, full template workflows, AutoCorrect/AutoFormat, offline translation, real dictation and full print-setting/preview parity.
- Native physical printer tests, real microphone device tests, installer install/upgrade/uninstall checks, and live Electron visual/accessibility reviews remain separate acceptance gates.
- No main merge, installer release or customer-facing availability claim is made by these open draft feature branches.

## Live upstream recheck — 8 December 2026

The latest upstream status is appended to [the WordCraft upstream snapshot](WORDCRAFT_UPSTREAM_SNAPSHOT_2026-12-07.md#11-live-upstream-refresh--8-december-2026-1307-australiasydney). The current upstream `main` is `244df003a1b7eda613cf47f4bfdcc3bcf9b7bbae`; stable v0.20.2 remains the latest non-prerelease release, but its target and current `main` are now 92 commits ahead / 12 behind and diverged. WordCraft still explicitly labels itself alpha. Its older 28 November parity report and the README's command/readiness estimates are not current independent compatibility measurements.

The old craft-ui tracker #8993 closed on 8 December after its outstanding items were transferred to #8994 and #10029. Both newer trackers remain open; #10029's reported QA is Linux/Wayland-specific. Pages should use these reports as targeted regression-test ideas, not copy the upstream implementation or assume all reports reproduce on every platform.

**Brightdesk status is unchanged by this research refresh:** the Microsoft Word-first UX/feature blueprint and shared Email design are specifications; the email delivery runtime is not implemented; the microphone permission groundwork is not dictation; and the Word-style/printing feature stack remains under review with visual, accessibility, real-printer and packaged-platform gates outstanding. The new research note is documentation-only and does not move product features onto `main`.
