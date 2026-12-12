# Brightdesk Pages — feature completeness catalogue and acceptance register

**Assessment date:** 7 December 2026  
**Primary benchmark:** Microsoft Word desktop  
**Supporting reference:** WordCraft v0.20.2 (upstream still labels itself alpha)  
**Authority:** This is the exhaustive user-facing scope register for Brightdesk Pages. The UI blueprint defines how it is surfaced; the [customer Help and onboarding plan](PAGES_USER_HELP_CONTENT_PLAN.md) defines released-user guidance; the parity matrix records engineering gaps; individual issues and pull requests carry implementation work.

## How to read this register

All capabilities in this catalogue are part of the intended Pages product scope unless explicitly marked as an exclusion. Priority labels control delivery order, not whether a requirement is forgotten.

- **P0 — foundational:** required for a dependable everyday editor and safe file handling.
- **P1 — expected desktop workflow:** expected features for normal professional document work.
- **P2 — advanced document workflow:** broader Word desktop capabilities, advanced review, automation-safe features and interoperability.
- **P3 — specialist or optional integration:** useful specialised capabilities which must not compromise local-first operation or core product reliability.

Evidence labels:
- **On main:** the inspected Pages main branch has an implementation, with the limitations recorded.
- **Open PR:** code exists only in an unmerged pull request.
- **Research only:** a decision or evaluation exists, but no product implementation exists.
- **Missing / unverified:** not established as implemented. It remains a requirement.
- **Excluded:** intentionally outside Brightdesk scope, with the reason recorded.

No row becomes “complete” based only on its appearance in a mock-up or a passing static test.

## 1. File, document lifecycle and start page

| Capability | Priority | Current evidence | Required acceptance |
|---|---:|---|---|
| New blank document | P0 | On main | New document has correct defaults, unique local identity and safe initial save flow |
| New from built-in templates | P1 | Missing / unverified | Original Brightdesk letter, report, résumé, memo, agenda, newsletter and academic layouts; template preview; template updates never overwrite user files |
| User-created local templates | P1 | Missing / unverified | Save a document as a template, browse local templates and start a copy without changing the source |
| Recent documents | P0 | Open draft PR #283; exact-head validation passed (644 tests, 642 passed, 0 failed, 2 skipped) | Local-only list, open/pin/remove/clear, missing-file handling, bounded history and no full paths exposed to the renderer; packaged OS acceptance remains pending |
| File backstage | P0 | Open draft PR #283; exact-head validation passed | Start, New, Open, Save, Save project as, Export, PDF and Print routes; File Options and dedicated Help routes remain outstanding |
| Open local file | P0 | Open draft PR #283; exact-head validation passed | Pages-only DOCX/TXT/Markdown/HTML/BDESK picker and OS-open request path, format and content validation, safe Pages project filtering and replacement confirmation; native packaged acceptance remains pending |
| OS file associations and Open With | P1 | Open draft PR #283; exact-head automated tests passed, native acceptance outstanding — tracked in [#218](https://github.com/conz20/Brightdesk-Pages/issues/218) | Register only supported Pages formats; user-controlled default-app choice; cold/warm launch routing; validate file path and format; preserve unsaved work; per-user Windows Open With, macOS Alternate handler, Linux DEB MIME metadata and optional AppImage integration; verify installer and uninstall behaviour on native OSes |
| Save and Save As | P0 | On main / partial | Atomic write, correct extension, overwrite warning, destination selection and failure recovery |
| Brightdesk project save/open | P0 | On main / partial; standalone Pages filtering in open draft PR #283 | Versioned project container, validated members, migration and missing-linked-file handling; standalone Pages opens only the Pages document and rejects projects without one |
| Autosave / recovery | P0 | On main: active document recovery only | Debounced local recovery, multi-document snapshots, crash/relaunch, restore/discard, disk-full and corrupt-recovery tests |
| Local Version History | P1 | Missing / unverified | User-created checkpoints and bounded local snapshots, compare, preview, restore-as-new-copy, retention limits and clear/delete controls; separate from crash recovery; no cloud or sync |
| Document properties | P1 | Missing / partial | Title, subject, author attribution, keywords and file metadata; no sign-in or account profile |
| Document Inspector | P1 | Missing / unverified | Inspect a protected copy for comments, tracked revisions, author/properties, hidden text, headers/footers, watermarks, invisible objects, custom XML, external links and embedded content; review findings before selective removal; never claim exhaustive scanning |
| Local recent/pinned locations | P1 | Missing / unverified | Clearly local, user-clearable, no network paths inserted automatically |
| File compatibility report | P0 | Partial | Identify editable, preserved opaque, converted, unsupported and risky content before changes |
| Import from Markdown | P1 | Open draft PR #283; exact-head validation passed | Convert headings 1–3, emphasis, ordered/unordered lists, blockquotes, horizontal rules and simple tables; raw HTML stays inert; links/images/code formatting are retained as text or alternative text with warnings |
| Export to DOCX | P0 | On main, narrow copy-on-write plus conversion fallback | Supported edits reopen in Word and Pages; unsupported edits show cancel-first loss warning |
| Export to ODT | P2 | Partial / converter-dependent | Semantic structure and supported formatting tested through round-trip fixtures |
| Export to RTF | P2 | Partial / converter-dependent | Defined feature-support matrix and no silent data loss |
| Export to HTML | P1 | Partial / converter-dependent | Semantic, safe HTML, assets handled locally, no external resource fetch |
| Export to Markdown | P1 | Missing / unverified | Headings, lists, links, code, tables and image policy defined |
| Export to plain text | P1 | Missing / unverified | Unicode-safe output, no unexpected formatting remnants |
| Export to LaTeX | P3 | Research / unverified | Documented supported structures and clear loss report |
| Export to PDF | P0 | Partial / native validation needed | True paginated output, embedded/subset fonts where licensed, selectable text, links/bookmarks where supported |
| PDF open-to-edit conversion | Excluded | Excluded by Brightdesk policy | Do not provide PDF-to-DOCX or PDF-to-editable Pages conversion |
| Print to PDF | P0 | On main / partial; current Print Backstage draft #284 passed exact-head automated validation | Offline PDF output uses the existing print/export pipeline; not an input conversion feature. Printer-specific physical layout, font and output validation remain outstanding |
| Document close and multiple windows | P1 | Partial / needs runtime acceptance | Unsaved-changes guard, switch windows, close/reopen, separate selections and recovery per document |
| Read-only mode | P1 | Missing / unverified | Clearly identify read-only source; no accidental edit |
| Document compare and combine | P2 | Missing | Compare two local documents in a new comparison document, or combine revisions into a new document with tracked changes; keep both original files unchanged |

