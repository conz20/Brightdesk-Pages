# Brightdesk Pages — Microsoft Word parity assessment

**Purpose:** Product and engineering requirements for a genuinely capable, Microsoft Word-inspired desktop word processor.  
**Repository:** `conz20/Brightdesk-Pages` only.  
**Primary product reference:** Microsoft Word desktop.  
**Supporting implementation reference:** WordCraft and its public documentation.  
**Status:** Source-based product and engineering assessment, refreshed 7 December 2026; not a feature-completion claim. Main now contains the DOCX copy-on-write text transaction, strict source-paragraph mapper and editor-integrated safe text-only export (PRs #178, #179 and #181). PR #181 exact-head CI passed 530 tests (528 passed, 0 failed, 2 skipped); README freshness and archive checks passed. The overall application still requires substantial Word UI/UX, feature, document-model, visual and native-platform work.

## Feature-by-feature parity matrix

| Area | Word reference behaviour | Pages status from inspected source | Required outcome / acceptance |
|---|---|---|---|
| Start and File experience | Blank document, templates, recent files, Open, Save, Save As, Export, Print and document properties | Partial on the File-backstage branch: File workspace, New/Open/Save/Save project as/Export/PDF/Print and local document details are wired; recent-file list, templates and full document properties are not implemented; exact-head validation outstanding | Verify local action routing, save-before-New protection, print output and focus behaviour; add local recent files and templates only as separate tested work |
| Window and title bar | Document name, save state, window controls and useful quick actions | Partial | Show current document name and truthful saved/unsaved state; keyboard and OS window behaviour must be consistent |
| Quick Access Toolbar | Frequent commands such as Save, Undo and Redo, available without changing ribbon tabs | Implemented on PR #185 branch: local Save, Undo and Redo actions are present; command customisation is not included in this slice | Verify editor-selection preservation and the save/undo/redo workflow in a running Electron build; add customisation only after a stable command registry |
| Ribbon shell | Tabbed commands grouped by task, with contextual tabs | PR #185 adds roving keyboard focus, wrapping arrow navigation, Home/End navigation, a local collapse preference, Ctrl+F1, double-click collapse and an accessible labelled tab panel | Verify screen-reader announcements and keyboard interaction in a running Electron build; add contextual tabs only when corresponding object workflows work |
| Command search | Search commands and help by natural command names | Partial on this branch: Alt+Q opens local command search, filters the supported command catalogue and runs existing actions; keyboard arrows, Enter and Escape are supported | Expand only when a command has a real working action; add richer descriptions, categories and full keyboard/screen-reader acceptance |
| Home editing | Clipboard, font, paragraph, styles, editing, Find and Replace | PR #205 extends the PR #204 one-shot paragraph Format Painter to selected text: safe font, size, text colour, highlight, bold, italic and underline are copied from the source selection's anchor text node to a selected target range. The stack is not on main. | Test selected text across multiple nodes and inline wrappers, reject unsafe formatting, verify caret/focus and undo grouping in Electron; mixed-format source ranges currently use only the starting text style. Add multi-paragraph paragraph-format painting, character styles, richer clipboard, AutoCorrect and full DOCX style round-trip. |
| Insert | Tables, pictures, shapes, charts, links, bookmarks, headers, footers, page numbers, equations and symbols | Partial; simple table and image-related paths exist; broad object workflows not established | Each command must create editable objects with selection, properties, keyboard support, undo/redo and round-trip tests |
| Draw | Pens, pencils, highlighters, ink and annotations | Not found / planned | Decide whether desktop mouse/pen drawing is in scope; support pressure only where hardware/API is available and tested |
| Design | Themes, style sets, colours, fonts, paragraph spacing, watermark, page colour and border | Present on main; partial: three design presets, two watermarks, page colour and border | Complete editable theme/style sets, previews, accessible contrast, customisation and document-level persistence |
| Layout | Margins, paper size, orientation, columns, breaks, indents, spacing, hyphenation and line numbering | PR #203 adds automatic keep-with-next grouping for Heading 1–3 on the existing whole-block page flow; long paragraphs and tables remain unsplit. Not on main yet. | Split long paragraphs and table rows, add repeating table headers, widow/orphan controls, section breaks, columns, draggable ruler markers and native print fidelity |
| References | TOC, footnotes, endnotes, citations, bibliography, captions, cross-references, indexes | Present on main; partial linked TOC from Heading 1–3 | Add field-backed TOC with page numbers/leaders; footnotes/endnotes; citation and bibliography data model; captions, cross-reference and index workflows |
| Mailings | Mail merge, recipients, envelopes and labels | Not found / planned | Local-only recipient data sources; preview individual merged records; never upload recipient or document data |
| Review | Spelling, grammar, comments, replies, Track Changes, accept/reject, compare and language | Partial on main: word count and spellcheck/dictionary hooks; branch Read Aloud only | Review markup model with author/time/range, comments, tracked insert/delete, accept/reject, compare, proofreading and undo-safe changes |
| View | Print, Read, Web, Draft, Outline, Navigation, ruler, gridlines, zoom and window arrangement | Partial on main; branch adds outline, ruler, dark chrome and multi-page view | View modes must alter layout appropriately; outline and navigation remain synced; zoom and ruler are accessible |
| Status bar and document statistics | Current page/total pages, word count, zoom and quick view controls | Partial on this branch: live page position is read from paginated page elements, word count from current editor text, and zoom controls use the existing bounded zoom state; exact-head validation outstanding | Verify caret/visible page tracking across pagination, scroll, edit, resize and zoom; retain accessible labels and truthful totals |
| Contextual tools | Table, image, shape, chart and header/footer-specific tabs | Not found / planned | Contextual tabs appear only for selected object types and expose working, object-specific commands |
| Context menus | Right-click commands appropriate to selected text/object | Research needed | Native-feeling, keyboard-invokable menus with no duplicate or destructive surprises |
| Dialogs and side panes | Detailed options, navigation, styles, format, selection and accessibility panels | Partial | Dialogs explain settings, preserve focus, support Escape/Enter, screen readers and keyboard-only use |
| Text editing | Rich text, selections, paste, lists, quotes, links, undo/redo and smart input | Partial on main | Stable structured editing; predictable selection; robust clipboard; IME and Unicode handling; AutoCorrect toggles and undo |
| Paragraph and character styles | Word styles gallery, paragraph and character styles, inheritance, previews and update-from-selection | PR #202/#207 provide local custom paragraph styles and create-from-selection. PR #210 adds local custom character styles for selected text with bounded font, size, colour, highlight, bold, italic and underline properties, create/edit/apply/delete, inheritance and local recovery. Not on main; DOCX style mapping/round-trip remains unavailable and warned. | Add linked styles, next-paragraph style, Style Inspector, richer character effects and full DOCX mapping/round-trip; verify native Electron, keyboard and screen-reader acceptance. |
| Lists | Bullets, numbering, multilevel lists, continuation and restart | Partial on main | Stable nested numbering, list templates, restart/continue, indent controls and DOCX numbering round-trip |
| Tables | Insert, resize, select, merge/split, distribute, repeat headings, borders, shading, sort and formulas | Partial on main: simple 2×2 insertion | Full table selection model, row/column/cell commands, resizing, repeat-header pagination, accessibility and OOXML tests |
| Images | Insert, crop, resize, rotate, alt text, compression and text wrapping | Partial / needs source and runtime audit | Editable image objects, inline/floating placement, anchors, wrap modes, alt text, crop and preserved media relationships |
| Shapes and diagrams | Lines, arrows, callouts, text boxes, SmartArt-like diagrams | Not found / planned | Original Brightdesk shape system; editable geometry, layering, grouping, text, alt text and print/export support |
| Charts | Editable charts linked to embedded data | Research needed | Define chart model and embedded data support; unsupported charts must remain preserved or show a clear warning |
| Headers and footers | First/even/odd pages, section-specific content, fields and page numbering | Not found / planned | Section-aware header/footer parts, links-to-previous behaviour, fields and page-number formats |
| Page and section management | Page/section breaks, columns, different first page, odd/even, orientation per section | Partial; branch only adds basic page breaks and block-level flow | True section model; page breaks within long blocks; repeatable headers/footers; page numbering and stable repagination |
| Equations and symbols | Equation editor, math notation and symbol catalogue | Not found / planned | Accessible equation editing and editable OOXML math; symbol insertion with Unicode-safe fonts |
| DOCX import/export | Open, edit and save modern Office Open XML documents | Partial: original package retention for unchanged files; editor-integrated copy-on-write text edits for eligible simple paragraphs; PR #206 adds a cancel-first warning naming custom paragraph styles used during conversion and withholds the text-only shortcut for those documents; custom styles are not mapped to Word styles yet | Expand the source model and edit map incrementally; add custom-style OOXML mapping only with open → edit → save → reopen fixtures; preserve unsupported parts and never silently discard formatting |
| DOCX package fidelity | ZIP package parts, relationships, content types, styles, numbering, media, comments and metadata | Partial: unchanged DOCX can reuse the retained source package; eligible plain-text run edits use copy-on-write and preserve unrelated parts; complex body structures are not yet editable | Expand only with explicit source mappings and fixture evidence; preserve unsupported parts; warn before lossy conversion; never silently claim perfect fidelity |
| Legacy DOC | Older binary Word format | Not found / planned | Decide safe import-only support through reviewed local libraries; clear unsupported-feature warnings |
| Other formats | ODT, RTF, HTML, Markdown, TeX, TXT and PDF | Partial; formats differ by current converters and exporters | Publish a tested import/export matrix per format; preserve semantics where possible and report losses |
| PDF | Export, print preview, selectable text, links and bookmarks | Partial; PDF/print path exists | Verify real output, page size, text selection, links, bookmarks, images, fonts, headers/footers and pagination |
| Printing | OS print dialog, printer choice, page ranges, duplex and preview | Partial / native validation needed | Use visible OS print flow; validate Windows/macOS/Linux, margins, scaling, paper and failure messages |
| Proofreading | Spelling, grammar, thesaurus, word count, language and suggestions | Partial; local Hunspell/dictionary groundwork | Local spellcheck, mixed-language ranges, suggestions, personal dictionary, thesaurus decision and language-resource status |
| Dictation | Live speech-to-text inserted at cursor, pause/resume and voice commands | Not implemented; offline engine evaluation documented 4 December 2026. sherpa-onnx is the leading POC candidate, not an approved production dependency | Prove Electron native/WASM packaging, en-AU WER/latency, model licence, explicit microphone permissions, local processing, pause/resume/stop, punctuation and undoable caret insertion on Windows/macOS/Linux |
| Transcription | Convert an existing recording into text | Not implemented; whisper.cpp is a comparison candidate only | Separate optional local audio-file workflow; supported format/size limits, progress, transcript editing, optional speaker labels only if verified, and no upload |
| Read Aloud | Speak selected text/document using available voices | Present on main; initial local system-voice slice | Test local-only voice enumeration, language matching, pause/resume/stop, selection start and accessibility controls on each OS |
| Accessibility | Screen readers, keyboard navigation, focus order, contrast, alt text, accessible tables and checker | Research needed / not established | WCAG-informed app accessibility plus document accessibility checker; test NVDA, VoiceOver and Orca as applicable |
| Comments and Track Changes | Anchored comments and revision records with accept/reject | Not found / planned | Revision data model that survives save/reopen and DOCX import/export; multiple authors without collaboration service |
| Document comparison | Compare two local versions and show insertions/deletions | Not found / planned | Local diff with stable anchors, navigation and optional compare report |
| Protection and forms | Restrict editing, password-protected documents, content controls and fillable forms | Not found / planned | Threat-model encryption and password handling before implementation; no server validation or account dependency |
| Macros and Developer | Macro recording/running, content controls and developer tools | Not found / planned | Defer until sandboxing, permission prompts and malicious-document threat model are designed; never execute arbitrary macros silently |
| Recovery and autosave | Recover unsaved work, multiple documents, restore/discard and crash handling | Present on main; partial single active-document local snapshot | Multi-document recovery list; atomic writes; crash/relaunch tests; disk-full/corrupt-file handling; restore as a copy; never overwrite original silently |
| Templates and building blocks | Local templates, reusable content and document themes | Partial in draft PR #271 (not on main/released build): local gallery search, category filter, preview, save selection, insert, update, rename, delete and validated JSON import/export for text and local raster images | Complete document-property fields, richer Quick Parts and template workflows; DOCX round-trip for reusable content; native packaged keyboard/screen-reader acceptance; keep AutoCorrect/AutoFormat as a separate P2 workflow |
| Languages | UI language separate from proofing language; installable dictionaries | Partial | UI locale coverage and proofing pack coverage reported separately; explicit install, checksum, licence and offline tests |
| Zotero | Local citation integration | Not found / planned | Optional local desktop integration, graceful unavailable state, citation refresh and no cloud document transfer |
| AI and automation | Word automation and agent workflows | Not found / planned | If added, opt-in local CLI/MCP over stdio, explicit read/write roots, least privilege, visible undoable actions and no hosted model |
| Settings | General, display, save, proofing, accessibility and advanced options | Partial / needs audit | Central settings model with clear local-storage disclosure, defaults, reset and cross-platform tests |
| Help and onboarding | Searchable task-based help, tutorials, keyboard shortcuts and troubleshooting | Partial; technical docs exist, customer help is incomplete | Everyday Help and Technical Documentation; screenshots from actual builds only; install/update/uninstall, DOCX, dictation, recovery and troubleshooting guides |
| Performance and reliability | Responsive editing, large documents, stable layout and fault recovery | Research needed | Benchmarks for 1/10/100-page documents, large tables/images, typing latency, pagination, memory, recovery and file-open/save time |
| Cross-platform parity | Desktop behaviour across Windows, macOS and Linux | Build targets configured; native feature parity not proven | Test keyboard conventions, dialogs, fonts, printing, microphone, voices, installer and uninstall independently on each OS |

## DOCX engineering requirements

DOCX is an Office Open XML package, not plain text. A typical package contains content types, package relationships and Word parts such as the main document, styles, numbering, settings, theme, headers/footers, footnotes/endnotes, comments, media and document properties. The exact parts vary by file and feature.

### Current DOCX import safety on main

Pages `main` includes a pre-conversion ZIP package check (merged in commit `c6fa33e135be482336ec60a57f7bdc88990781ea`): the existing 50 MB compressed-file limit still applies; malformed ZIP packages and packages missing `[Content_Types].xml` or `word/document.xml` are rejected; and the sum of declared uncompressed package-part sizes is capped at 200 MB before Mammoth conversion. This is an import resource-safety boundary, not malware detection and not DOCX fidelity. Pages retains a content-addressed copy of the original package and a validated WordprocessingML source model. Unchanged files can export the retained original package. A narrow copy-on-write transaction now supports only eligible simple paragraph text edits, after a source-paragraph mapping and unchanged page-layout baseline are verified; the main process rechecks expected text against the original package. Other package parts and relationships remain preserved by that transaction. Complex body structures, formatting and structural edits remain unsupported and use the cancel-first loss warning and explicit conversion fallback.

Pages must not equate “text extracted successfully” with “document preserved.” Build a corpus of real, legally usable DOCX fixtures covering:
- Paragraph and character styles, custom styles and themes.
- Multilevel numbering, tables, merged cells and repeated table headings.
- Images, shapes, hyperlinks, bookmarks and external/internal relationships.
- Section properties, margins, orientation, columns, page and section breaks.
- Headers, footers, fields, page numbers, footnotes and endnotes.
- Comments, tracked insertions/deletions and document metadata.
- Embedded objects, charts, equations and unsupported/unknown package parts.
- Malformed, encrypted, oversized and hostile packages.

For each fixture, test open → inspect → edit → save → reopen. Compare semantic structure, relationships, media hashes, unsupported-part retention and rendered output. Report partial fidelity before save when unsupported content may be lost. Keep parser limits, ZIP-bomb protections, XML entity protections and sanitisation tests.

## Dictation and transcription requirements

Dictation and transcription are separate product capabilities:
- **Dictation:** live speech is converted into text at the current caret/selection.
- **Transcription:** an existing audio file is processed into a transcript.

For Brightdesk, investigate offline speech engines and redistributable language models before selecting a dependency. The user must see microphone state and permission status, select an available input device and language, pause/resume/stop, and correct inserted text. Voice punctuation and formatting commands must be explicit, discoverable and reversible. Never send audio or document text to an external service. Do not claim offline support until models are packaged or explicitly installed through an approved Brightdesk-controlled resource flow and verified without network access.

### Offline engine evaluation — 4 December 2026

The detailed comparison and proof-of-concept gates are in [Pages offline speech engine evaluation](PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md). Current position:

- Evaluate sherpa-onnx 2.0.3 first for streaming dictation, comparing its native Node addon with the single-threaded WebAssembly binding. Do not add it to production dependencies until Electron 45.6.0 runtime and packaged native-library loading are proven on all three operating systems.
- The candidate English streaming Zipformer is generic LibriSpeech English, not an Australian-English model. Its selected int8 model files total approximately 73 MB, but no en-AU accuracy or latency result has been measured.
- Model-card metadata is tagged Apache-2.0, but the upstream weight-licensing discussion and CC-BY-4.0 LibriSpeech provenance require exact-revision review and explicit attribution before redistribution. The engine licence does not automatically settle every model's licence.
- Use a legally usable Common Voice en-AU subset for local evaluation only; obey its no-speaker-identification and no-rehosting terms. Keep evaluation audio/transcripts out of Git, CI artifacts, logs and releases.
- Compare whisper.cpp 1.9.6 for later offline file transcription. Vosk is not the current en-AU first choice because the published English model catalogue reviewed lists US and Indian English, not Australian English.

The next step is a POC, not a release dependency. Australian English support must remain unclaimed until measured WER/CER and latency pass on Windows, macOS and Linux.

## Visual and interaction reference checklist

Recreate the information architecture and interaction rhythm, not Microsoft pixels or assets:
- Home/editor: ribbon, Quick Access actions, document title, navigation pane, ruler, pages, status bar, word count and zoom.
- File/start: blank document, templates, recent files and clear open/save/export/print actions.
- Insert: discoverable groups for pages, tables, media, links, headers/footers and symbols.
- Design/Layout: previews, page setup and clear page-level versus section-level settings.
- Review: markup area, anchored comments, tracked changes and accept/reject controls.
- References: TOC, footnotes, citations, bibliography, captions and cross-references.
- Contextual states: table/image/shape selection handles and object-specific command tabs.
- Dark appearance: consistent app chrome and accessible contrast; document paper appearance must be a deliberate separate setting.
- Status and feedback: saved/unsaved, proofing language, page count, word count, zoom, progress and recoverable errors.
- Accessibility: visible focus, logical tab order, labels, keyboard equivalents and screen-reader announcements.

All screenshots used in Brightdesk help or README must come from a real Pages build and must not be fabricated or copied from Microsoft/WordCraft.

## Implementation order and gates

1. **Reconcile the branch:** integrate the latest main safely, keep current-main release/tooling changes and re-run tests on the exact resulting head.
2. **Document foundation:** structured model, undo/redo, DOCX preservation corpus, pagination and recovery.
3. **Core Word workflow:** start page, ribbon, command search, styles, tables, page layout, images and printing.
4. **Review and references:** comments, Track Changes, compare, footnotes, citations, bibliography, captions and indexes.
5. **Proofing and accessibility:** language ranges, approved dictionaries, dictation, transcription, Read Aloud and accessibility checker.
6. **Advanced workflows:** templates, mail merge, content controls, protection, equations, Zotero and local automation.
7. **Release acceptance:** exact-head tests, dependency/lockfile audit, README freshness, release preflight, real Electron visual review, output-file checks and native Windows/macOS/Linux acceptance.

Every implementation slice must start with behaviour tests, keep the README and help content accurate, and distinguish implemented, partial, planned and unverified behaviour. The custom Styles manager is being rebuilt on PR #201 in PR #202; the old #191/#193 branch is not the active implementation stack. Do not merge or publish while the branch is divergent, checks are missing, or acceptance gates are open.

## References

### Microsoft — primary product and technical references
- [Microsoft Word product page](https://www.microsoft.com/en-au/microsoft-365/word/word-processor)
- [Word Help and Learning](https://support.microsoft.com/en-us/word/index)
- [Microsoft Word support centre](https://support.microsoft.com/en-us/word/)
- [Word desktop versus web feature comparison](https://support.microsoft.com/en-au/word/word-features-comparison-word-for-the-web-vs-desktop)
- [Dictate documents in Word](https://support.microsoft.com/en-us/word/dictate-your-documents-in-word-for-the-web)
- [Transcribe recordings in Word](https://support.microsoft.com/en-us/word/transcribe-your-recordings)
- [Learn about Office file formats](https://support.microsoft.com/en-us/office/collab-files/learn-about-file-formats)
- [Office Open XML standards](https://learn.microsoft.com/openspecs/office_standards)
- [Use a screen reader to explore and navigate Word](https://support.microsoft.com/en-au/accessibility/word/use-a-screen-reader-to-explore-and-navigate-word)

### WordCraft — supporting product and implementation references
- [WordCraft product page](https://getartcraft.com/apps/wordcraft)
- [WordCraft upstream repository](https://github.com/storytold/wordcraft)
- [Getting started](https://craft.wiki/apps/wordcraft/getting-started/)
- [Overview](https://craft.wiki/apps/wordcraft/overview/)
- [Install and update](https://craft.wiki/apps/wordcraft/install-update/)
- [Workflows](https://craft.wiki/apps/wordcraft/workflows/)
- [Languages and spelling](https://craft.wiki/apps/wordcraft/languages/)
- [Zotero](https://craft.wiki/apps/wordcraft/zotero/)
- [Document recovery](https://craft.wiki/apps/wordcraft/recovery/)
- [AI agents](https://craft.wiki/apps/wordcraft/ai-agents/)
- [Troubleshooting](https://craft.wiki/apps/wordcraft/troubleshooting/)

The references are for independent research and requirements only. Recheck current product/version behaviour before implementation because Word editions and platforms differ.
