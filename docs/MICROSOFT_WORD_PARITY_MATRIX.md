# Brightdesk Pages — Microsoft Word parity assessment

**Purpose:** Product and engineering requirements for a genuinely capable, Microsoft Word-inspired desktop word processor.  
**Repository:** `conz20/Brightdesk-Pages` only.  
**Primary product reference:** Microsoft Word desktop.  
**Supporting implementation reference:** WordCraft and its public documentation.  
**Status:** Source-based product and engineering assessment, refreshed 7 December 2026; not a feature-completion claim. Main now contains the DOCX copy-on-write text transaction, strict source-paragraph mapper and editor-integrated safe text-only export (PRs #178, #179 and #181). PR #181 exact-head CI passed 530 tests (528 passed, 0 failed, 2 skipped); README freshness and archive checks passed. The overall application still requires substantial Word UI/UX, feature, document-model, visual and native-platform work.

**Current feature-stack update — 8 December 2026:** The open draft feature branch in PR #220 now carries the Quick Access Toolbar, File Backstage, Home ribbon formatting, local command search, status bar, Styles pane, custom paragraph/character Styles, Print Backstage and the integrated Linux/Windows/macOS printer-capability providers. Integration PR #230 merged the native printer work into that feature branch. Its combined head `8af12de3cd93f12a10ad63c99e2a0f50e0515011` passed 686 tests (684 passed, 0 failed, 2 skipped), Windows System.Printing validation and macOS CUPS helper build/self-test. This feature stack is still a draft and is **not merged into main**. The feature-status column below describes the inspected main branch; it must not be read as proof that the draft feature stack is already in the customer release.

## Feature-by-feature parity matrix

| Area | Word reference behaviour | Pages status from inspected source | Required outcome / acceptance |
|---|---|---|---|
| Start and File experience | Blank document, templates, recent files, Open, Save, Save As, Export, Print and document properties | Partial / research needed; existing file actions are present, full start-page workflow not evidenced | Build a clear start screen; templates and recent files are local; file actions show format, destination and overwrite consequences |
| Window and title bar | Document name, save state, window controls and useful quick actions | Partial | Show current document name and truthful saved/unsaved state; keyboard and OS window behaviour must be consistent |
| Quick Access Toolbar | Customisable frequent commands such as Save, Undo and Redo | Not found / planned | Add only after a stable command registry; allow keyboard and mouse access |
| Ribbon shell | Tabbed commands grouped by task, with contextual tabs | Partial on main; Design and References tabs are present, but other tabs and contextual tools remain missing | Provide coherent Home, Insert, Draw, Design, Layout, References, Mailings, Review, View, Developer and Help information architecture; do not show inert command labels |
| Command search | Search commands and help by natural command names | Not found / planned | Search only the local command catalogue; keyboard focus, result descriptions and direct command execution |
| Home editing | Clipboard, font, paragraph, styles, editing, Find and Replace | Partial on main; built-in style gallery and initial Find & Replace | PR #204/#205 add paragraph and selected-text Format Painter to the draft stack; selection-safe clipboard/font controls and repeat, undo, keyboard and native behaviour still require acceptance |
| Insert | Tables, pictures, shapes, charts, links, bookmarks, headers, footers, page numbers, equations and symbols | Partial; simple table and image-related paths exist; broad object workflows not established | Each command must create editable objects with selection, properties, keyboard support, undo/redo and round-trip tests |
| Draw | Pens, pencils, highlighters, ink and annotations | Not found / planned | Decide whether desktop mouse/pen drawing is in scope; support pressure only where hardware/API is available and tested |
| Design | Themes, style sets, colours, fonts, paragraph spacing, watermark, page colour and border | Present on main; partial: three design presets, two watermarks, page colour and border | Complete editable theme/style sets, previews, accessible contrast, customisation and document-level persistence |
| Layout | Margins, paper size, orientation, columns, breaks, indents, spacing, hyphenation and line numbering | Partial on main; branch adds basic multi-page flow and page breaks | Real pagination, section breaks, page setup, columns, keep-with-next/orphan controls, draggable ruler markers and print fidelity |
| References | TOC, footnotes, endnotes, citations, bibliography, captions, cross-references, indexes | Present on main; partial linked TOC from Heading 1–3 | Add field-backed TOC with page numbers/leaders; footnotes/endnotes; citation and bibliography data model; captions, cross-reference and index workflows |
| Mailings | Mail merge, recipients, envelopes and labels | Not found / planned | Local-only recipient data sources; preview individual merged records; never upload recipient or document data |
| Review | Spelling, grammar, comments, replies, Track Changes, accept/reject, compare and language | Main remains partial; draft PR #258 adds local anchored comment threads, full reply display, replies on open threads, resolve/reopen, in-document balloons, Show text navigation and safe unique-context re-anchoring. Its first Word comments import slice reads supported single-paragraph comments into local Review threads, retaining authors and source IDs; unsupported/orphaned ranges are reported | Complete the separate Word comments.xml export slice; validate native Electron focus, keyboard and screen-reader behaviour; implement Track Changes and accept/reject as separate revision work |
| View | Print, Read, Web, Draft, Outline, Navigation, ruler, gridlines, zoom and window arrangement | Partial on main; branch adds outline, ruler, dark chrome and multi-page view | View modes must alter layout appropriately; outline and navigation remain synced; zoom and ruler are accessible |
| Contextual tools | Table, image, shape, chart and header/footer-specific tabs | Not found / planned | Contextual tabs appear only for selected object types and expose working, object-specific commands |
| Context menus | Right-click commands appropriate to selected text/object | Research needed | Native-feeling, keyboard-invokable menus with no duplicate or destructive surprises |
| Dialogs and side panes | Detailed options, navigation, styles, format, selection and accessibility panels | Partial | Dialogs explain settings, preserve focus, support Escape/Enter, screen readers and keyboard-only use |
| Text editing | Rich text, selections, paste, lists, quotes, links, undo/redo and smart input | Partial on main | Stable structured editing; predictable selection; robust clipboard; IME and Unicode handling; AutoCorrect toggles and undo |
| Paragraph and character styles | Word styles gallery, paragraph and character styles, inheritance, previews and update-from-selection | PR #201–#207 provide local paragraph Styles model/editor, creation from selection, paragraph background, keep-with-next and Format Painter. PR #210 adds local character styles for selected text with bounded font/size/colour/highlight/bold/italic/underline and a cancel-first DOCX warning. All are open drafts, not on main; DOCX style mapping/round-trip is not implemented. | Add linked styles, Style Inspector, richer character effects and complete DOCX style mapping/round-trip; test Undo/Redo, real Electron, keyboard/screen readers and native OS builds. |
| Lists | Bullets, numbering, multilevel lists, continuation and restart | Partial on main | Stable nested numbering, list templates, restart/continue, indent controls and DOCX numbering round-trip |
| Tables | Insert, resize, select, merge/split, distribute, repeat headings, borders, shading, sort and formulas | Partial on main: simple 2×2 insertion | Full table selection model, row/column/cell commands, resizing, repeat-header pagination, accessibility and OOXML tests |
| Images | Insert, crop, resize, rotate, alt text, compression and text wrapping | Partial / needs source and runtime audit | Editable image objects, inline/floating placement, anchors, wrap modes, alt text, crop and preserved media relationships |
| Shapes and diagrams | Lines, arrows, callouts, text boxes, SmartArt-like diagrams | Not found / planned | Original Brightdesk shape system; editable geometry, layering, grouping, text, alt text and print/export support |
| Charts | Editable charts linked to embedded data | Research needed | Define chart model and embedded data support; unsupported charts must remain preserved or show a clear warning |
| Headers and footers | First/even/odd pages, section-specific content, fields and page numbering | Not found / planned | Section-aware header/footer parts, links-to-previous behaviour, fields and page-number formats |
| Page and section management | Page/section breaks, columns, different first page, odd/even, orientation per section | Partial; branch only adds basic page breaks and block-level flow | True section model; page breaks within long blocks; repeatable headers/footers; page numbering and stable repagination |
| Equations and symbols | Equation editor, math notation and symbol catalogue | Not found / planned | Accessible equation editing and editable OOXML math; symbol insertion with Unicode-safe fonts |
| DOCX import/export | Open, edit and save modern Office Open XML documents | Partial on main: unchanged-package preservation and simple body-paragraph copy-on-write; draft PR #258 adds unchanged simple table-cell text edits and two provenance-checked CC0 samples—one no-op round-trip and one deliberate rejection for an undeclared package part. Neither proves broader Word interoperability. | Expand only with explicit source mappings and open → edit → save → reopen fixtures before broadening support |
| DOCX package fidelity | ZIP package parts, relationships, content types, styles, numbering, media, comments and metadata | Partial on main: unchanged source-package preservation and simple body-text copy-on-write; draft PR #258 adds strict loss reporting, bounded custom-style/theme inspection, simple table-cell copy-on-write, one CC0 no-op round-trip fixture and one CC0 invalid-package rejection fixture. Complex edits and visual fidelity remain unverified. | Expand only with explicit source mappings and fixture evidence; preserve unsupported parts; warn before lossy conversion; never silently claim perfect fidelity |
| Legacy DOC | Older binary Word format | Not found / planned | Decide safe import-only support through reviewed local libraries; clear unsupported-feature warnings |
| Other formats | ODT, RTF, HTML, Markdown, TeX, TXT and PDF | Partial: HTML is sanitised before editing; TXT and Markdown are imported as text with line breaks preserved; Markdown syntax is not yet converted into Word formatting | Publish a tested import/export matrix per format; preserve semantics where possible and report losses |
| PDF | Export, print preview, selectable text, links and bookmarks | Partial; PDF/print path exists | Verify real output, page size, text selection, links, bookmarks, images, fonts, headers/footers and pagination |
| Printing | OS print dialog, printer choice, page ranges, duplex and preview | Partial / native validation needed | Use visible OS print flow; validate Windows/macOS/Linux, margins, scaling, paper and failure messages |
| Proofreading | Spelling, grammar, thesaurus, word count, language and suggestions | Partial; local Hunspell/dictionary groundwork | Local spellcheck, mixed-language ranges, suggestions, personal dictionary, thesaurus decision and language-resource status |
| Dictation | Live multilingual speech-to-text inserted at the saved cursor/selection, with language choice, optional local detection and pause/resume | Not implemented; offline engine research only. sherpa-onnx is the leading multilingual POC candidate; sherpa-ncnn is the fallback/comparator | Prove each locale/model separately: en-AU baseline, additional language pilots, explicit language selection, code-switch limits, Unicode/RTL insertion, model licences, microphone permissions, local-only operation, latency/accuracy and exact packaged-app acceptance on Windows/macOS/Linux |
| Transcription | Convert an existing recording into text | Not implemented; whisper.cpp is a comparison candidate only | Separate optional local audio-file workflow; supported format/size limits, progress, transcript editing, optional speaker labels only if verified, and no upload |
| Read Aloud | Speak selected text/document using available voices | Present on main; initial local system-voice slice | Test local-only voice enumeration, language matching, pause/resume/stop, selection start and accessibility controls on each OS |
| Accessibility | Screen readers, keyboard navigation, focus order, contrast, alt text, accessible tables and checker | Research needed / not established | WCAG-informed app accessibility plus document accessibility checker; test NVDA, VoiceOver and Orca as applicable |
| Comments and Track Changes | Anchored comments, replies, reviewing pane, Track Changes and accept/reject | Draft PR #258: local anchored threads, visible comment balloons, replies, resolve/reopen, Show text navigation, unique-context anchor relocation and local project/recovery persistence. Supported single-paragraph Word comments import into local Review threads with author/source ID retention; supported Pages threads also write back to the retained DOCX package as Word comments.xml updates after quote and source-anchor verification. Ambiguous, orphaned, multi-paragraph and unsupported ranges are reported rather than guessed. Genuine Track Changes and accept/reject remain unimplemented; native Electron visual/accessibility acceptance is not yet verified. | Verify comment import/export and reply text with additional real Word documents; test packaged Electron review interactions and accessibility on Windows/macOS/Linux; implement Track Changes with accept/reject as a separate revision model. |
| Document comparison | Compare two local versions and show insertions/deletions | Not found / planned | Local diff with stable anchors, navigation and optional compare report |
| Protection and forms | Restrict editing, password-protected documents, content controls and fillable forms | Not found / planned | Threat-model encryption and password handling before implementation; no server validation or account dependency |
| Macros and Developer | Macro recording/running, content controls and developer tools | Not found / planned | Defer until sandboxing, permission prompts and malicious-document threat model are designed; never execute arbitrary macros silently |
| Recovery and autosave | Recover unsaved work, multiple documents, restore/discard and crash handling | Present on main; partial single active-document local snapshot | Multi-document recovery list; atomic writes; crash/relaunch tests; disk-full/corrupt-file handling; restore as a copy; never overwrite original silently |
| Templates and building blocks | Local templates, reusable content and document themes | Not found / planned | Curated original Brightdesk templates; editable local templates and safe reusable blocks |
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

Multilingual acceptance also requires:
- A language/model catalogue with locale, dialect, script direction, exact model revision, engine compatibility, licence, file size, validation status and known limitations.
- Separate dictation language, document proofing language and application display language.
- Explicit locale selection; language auto-detection only where a selected local model supports and passes tests.
- Multiple installed language packs, safe switching and no automatic model downloads or silent language fallback.
- Unicode, combining-mark, CJK and right-to-left insertion tests, including caret and selection behaviour.
- Per-language WER/CER or other appropriate metrics, not one aggregate score that hides weak languages.
- Code-switching enabled only for a tested model/language combination.

See [the multilingual sherpa review](research/SHERPA_OFFLINE_DICTATION_REVIEW_2026-12-07.md) for the repository-role and model-evaluation decision.

### Offline engine evaluation — 7 December 2026

The detailed comparison and proof-of-concept gates are in [Pages offline speech engine evaluation](PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md). Current position:

- Evaluate sherpa-onnx first for the streaming dictation proof of concept. Its model catalogue includes multilingual Whisper ASR models and spoken-language identification; Whisper model documentation distinguishes English-only `.en` variants from multilingual variants. Compare the actual Node/native and WebAssembly paths in the Electron 45.6.0 application before choosing a packaging approach.
- Keep sherpa-ncnn as a fallback/comparator. Its upstream README documents local recognition, Windows/macOS/Linux support and a Chinese/English mixed-language demonstration; this is not proof of broad language coverage for every available model.
- The candidate English streaming Zipformer is generic LibriSpeech English, not an Australian-English model. No en-AU accuracy or latency result has been measured.
- k2 and icefall are research/training infrastructure, not default runtime dependencies. Their recipes and dataset coverage can help identify candidate models but do not prove packaged inference quality.
- ZipVoice and OmniVoice are text-to-speech projects, not speech recognisers. OmniVoice's 600+ language claim is TTS coverage and must not be presented as dictation coverage.
- Model-card metadata, repository licences, model-weight licences and training-data provenance are separate checks. Review the exact model revision, weights, tokenizer, vocabulary and companion models before redistribution.
- Use a legally usable Common Voice en-AU subset for local evaluation only; obey its terms and keep evaluation audio/transcripts out of Git, CI artifacts, logs and releases.
- Add language support one verified locale/model at a time. `en-AU` is the mandatory first baseline; additional pilots may include Chinese, Japanese, Spanish, French, German, Arabic and Hindi when the selected model declares support and local tests pass. This list is a test shortlist, not an existing support promise.
- Compare whisper.cpp for the separate offline audio-file transcription workflow. Do not merge file transcription, live dictation and Read Aloud into one engine or one feature claim.

The next step is a multilingual POC, not a release dependency. Do not claim any new language is supported until its model passes accuracy, latency, resource, licence, offline and Windows/macOS/Linux packaged-app tests.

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

Every implementation slice must start with behaviour tests, keep the README and help content accurate, and distinguish implemented, partial, planned and unverified behaviour. Do not merge or publish while the branch is divergent, checks are missing, or acceptance gates are open.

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


## Familiar Word-style desktop shell — 5 December 2026

The detailed shell specification is [PAGES_WORD_STYLE_WORKSPACE_SPEC.md](PAGES_WORD_STYLE_WORKSPACE_SPEC.md), tracked by [issue #183](https://github.com/conz20/Brightdesk-Pages/issues/183).

| Shell area | Current source evidence | Next acceptance target |
|---|---|---|
| File/backstage | Global Open, Save project and Export buttons exist; a dedicated File workspace is not present | Local New/Open/Save/Save As/Export/Print/Info flow with clear overwrite and privacy behaviour |
| Quick Access Toolbar | Not found in current main markup | Save/Undo/Redo with stable command IDs, keyboard and screen-reader support |
| Ribbon | Basic Home/Insert/Design/Layout/References/Review/View tabs and grouped commands exist | Consistent functional groups, keyboard navigation, collapse/expand, responsive overflow and truthful disabled states |
| Command search | Not found in current main source | Local-only command catalogue with keyboard focus and direct execution of real enabled commands |
| Document canvas | Editor, ruler and navigation pane exist; multi-page flow is partial | Accurate page boundaries, margins, reliable pagination and selection/focus preservation |
| Status bar | No persistent Pages status bar found in current markup | Accurate page/word count, proofing language, view and keyboard-accessible zoom controls |
| Visual/platform proof | Source tests exist; no current cross-platform visual acceptance demonstrated | Actual Electron screenshots and native Windows/macOS/Linux acceptance tied to exact commits |

Do not expose Mailings, Draw, Developer, Zotero or contextual object tabs merely to match a reference product. Add them only when Pages has a real, tested workflow. The product must feel familiar while retaining original Brightdesk branding and implementation.

## Complete Word desktop scope — 7 December 2026

The earlier feature-by-feature matrix remains the implementation-status record. Its target scope is now cross-checked against Microsoft's current desktop-versus-web feature comparison and expanded into three companion requirements documents:

- [Complete product experience and interface blueprint](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md)
- [Feature completeness catalogue and acceptance register](PAGES_FEATURE_COMPLETENESS_CATALOG.md)
- [Printing, print preview and output specification](PAGES_PRINT_AND_OUTPUT_SPEC.md)
- [Dated Microsoft Word desktop research and Brightdesk decisions](research/MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md)

The complete target includes the following feature groups even where the inspected main branch does not yet implement them:

| Added/expanded requirement | Target behaviour | Current Pages evidence |
|---|---|---|
| Full File backstage and local start page | New blank/from-template, Open, recent local files, Save/Save As, Export, Print, Info, Options, recovery and Help | File actions exist partially; dedicated backstage is open PR #186, not on main |
| Local templates and reusable building blocks | Original Brightdesk templates, user templates, cover pages, Quick Parts-like reusable content and document-property fields | Missing / unverified |
| Customisable Quick Access Toolbar and ribbon | Stable command IDs, local tab/group/QAT customisation, reset, access keys, keyboard traversal, responsive overflow | Quick Access/ribbon slice is open PR #185, not on main; broader customisation is missing |
| Draw and ink | Pen, pencil, highlighter, eraser, lasso and editable ink objects; hardware-specific pressure only when verified | Missing / unverified |
| Contextual object tabs | Table Design/Layout, Picture Format, Shape/Chart Format, Header/Footer and Equation tools tied to actual selection | Missing / unverified |
| Mailings | Local recipients, fields, sort/filter, preview, letters, labels, envelopes, directory merge and batch generation | Missing / unverified; no Outlook sending |
| Accessibility checker | In-document findings for heading structure, alt text, table headers, link text, reading order and document language | Missing / unverified; application UI accessibility is a separate acceptance gate |
| Reading modes | Print Layout, Read, Web, Draft, Outline, Focus and adjustable immersive reading | Partial; main has a starting editor/navigation/ruler/zoom foundation, not all views |
| Comments and Track Changes | Separate comment/reply and revision models, reviewing pane, display modes, previous/next, accept/reject and print-markup options | Missing / unverified |
| Compare and Combine | Compare two local files or combine revisions into a new document with tracked changes; preserve both originals | Missing / unverified |
| Document Inspector | Inspect a safe copy for hidden/personal data and report removable vs unsupported items | Missing / unverified |
| Local Version History | User-created checkpoints and bounded local snapshots, preview/compare and restore-as-new-copy; no cloud sync | Missing / unverified |
| Compare documents | Local two-document compare with inserted/deleted content and stable navigation | Missing / unverified |
| References expansion | Footnotes/endnotes, citation/source manager, bibliography, captions, cross-references, table of figures and index | Only a linked TOC foundation is on main; remaining workflows missing |
| Advanced layout | Section breaks (next/continuous/odd/even), section-local orientation/margins/columns, headers/footers, page numbering and true pagination | Partial; basic page flow/page breaks do not establish full section fidelity |
| Full print workspace | Live print preview, physical page-range mapping, copies/collation, duplex, pages-per-sheet, print-markup, native driver settings, cancel/errors | Current print path is partial; native platform acceptance is unverified |
| Offline dictation | Local ASR, explicit microphone permission, preview, pause/resume/stop, undoable final insertion and en-AU evaluation | Research only; PR #199 documents sherpa candidate, no runtime engine/model |
| Local file transcription | Distinct local audio-file workflow, size/type limits, progress/cancel and transcript export | Missing / unverified |
| Local reading voice | Selection/document Read Aloud with pause/resume/stop and language-aware local voices | Initial OS-voice slice on main; platform coverage requires acceptance |
| Brightdesk Suite object/data links | Local Sheets charts/tables, Lists/Database merge data, Decks/Notes/Workspace references and explicit update/relink/break-link | Missing / unverified; integration contracts must be versioned and must not create remote dependencies |
| Safe Developer tools | Content controls, fillable fields, document properties and supported XML inspection; no macro/ActiveX/script execution | Missing / unverified; VBA/macro execution is excluded pending a separate secure design |
| Document accessibility and protection | Content controls, local accessibility checks and any editing restrictions only after security design | Missing / unverified |
| Local proofing expansion | Personal dictionary, mixed-language ranges, thesaurus and grammar only where local engines/data are licensed and tested | Partial spell/dictionary foundation; broader proofing missing |

### Updated source and release boundary

The Pages main branch at the start of this assessment remained c437f59f517570edf0c9552e65ee5f54dfaf903a. These new design and feature catalogues are documentation additions on the existing PR #184 branch; they do not implement the features listed above or move them onto main.

The target catalogue is intentionally broader than the current shell milestone. Do not expose unfinished tabs or buttons merely to make the interface resemble Word. Implement the underlying command, data model, undo behaviour, file persistence, accessibility, tests and platform workflow before enabling each command.

Microsoft's feature comparison is a desktop-versus-web comparison, not a guarantee that every feature behaves identically on Windows and macOS. Record the actual OS and Word build when using Microsoft behaviour as a test reference.


## Additional Microsoft desktop feature coverage — 7 December 2026

The feature matrix is further reconciled against Microsoft's current desktop feature inventory. The following additional items are part of the target scope and are tracked in the canonical [feature completeness catalogue](PAGES_FEATURE_COMPLETENESS_CATALOG.md) and [interface blueprint](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md).

| Capability | Brightdesk target | Evidence status |
|---|---|---|
| Local audio/video insertion | Local file picker, bounded formats, accessible object label and playback; static representation in print/PDF | Missing / unverified |
| GIF and emoji | Local GIF insertion with reduced-motion/static-print handling; Unicode emoji with font fallback | Missing / partial |
| 3D models | Optional safe local object formats, no external assets or executable content | P3 research / unverified |
| Ink and stylus | Pen, highlighter, eraser, lasso, colour/width and undo; conversion only as a separate offline reviewed action | Missing / unverified |
| Local file reuse | Preview and insert supported content from a second local file; preserve original | Missing / unverified |
| Local source/research manager | Manually entered/imported local sources, citations and bibliography; no hosted Researcher service | Partial / unverified |
| Table of Authorities | Specialist legal citation marking, categories and generated index | P3 / unverified |
| Fillable content controls | Accessible text/date/checkbox/dropdown and supported repeating controls; no scripts | Missing / unverified |
| Comment reactions and image attachments | Optional local thread enhancements with accessibility, size/type and format-preservation gates | P3 / unverified |
| Signature lines | Printable placeholder only; no claim of verified digital signing | Missing / unverified |
| DAISY/accessible publication export | Investigate licensed format support and assistive-technology acceptance | P3 feasibility only |
| Advanced print options | Native copies, collation, duplex, pages-per-sheet, page ranges and print markup where printer supports them | Partial / native acceptance pending |
| Gridlines and guides | Non-printing layout aids separate from borders | Missing / unverified |
| Document Inspector | Inspect a safe copy; category-by-category findings and explicit removal approval | Missing / unverified |
| Compare and Combine | Separate new output document; preserve both source documents | Missing / unverified |
| Local Version History | Bounded checkpoints and restore-as-new-copy, distinct from crash recovery | Missing / unverified |

### Scope interpretation

The Microsoft feature comparison includes Microsoft 365 and edition-dependent features. Brightdesk uses it as a discovery checklist, not a requirement to adopt Microsoft services. Every item above follows the local-first boundaries in the research document: no online galleries, hosted Researcher, cloud collaboration, remote speech, macros, ActiveX or PDF-to-editable conversion.

Do not claim these capabilities from a menu label or a preserved DOCX placeholder. They require a real user workflow, document-model support, undo/redo, persistence, file interoperability, accessibility and native platform evidence.