## 2. Desktop shell, navigation and command system

| Capability | Priority | Current evidence | Required acceptance |
|---|---:|---|---|
| Native title/window area | P0 | On main / partial | Document name, unsaved state, native OS controls and window resizing/maximising |
| Standalone launch and Suite entry | P0 | Pages has a dedicated product identity/package; Suite-to-Pages launch is not verified in this Pages repository | Launch Pages directly without Suite; selecting Pages in Suite starts or focuses the separate Pages application/window; never embed the Pages UI; handle already-running, unavailable and launch-failure states; test Windows/macOS/Linux; no Suite runtime dependency |
| Quick Access Toolbar | P0 | Open PR #185; not on main | Default Save/Undo/Redo, customizable local commands, reset and accessible keyboard operation |
| Ribbon tabs and groups | P0 | Partial on main | All supported tabs and groups follow the product experience blueprint |
| Developer tab and safe authoring tools | P2 | Missing / unverified | Local content controls, form design, document-property fields, field/code inspection and supported XML metadata tools; no VBA, macros, ActiveX, add-ins, scripts or arbitrary code execution |
| Ribbon collapse/expand | P0 | Open PR #185 onward; not on main | Ctrl+F1, button state, remembered preference and no hidden-only command access |
| Keyboard ribbon navigation | P0 | Open PR #185; not on main | Tab, Shift+Tab, arrow keys, Home/End, access-key hints, Enter/Space, Escape and screen-reader states |
| Ribbon customisation | P2 | Missing / unverified — tracked in [#211](https://github.com/conz20/Brightdesk-Pages/issues/211) | File > Options editor with available-command search and current ribbon tree; create/rename/reorder/remove custom tabs and groups; add/remove supported command IDs; hide/show supported default tabs while keeping File available; live preview, Apply/Cancel, local versioned persistence, validated export/import, reset-to-defaults; no scripts, macros, add-ins or inert commands |
| Local command search | P1 | Open PR #188; not on main | Search command labels/synonyms/help locally, filter disabled actions, execute same command handlers |
| Contextual tabs | P1 | Missing / unverified | Table/image/shape/chart/header/equation selection displays only relevant working commands |
| Navigation pane | P0 | On main / partial | Headings, pages, Find, Replace, bookmarks and focus-preserving navigation |
| Styles pane | P1 | Open PR #190; not on main | Search, preview, current-style recognition and safe apply without losing editor selection; real Electron and accessibility checks remain open |
| Custom paragraph Styles manager | P1 | Open PRs #201/#202/#207; not on main | Local create/edit/delete/apply for up to 20 paragraph styles, bounded properties, inheritance, create-from-selection, optional paragraph background and local recovery; DOCX mapping/round-trip remains open |
| Custom character Styles manager | P1 | Included in open draft PR #220 (which carries the earlier #210 implementation); not on main | Create/edit/delete/apply local character styles to selected text; bounded font, size, text colour, highlight, bold/italic/underline; local document/recovery persistence and cancel-first DOCX warning; DOCX style mapping/round-trip remains open |
| Selection pane | P2 | Missing / unverified | Order, rename, show/hide, select and group supported objects |
| Context menus | P1 | Missing / partial | Selection-specific actions and keyboard menu parity |
| Status bar | P0 | Open draft PR #283; exact-head validation passed | Caret/visible-page tracking, total pages, live word count and bounded zoom controls; proofing-language and full view-mode indicators and native visual acceptance remain outstanding |
| Multiple task panes | P1 | Missing / unverified | Independently open/close/resize and preserve focus and document state |
| Keyboard shortcuts | P0 | Partial / needs catalogue | Standard common shortcuts, platform-specific mapping, conflict audit and user-visible reference |
| Custom keyboard shortcuts | P2 | Missing / unverified — tracked in [#211](https://github.com/conz20/Brightdesk-Pages/issues/211) | Search/browse the command registry; show current assignments; press/assign/remove keys; detect and explain command, OS and platform conflicts; protect essential defaults; support Windows/macOS/Linux mappings and international layouts/IMEs; reset one/all; validated local export/import; keyboard and screen-reader acceptance |
| Tooltips and command help | P0 | Partial | Label, concise purpose, shortcut, disabled reason and accessible announcement |
| Undo/Redo command registry | P0 | On main / partial | All editor mutations form safe transactions; undo restores selection and document state |
| Command diagnostics | P2 | Missing / unverified | Optional local diagnostics only, no telemetry or source/document content upload |

## 3. Writing, editing and text formatting

| Capability | Priority | Current evidence | Required acceptance |
|---|---:|---|---|
| Rich text editor | P0 | On main | Stable insertion, deletion, selection, IME, Unicode and undo |
| Cut/Copy/Paste | P0 | Partial | Text and supported object formats, paste options and safe clipboard boundaries |
| Paste Special | P1 | Missing / unverified | Choose text/plain, formatted text and supported object forms; preview where ambiguity exists |
| Drag/drop text | P1 | Missing / unverified | Move/copy selection predictably with undo and keyboard alternative |
| Font family and size | P0 | Open draft PR #283; exact-head validation passed | Finite local font-family choices, bounded point sizes, selected-text formatting and persistence; full installed-font discovery, mixed-script fallback and native review remain pending |
| Bold/italic/underline/strike | P0 | Partial / branch | Selection-safe character formatting |
| Subscript/superscript | P1 | Missing / unverified | Semantic formatting and DOCX round-trip |
| Font colour/highlight | P0 | Open draft PR #283; exact-head validation passed | Accessible colour picker and highlight; CSS allowlist preserves only validated colour values; native visual and selection acceptance remain pending |
| Character spacing/effects | P2 | Missing / unverified | Safe supported effects, kerning and fidelity warnings |
| Change Case/Clear Formatting | P1 | Missing / unverified | Unicode-aware case conversion and explicit selection boundaries |
| Paragraph alignment | P0 | Open draft PR #283; exact-head validation passed | Left, centre, right and justified alignment through the Home ribbon; native visual, undo and DOCX round-trip acceptance remain pending |
| Indents/tabs | P1 | Open draft PR #283; exact-head validation passed for indentation controls | Increase/decrease paragraph indentation; first-line/hanging controls, tab stops and leaders remain outstanding |
| Paragraph spacing/line spacing | P0 | Partial / branch | Before/after, exact/multiple/at-least, presets and style linkage |
| Borders/shading | P1 | Partial / unverified | Paragraph/cell borders, shading and supported DOCX mapping |
| Formatting marks | P1 | Missing / unverified | Show/hide spaces, tabs, paragraph marks, breaks and section markers |
| AutoCorrect and AutoFormat as You Type | P2 | Missing / unverified — tracked in [#212](https://github.com/conz20/Brightdesk-Pages/issues/212) | Separate local toggles for text replacements, smart quotes, fractions/ordinals, automatic bullets/numbering and tested formatting rules; add/edit/remove personal replacements; show the rule responsible; immediate Undo; no unexpected renumbering; fully undo-safe local transactions and restore defaults |
| Smart lists | P1 | Partial / unverified | Automatic list entry, Tab demotion, continuation/restart and no unexpected renumbering |
| Format Painter | P1 | Open PRs #204/#205; not on main | Paragraph and selected-text formatting modes with bounded font/size/colour/highlight/bold/italic/underline capture; repeat operation, keyboard/undo and native acceptance remain open |
| Find/Replace | P0 | On main | Case, whole-word, selection/document, next/previous, Replace and Replace All with correct Unicode mapping |
| Regex Find | P2 | Missing / unverified | Explicit opt-in and safe bounded matching |
| Word count | P0 | On main / partial | Accurate live count plus document/selection/footnote/table inclusion rules |
| Clipboard pane | P2 | Missing / unverified | Local-session-only history with preview/clear and sensitive content policy |
| Thesaurus | P2 | Missing / unverified | Local word lookup where licensed language data exists |
| Editor/grammar suggestions | P2 | Missing / unverified | Local-only engine/resource, language-specific evidence and explicit enable/disable |
| Hyphenation | P2 | Missing / partial | Local language dictionaries, user override and print-layout accuracy |
| Offline translation — selection and full document | P3 | Missing / unverified — research tracked in [#213](https://github.com/conz20/Brightdesk-Pages/issues/213) | Review > Language; approved local translation packs only; explicit source/target language; selection preview with insert-copy or confirmed replace; full-document translation creates a separate copy by default; preserve structure/formatting where supported; list untranslated/unsupported content; independent licence, quality and locale acceptance; no hosted service, network fallback or document upload |

## 4. Styles, themes and reusable content

- Normal, No Spacing, Title, Subtitle, Heading 1–9, Quote, Caption, List Paragraph and other standard paragraph styles.
- Character styles and linked styles. Basic local character-style create/edit/delete/apply for selected text is included in draft PR #220 (not on main); linked styles and full DOCX style mapping/round-trip remain outstanding.
- Create, modify, rename, delete and duplicate custom styles.
- Based-on inheritance, next-paragraph style, outline level, keep-with-next and style separators where supported.
- Live style previews and current-style recognition.
- Update a style from selected text and reapply style across document.
- Style Inspector and reveal-formatting view.
- Brightdesk document themes, font sets, colour sets and style sets.
- User-created local templates and reusable building blocks.
- Cover pages, headers/footers, page layouts, Quick Parts-like fields and document property insertion.
- Safe migration of style IDs and dependencies in DOCX.
- Template previews must be original Brightdesk artwork. No online template gallery.

**Acceptance:** create a local template and style, apply it to a new document, save, close, reopen, export to DOCX and verify supported style definitions.

## 5. Lists, tables, objects and illustrations

### Lists
- Bulleted, numbered and multilevel lists.
- Custom bullet glyphs and number formats.
- Continue, restart, set numbering value, promote/demote, indent and list templates.
- Lists inside tables and around page/section breaks.
- Correct numbering when preceding items are inserted, deleted, moved or tracked.

### Tables
- Insert by grid and dialog; draw table where supported.
- Select cells/rows/columns/table; add/delete/merge/split.
- Resize rows/columns; distribute; alignment; cell margins and text direction.
- Table styles, banded rows, header row, first/last column and total row options where applicable.
- Repeat header rows on every page; row splitting and keep-together.
- Sort; text-to-table/table-to-text.
- Basic formula fields and recalculation only with a tested local formula model.
- Accessible header associations and reading order.
- Table Design and Table Layout contextual tabs.

### Pictures and illustrations
- Insert local pictures, screenshots, supported vector formats and original icons.
- Inline and floating image placement; anchors; position; wrap modes; crop; resize; rotate; transparency and border.
- Alt text, decorative image declaration and accessibility review.
- Picture compression only with preview and never destructive to original file unless confirmed.
- Shapes, lines, arrows, callouts, text boxes, grouping, z-order, align/distribute and rotation.
- Diagram/SmartArt-like objects with original Brightdesk visual language.
- Editable WordArt-like text effects with original Brightdesk presets, text fill/outline/effects, rotation and accessibility-safe fallbacks; preserve unsupported effects opaquely where safe.
- Equation editor for inline/display mathematics with editable equation structures, keyboard input and safe DOCX/MathML/OMML round-trip fixtures.
- Symbol and special-character picker with Unicode search, recently used items, font/script awareness and safe insertion at the current caret.
- Editable charts with embedded local data or linked Sheets range where supported.
- Screenshots/screen clippings only through an explicit OS/API action; do not silently capture desktop content.
- Unsupported or uneditable objects are preserved opaquely when safe and shown with an honest warning.

### Embedded and linked content
- Embedded file and object with size/type limits.
- Linked local object with source path, last-updated time, update/relink/break-link controls.
- No auto-update from network locations.
- Object activation must be sandboxed; arbitrary embedded code is never executed.
- Brightdesk Sheets/Decks/Lists/Database links use documented local schemas and versioned contracts.

## 6. Page layout and pagination

- Paper size presets and custom dimensions.
- Portrait/landscape, margins, gutter and mirrored margins.
- Columns, column breaks and section breaks: next page, continuous, odd page and even page.
- Section-level orientation, paper size, margins, headers/footers, page numbering and columns.
- Page breaks and keep-with-next/keep-lines-together.
- Widow/orphan control, line numbering, hyphenation and paragraph pagination rules.
- Vertical alignment, page borders, background colour and watermarks.
- Page number formats, section restart/continue and first/even/odd header-footer variants.
- Headers and footers linked/unlinked to previous sections.
- Footnotes/endnotes with section/end-of-document placement and numbering.
- Page thumbnails and outline update after pagination.
- Print layout and print-preview output must use the same layout engine.

**Acceptance:** test long paragraphs, multiple pages, tables spanning pages, section changes, mixed orientation and numbered front matter; compare output against legally usable Word-produced fixtures.

## 7. References and long-document tools

- Automatic/manual table of contents with heading levels, leaders and page numbers.
- Update selected field or all fields; warn before field updates that can alter the document.
- Footnotes and endnotes.
- Source manager for books, articles, websites and other references.
- Citation styles including common APA, MLA, Chicago and IEEE variants, subject to licensing of style data.
- Insert citations and generate bibliography.
- Captions, labels, table of figures and list of tables.
- Cross-references to headings, figures, tables, bookmarks and numbered items.
- Index entries, subentries, see/see-also and generated index.
- Table of authorities only if the legal-reference workflow is sufficiently complete.
- Bookmarks, hyperlinks, internal document links and link status.
- Fields and document properties; unknown fields must be preserved or warned about.

**Acceptance:** save/reopen, update fields, export, and verify field codes/results with supported Word fixtures.

## 8. Mailings and local batch generation

- Mailings tab with Start Mail Merge, Select Recipients, Edit Recipient List, Highlight Merge Fields, Address Block, Greeting Line, Insert Merge Field, Rules, Match Fields, Preview Results and Finish & Merge.
- Local sources: CSV, supported XLSX ranges, Brightdesk Lists and Brightdesk Database.
- Preview records before merge; sort/filter, choose record range, remove duplicates and validate missing fields.
- Number/date/currency formatting and leading-zero preservation.
- Personalized letters, directories/catalogues, envelopes and mailing labels.
- Generate an editable merged document or print the result.
- Print sample envelopes/labels before large batches.
- Do not send email, connect to Outlook or upload mailing lists.
- Retain a local link to the source data only when the user chooses to save the merge connection; missing sources are clearly reported.

## 9. Review, proofreading, accessibility and document protection

### Review
- Add/edit/reply/resolve/reopen/delete comments.
- Anchored comment ranges and stable relationships to document content.
- Track insertions/deletions and supported formatting revisions.
- Display options: all markup, simple markup, no markup and original.
- Previous/next change, accept/reject selected, accept/reject all shown/all, stop tracking.
- Reviewing pane summarises remaining comments/revisions and supports navigation.
- Compare two local files and display insertions/deletions in a new comparison document; keep both originals unchanged.
- Combine two revisions into a new document with tracked changes; retain both source documents unchanged.
- Document Inspector scans a protected copy for hidden/personal data and reports which items can be inspected, safely removed or only reported. The user must review findings and explicitly approve removal per category.
- Optional document restrictions only after a dedicated threat model; no account-based permissions.

### Proofing
- Local spelling, grammar where supported, dictionary, thesaurus and proofing-language assignment.
- Australian English as first target; separate UI locale and document proofing locale.
- Mixed-language runs, personal dictionary, ignore once/always, suggestions and language pack status.
- Word count, readability signals only where accurately defined.

### Accessibility
- Accessibility checker with issue list, severity, target object and “fix”/“learn more” options.
- Heading structure, alt text, table headers, hyperlink text, document language, reading order and colour/contrast review.
- Do not automatically modify user content without preview and undo.
- Check document accessibility independently from application UI accessibility.

### Protection boundary
- Content controls and form fields may be provided for structured local documents.
- Never run macros, embedded scripts, ActiveX or executable objects.
- Password/encryption and editing restrictions require a separately approved file-security design and must not create product accounts or server authentication.
- Unknown protected content should be preserved where safe and reported.

## 10. Voice, reading and accessibility assistance

### Live dictation
- Offline model selection and installation through the approved local Brightdesk resource catalogue.
- Microphone permission and active device selection.
- Clear Listening/Paused/Processing/Stopped states.
- Partial results preview; final segment insertion at saved caret as one undo transaction.
- Language, punctuation and optional safe editing commands.
- Pause/resume/stop/cancel and device-loss recovery.
- No raw audio storage by default, no network inference, no remote fallback.
- Support multiple independently installed language packs and regional variants; do not hard-code English as the only language.
- Keep dictation language, document proofing language and application UI language as separate settings.
- Provide explicit language selection and optional local language detection only when the selected model supports it.
- Show the model's verified language/locale coverage, version, size, licence and limitations before installation.
- Support Unicode scripts and right-to-left insertion, caret movement and punctuation without damaging mixed-direction paragraphs.
- Support mixed-language/code-switch recognition only when a specific model combination passes tests; otherwise explain the limitation.
- Never silently fall back to another language or automatically download/switch a model.

### File transcription
- Separate local workflow for user-selected audio.
- File type/size/duration validation, progress/cancel, transcript edit and local export.
- No assumed speaker identity. Any speaker labels require separate evaluation and consent.

### Read Aloud and reading mode
- Local OS voices, pause/resume/stop, reading selection/current page/document and language matching.
- Focus/immersive reading, adjustable column, font size, page colour and line spacing.
- Do not depend on online voice or cloud text analysis.

## 11. Print and output

The full File > Print and export contract is in [PAGES_PRINT_AND_OUTPUT_SPEC.md](PAGES_PRINT_AND_OUTPUT_SPEC.md). Required capabilities include:
- Accurate multi-page preview and page navigation.
- Printer selection and native driver properties.
- Copies, collate, page range, current/selection pages, odd/even and reverse order where supported.
- Paper size, orientation, scaling, margins, duplex, pages per sheet and colour options.
- Print markup/comments on/off, independent of on-screen markup visibility.
- Print job status, cancellation, error messages and return to editor.
- PDF export with the same page layout as print output.
- Native acceptance across Windows, macOS and Linux.

## 12. Brightdesk Suite integrations

| Source product | Pages workflow |
|---|---|
| Sheets | Embed or link tables/charts/ranges, refresh/relink/break links and preserve data source metadata |
| Decks | Insert a slide snapshot or supported embedded object with clear edit boundary |
| Notes | Insert selected local note content and source links |
| Database | Local table/query mail-merge sources and selected record tables |
| Forms | Fillable content controls and supported local form-definition interchange |
| Lists | Filtered mail-merge source and formatted selected records |
| Planner | Insert local task/plan summary or source link |
| To Do | Insert local task-list summary or source link |
| Workspace | Insert supported page/block content or open local source page |

No product integration may introduce cloud sync, online collaboration, customer uploads or a new product. Missing or unsupported source products must be handled as optional integrations, not hard runtime dependencies.

The Pages-specific logical contract, user journeys, product-by-product representations, local-link lifecycle, security model and completion evidence are specified in [PAGES_SUITE_INTEGRATION_CONTRACTS.md](PAGES_SUITE_INTEGRATION_CONTRACTS.md). This document is the design target, not proof of an implemented shared transport or provider.

### Current print implementation and integration boundary — 8 December 2026

- Draft PR #220 combines the initial Start/Recent and Print Backstage work with the local custom character Styles implementation. Its validation bridge recorded 659 tests, 657 passed, 0 failed and 2 skipped.
- Separate PR #226 adds capability-aware direct-print gating (671 tests, 669 passed); PR #227 adds the Linux IPP capability boundary (656 tests, 654 passed); PR #229 adds Windows/macOS native capability providers. The latest PR #229 exact head `216de71044d630920281e289fb7360f0d33bcfe3` passed 677 tests, 675 passed, 0 failed and 2 skipped; its Windows PowerShell and macOS CUPS helper CI checks passed.
- The feature branches have now been combined: [integration PR #230](https://github.com/conz20/Brightdesk-Pages/pull/230) merged the native capability provider branch into the Print Backstage/custom-character-Styles feature branch in PR #220. Combined feature head: `8af12de3cd93f12a10ad63c99e2a0f50e0515011`. [Validation-only PR #231](https://github.com/conz20/Brightdesk-Pages/pull/231) is checking this exact combined tree against `main`; it is not intended to be merged. The full suite passed (686 tests, 684 passed, 0 failed, 2 skipped); Windows System.Printing and macOS CUPS helper validations both passed. README freshness and archive validation passed.
- CI helper probes do not prove compatibility with physical printers. Real Windows/macOS/Linux printer-driver tests, packaged installer checks, settings-aware preview and print-only page overrides remain outstanding. No feature merge into `main` has been made.


### Consolidated Print Backstage implementation — 12 December 2026

- [PR #284](https://github.com/conz20/Brightdesk-Pages/pull/284) carries the File > Print workspace, page-by-page preview navigation, installed-printer enumeration, validated copy/page-range/colour/duplex/pages-per-sheet/collation controls and the visible system print-dialog fallback.
- Exact head: `e888e757dd3bf077fa6b347c0f98a5b4ea9fc1e6`. GitHub-hosted Pages suite: **692 tests, 690 passed, 0 failed, 2 skipped**.
- The Windows PrintCapabilities helper returned its expected schema response on a GitHub-hosted Windows runner. The universal macOS CUPS helper compiled and passed its empty-printer self-test on a GitHub-hosted macOS runner.
- README freshness and Brightdesk archive validation passed. Installer builds and release publishing were skipped by design.
- These checks do not validate a physical printer or packaged installer. Printer-driver interaction on actual Windows/macOS/Linux systems, output fidelity and printer-dependent options remain outstanding. Print-only paper/margin/scaling overrides, tray selection, odd/even/reverse ranges, print markup/comments and preview recomputation for print-only settings are also still open.
- PR #284 remains draft and has not been merged into `main`.
## 13. Explicit exclusions

- Cloud document storage, cloud sync, co-authoring, share links and server-side version history.
- Copilot/hosted AI, online rewrite, hosted grammar, online dictation/transcription and customer-document upload.
- Outlook email/contact sending and external email delivery.
- Microsoft Office Add-ins or online template stores.
- Macro/VBA/ActiveX/script execution.
- PDF-to-editable-document conversion.
- Accounts, subscriptions, trials, billing, product passwords, activation services, ads and telemetry.
- WordCraft/ArtCraft code or assets and Microsoft proprietary code/assets.

## 14. Completion evidence

Every feature must be reported independently as:
- specified;
- implemented on main;
- automated tests passed at an exact commit;
- visually verified in the running Electron app;
- accepted on Windows/macOS/Linux;
- interoperability verified by open/edit/save/reopen where applicable.

Feature count or command catalogue coverage is not a substitute for depth, stability, file fidelity or user acceptance. The target is the complete feature set in this catalogue; implementation status is not upgraded by writing this document.


## 15. Microsoft desktop comparison closure — added 7 December 2026

The Microsoft desktop-versus-web comparison pass has been reconciled against this catalogue. The following capabilities are now explicit acceptance items so they are not lost between the ribbon design, implementation issues and customer Help:

| Capability | Priority | Current evidence | Required acceptance |
|---|---:|---|---|
| Non-printing gridlines and alignment guides | P2 | Missing / unverified | Toggle page/object guides independently of printed borders; no document-content mutation |
| Cover pages and reusable content | P1 | Partial / missing — tracked in [#212](https://github.com/conz20/Brightdesk-Pages/issues/212) | Original Brightdesk cover layouts; local gallery/manager with search, categories, preview, save selected text/graphics, preserve paragraph formatting, insert, edit/rename/replace/delete, document-property fields, local template storage and explicit export/import; no online template gallery |
| Explicit screen clipping / screenshot import | P2 | Missing / unverified | User-triggered OS capture or image import with preview; no silent desktop capture |
| Signature-line object | P2 | Missing / unverified | Printable signature placeholder with accessible label; do not imply certificate-backed digital signing |
| Safe embedded objects | P2 | Partial / unverified | Allow-list bounded formats and sizes; never execute embedded code; preserve/report unsupported objects safely |
| Table-to-text and text-to-table | P1 | Missing / unverified | Preserve content and order, support preview/undo and DOCX round-trip; maintain semantic table headers |
| Refreshable Braille acceptance | P2 | Missing / unverified | Test supported OS screen-reader/Braille combinations with real hardware or documented simulators; semantic labels alone are insufficient evidence |
| Immersive reading workspace | P1 | Partial / unverified | Adjustable text, columns, spacing and page colour without changing document formatting; restore caret/selection |
| Offline translation | P3 | Missing / unverified | Only approved local language resources; otherwise clearly unavailable; no hosted translation or network fallback |
| Password protection / restricted editing | P3 | Excluded pending security design | No weak home-grown encryption; require threat model, interoperable format design, recovery and security review before enabling |
| Macros, VBA, ActiveX and executable controls | Excluded | Excluded by safety boundary | Never execute; inert preservation or inspection only where safe |
| Cloud co-authoring, share links and cloud history | Excluded | Excluded by local-first boundary | Use local compare/combine and local version checkpoints instead |
| Advanced native print settings | P1 | Consolidated draft PR #284; exact-head validation passed (692 tests, 690 passed, 0 failed, 2 skipped; Windows and macOS helper checks passed) | Copies, collation, duplex, pages per sheet and validated page ranges are enabled for direct printing only when the selected OS printer reports support; unknown options route to the system print dialog. Paper/tray/margins/scaling/odd-even/reverse and markup controls remain outstanding |
| Independent print-markup setting | P1 | Missing / unverified | Print comments/revisions independently of editor visibility; printing without markup must not mutate saved revisions |
| Multiple document windows and view state | P1 | Partial / platform validation needed | Independent document identity, selection, save state and recovery per window; accurate page/status values |

The full rationale and source links are in [Microsoft Word desktop reference research](research/MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md), section 8. These additions extend the target scope; they do not imply implementation. Each feature must still pass the completion evidence in section 14.


## 16. Additional Microsoft desktop workflows — added 7 December 2026

The Microsoft feature comparison pass identified additional Insert, Draw, References and form workflows. These are now recorded as separate capabilities with honest status and acceptance requirements.

| Capability | Priority | Current evidence | Required acceptance |
|---|---:|---|---|
| Local audio insertion | P2 | Missing / unverified | User-selected local audio only; bounded file types/size, labelled object, accessible controls and safe save/reopen; no remote media |
| Local video insertion | P2 | Missing / unverified | User-selected local video only; supported codecs documented, poster/alt description, playback and offline tests; print/PDF uses a clear static placeholder |
| Animated GIF insertion | P2 | Missing / unverified | Local file picker, bounded decode and size, reduced-motion handling, predictable static print/PDF output |
| Unicode emoji insertion | P1 | Partial / platform validation needed | Native Unicode text insertion, font fallback and DOCX round-trip across mixed scripts |
| 3D model objects | P3 | Missing / unverified | Only a documented safe format/renderer; no remote assets or executable payloads; preserve unsupported objects safely |
| Ink and stylus tools | P2 | Partial / unverified | Pen, highlighter, eraser, width/colour, touch/stylus input and undo; accessible keyboard alternatives |
| Ink-to-text / ink-to-shape | P3 | Missing / unverified | Optional offline recognition with explicit preview, locale evaluation and no remote fallback |
| Reuse content from local files | P1 | Missing / unverified | Select local source file, preview supported content, insert with verified structure and undo; no cloud file picker |
| Local research/source manager | P2 | Partial / unverified | User-entered/imported local sources, citation records and bibliography; no online Researcher service or hidden browsing |
| Table of Authorities | P3 | Missing / unverified | Mark authorities, categories, jurisdiction-aware formats and regenerate index with round-trip tests |
| Content controls / fillable document fields | P2 | Missing / unverified | Plain/rich text, date, checkbox, dropdown and repeating section where safely supported; keyboard/screen-reader and DOCX tests |
| Comment reactions | P3 | Missing / unverified | Local reaction state, accessible labels and DOCX preservation or explicit export warning |
| Image attachments in comments | P3 | Missing / unverified | Local image attachment with size/type validation, alt text, preview and explicit unsupported-format warning |
| DAISY / accessible publication export | P3 | Research only | Format/library licence, semantic navigation, reading order and assistive-technology acceptance before implementation |

The research rationale and Microsoft source links are in [Microsoft Word desktop reference research](research/MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md), section 9. The P3 items are recorded so they are not forgotten, but they must not delay foundational editing, DOCX fidelity, pagination, accessibility, printing or offline dictation.


## 17. Multilingual offline dictation acceptance

Language support is model-specific and must be demonstrated independently for every language and regional variant. `en-AU` is the first mandatory quality baseline, not the complete product scope. Use a model catalogue that can grow without requiring editor changes each time a language is added.

- Maintain a locale matrix containing BCP 47 locale, display name, script/direction, dialect/region, model identifier/revision, runtime version, model hash, disk size, licence, supported features and validation status.
- Evaluate a first international pilot pool (subject to model support): Simplified Chinese, Japanese, Spanish, French, German, Arabic and Hindi, alongside `en-AU`. This is a test shortlist, not a claim of existing support.
- Test explicit language selection, optional language detection, language switching, code-switching, model-not-installed state and unsupported language behaviour.
- Test Latin, CJK, Arabic and Indic text insertion, mixed-direction paragraphs, combining marks, punctuation, numerals, dates, names and cursor placement.
- Use WER where meaningful and CER or other language-appropriate measures where word segmentation differs; publish per-language results rather than one blended score.
- Show download size, required disk space, model source, licence and removal controls in the local language-resource manager. No automatic model installation.
- Evaluate each approved locale on Windows x64, macOS x64/arm64 and Linux x64 with the actual packaged desktop app.

See the [multilingual sherpa offline dictation review](research/SHERPA_OFFLINE_DICTATION_REVIEW_2026-12-07.md) for engine roles, language-model evidence and proof-of-concept gates.