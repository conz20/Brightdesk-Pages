# Brightdesk Pages — complete product experience and interface blueprint

**Status:** Master target design and interaction specification, 7 December 2026  
**Product:** Brightdesk Pages, the desktop word processor in the fixed ten-product Brightdesk Office Suite  
**Primary workflow benchmark:** Microsoft Word desktop  
**Supporting engineering reference:** WordCraft and its public technical documentation  
**Companion documents:** [Feature completeness catalogue](PAGES_FEATURE_COMPLETENESS_CATALOG.md), [Local Suite integration contracts](PAGES_SUITE_INTEGRATION_CONTRACTS.md), [Print and output specification](PAGES_PRINT_AND_OUTPUT_SPEC.md), [Microsoft Word desktop research](research/MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md), [Microsoft Word parity matrix](MICROSOFT_WORD_PARITY_MATRIX.md), [Offline speech evaluation](PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md), [Customer Help and onboarding plan](PAGES_USER_HELP_CONTENT_PLAN.md)

This document defines the complete intended Pages user experience. It is a requirements target, not a claim that these features are already implemented. The implementation status for each feature must be taken from the current main branch and exact-head pull-request evidence.

## 1. Product direction

Brightdesk Pages combines:
- the familiar workflow breadth and everyday desktop conventions of Microsoft Word;
- the document-model, command-registry, OOXML and engineering lessons visible in WordCraft;
- Brightdesk's own original visual system, interaction design, names, iconography, code and assets.

The target is a capable, offline-first desktop word processor for Windows, macOS and Linux. A person who knows Word should be able to find familiar tasks quickly, while every control remains recognisably Brightdesk.

Do not copy Microsoft or WordCraft screenshots, icons, fonts, artwork, wording, source code or distinctive visual arrangements. Use their published workflows and file-format specifications as research evidence, then design and implement original Brightdesk components.

### Product principles

1. **Real functionality:** every visible command works, is explicitly disabled with a reason, or is not shown yet.
2. **Document safety:** never silently discard unsupported DOCX content or overwrite the only original copy.
3. **Local-first:** documents, recent-file lists, recovery, templates, mail-merge data, settings and speech processing remain on the device. Email delivery is the user-approved network exception: only explicit provider connection and send actions may contact the chosen email provider.
4. **Honest compatibility:** distinguish editable, preserved-but-not-editable, imported-with-warning and unsupported content.
5. **One coherent editor:** the ribbon, keyboard shortcuts, command search, context menus, Quick Access Toolbar and automation all call the same tested command definitions.
6. **Cross-platform completeness:** Windows, macOS and Linux share the same product workflows; native dialogs, key conventions, input permissions and print services may differ where the OS requires it.
7. **Accessible by design:** keyboard, pointer, screen reader, high contrast, zoom, text scaling and reduced motion are built into the interaction model.
8. **Brightdesk identity:** all screens use Brightdesk design tokens, original icons and product language.

## 2. Information architecture

### 2.1 Main application frame

The normal editor frame contains:

- **Native window/title area:** Brightdesk Pages identity, document name, saved/unsaved state and OS window controls.
- **Quick Access Toolbar:** Save, Undo, Redo and user-selected commands.
- **Ribbon:** File entry plus task-based tabs and groups.
- **Document area:** editable paper pages, navigation pane, rulers, selection tools and contextual task panes.
- **Status bar:** accurate page/word counts, proofing language, view controls and zoom.
- **Optional pane region:** Navigation, Styles, Clipboard, Selection, Comments/Review, Accessibility, Dictation, Transcription or Format options. Panes must be independently showable and closable.

Do not add a permanently visible second navigation rail inside the document area. Product navigation belongs to the shared Brightdesk product shell; document navigation belongs to Pages.

**Standalone application and Suite entry:** Brightdesk Pages is packaged and launched as its own desktop application, with its own executable, process/window, settings and local document workspace. It must open directly without Brightdesk Office Suite running. Selecting Pages in the Suite should start or focus the installed Pages application as a separate window; the Suite must not embed the Pages interface. Pages remains usable independently. The Suite-side launcher must be implemented and verified in the Suite repository; this Pages specification defines the required product-side identity and behaviour without adding a runtime dependency on Suite.

### 2.2 Start page and File backstage

File is a backstage workspace, not a normal ribbon formatting tab. It must be accessible without losing the current document or caret state.

**Start**
- New blank document.
- New from a built-in Brightdesk template.
- New from a user-created local template.
- Open a local document or Brightdesk project.
- Recent local documents with date, file type and location; hide paths where they would expose private information in shared screenshots.
- Pin and remove recent entries; clear the complete recent list.
- Recover unsaved documents.
- Browse local version checkpoints and restore a selected version as a new copy.
- Help and local setup guidance.

**Open**
- Native OS file picker.
- OS document opening: when the user chooses Brightdesk Pages through the operating system's Open With/default-app controls, launch or focus the separate Pages application and open the selected supported file. The installer must not silently take over a user's default file types; association registration, change and removal must follow each OS's supported consent and install-scope rules.
- Handle both first launch with a document path and a document opened while Pages is already running. Validate the path and supported format, preserve unsaved work, and never overwrite a file merely because the OS launched Pages for it.
- Supported-format filter and an all-files option.
- Clear import warnings before converting or opening unsupported content.
- A safe path for read-only preview where editability is not supported.
- No network, cloud, account or online-location picker.

**Save**
- Save, Save As and Save a Brightdesk project.
- Show file name, destination, format and overwrite consequences.
- Keep an imported original separate until the user explicitly chooses to replace it.
- Show saving, saved, unsaved and save-failed states truthfully.
- Atomic local writes and recovery copies must protect against interrupted saves.

**Export**
- DOCX, ODT, RTF, HTML, Markdown, plain text and PDF according to the format acceptance matrix.
- Show which features may be simplified or omitted before a lossy export.
- Keep PDF output as a separate export/print destination. PDF-to-editable-document conversion is not part of Pages.
- Provide destination selection, overwrite confirmation and completion/failure status.

**Print**
- Opens the dedicated print and preview workspace specified in [PAGES_PRINT_AND_OUTPUT_SPEC.md](PAGES_PRINT_AND_OUTPUT_SPEC.md).

**Document information and local history**
- File name, format, file size, created/modified dates when available, page and word counts when accurate, author/title/subject fields where supported, language, editability and compatibility warnings.
- Local Version History provides bounded, user-visible checkpoints; the user can inspect, compare and restore a snapshot as a new copy. It is separate from crash recovery and never uses cloud storage.
- Document Inspector checks a protected working copy for hidden or personal information: comments, revisions, properties, hidden text, headers/footers, watermarks, invisible objects and custom XML. It reports external links and embedded objects that may contain additional data. The user reviews findings and chooses what to remove; Pages never strips content automatically.
- Document properties must be local and editable; no user profile or account is required.

**Settings and Help**
- General, display, proofing/language, accessibility, save/recovery, file compatibility and keyboard-shortcut settings.
- Local searchable Help and About/diagnostics.
- No telemetry, ads, cloud sync, remote AI, customer-document upload, subscriptions or account prompts.

### 2.3 Title area and Quick Access Toolbar

The title area shows the current document name and a truthful save state. It must not imply cloud synchronisation.

Quick Access Toolbar requirements:
- Default Save, Undo and Redo.
- Add/remove and reorder commands from a safe local command catalogue.
- Reset to Brightdesk defaults.
- Keyboard-accessible menus and persistent local preferences.
- Disabled states reflect the real document state and undo stack.
- Never expose a command that is unavailable in the current document as an active action.

### 2.4 Ribbon design

The ribbon must use a stable command registry. Each command definition contains a stable identifier, localised label, tooltip/help description, icon reference, shortcut/access key, enabled predicate, disabled reason, execution handler, undo transaction where appropriate, and tests.

Ribbon requirements:
- Predictable tabs, labelled groups and consistent command sizing.
- Selected tab and expanded/collapsed states exposed semantically.
- Keyboard tab and group navigation, access-key hints, tooltips and visible focus.
- Collapse/expand, compact responsive overflow and a local remembered preference.
- Optional custom tabs/groups built only from supported command IDs.
- Hide/show and reorder tabs or groups; reset customisation safely.
- Ribbon customisation never creates a second implementation of a command.
- Search results can invoke the same command registry as ribbon buttons and keyboard shortcuts.
- No silent focus loss when a tab, pane or contextual group appears/disappears.


### 2.5 Personalise the ribbon and keyboard shortcuts

Implementation tracking: [#211 — ribbon and keyboard shortcut customisation](https://github.com/conz20/Brightdesk-Pages/issues/211).

Open these settings from **File > Options** (or the matching Brightdesk application Settings entry on macOS/Linux). Keep the wording and task flow familiar, but use original Brightdesk artwork and layout.

**Customise Ribbon** uses a two-pane editor:
- The left side searches/browses available commands by category and shows a short description, shortcut and availability state.
- The right side shows the current ribbon tab/group tree in display order.
- Add commands to a custom group; create, rename, reorder and remove custom groups; create, rename, reorder and remove custom tabs; show/hide supported default tabs; and restore the Brightdesk default layout.
- Keep the File entry available at all times. Built-in tabs may be hidden where safe, but not deleted. Do not let an empty or unsupported tab leave commands unreachable.
- Custom groups contain stable command IDs only. They cannot contain scripts, shell actions, macros, external add-ins or commands unavailable in the installed Pages build.
- Provide a live preview, Apply/Cancel, unsaved-settings warning, undo within the dialog where practical, and a one-action reset. Do not change the document while customising the UI.
- Persist preferences locally and version the settings format. Provide explicit local export/import for a settings file; validate it before applying, show a preview of changes, reject unknown required commands, and never sync it to an account or cloud.

**Customise Keyboard Shortcuts** uses the same command registry:
- Browse/search commands by category or name; show the command description and all current assignments.
- Let the user press a new key combination, preview the resulting assignment, then Assign, Remove or Cancel.
- Detect collisions with another Pages command, reserved OS shortcuts, essential editing commands and platform-specific key combinations. Identify the command that currently owns a conflicting shortcut and require an explicit choice before replacing it.
- Preserve familiar default mappings (Ctrl on Windows/Linux and the appropriate Command/Option mapping on macOS) unless the user explicitly changes them. Do not assume the US keyboard layout; record physical/logical key semantics and test common international layouts and IMEs.
- Offer Reset this command and Reset all shortcuts. Make it possible to restore core editing shortcuts without losing other custom preferences.
- Store assignments locally; support export/import through a versioned settings file after preview and conflict validation.
- All controls must work by keyboard and screen reader. Announce the currently selected command, current assignment, conflicting owner and final result.

Custom ribbon layout and shortcut assignments change presentation/activation only. They must not create new command implementations or bypass enabled-state checks, permissions, document safety, undo transactions or test coverage. QAT customisation remains independently available but shares the same command registry.


### 2.6 Reusable content, AutoCorrect and offline translation

Implementation/research tracking: [#212 — reusable content and AutoCorrect](https://github.com/conz20/Brightdesk-Pages/issues/212); [#213 — offline translation language-pack evaluation](https://github.com/conz20/Brightdesk-Pages/issues/213).

**Reusable Content gallery** (Brightdesk's local equivalent of Word's Quick Parts/AutoText workflow) is available from Insert > Text. It provides search, category filters, a preview and an Insert action. Users can save a selected text range or supported text-and-image block, give it a name/category/description, and choose whether to preserve paragraph formatting. A local Building Blocks manager can insert, rename, replace/update, export, import and delete entries. Document-property fields (title, subject, date and other supported properties) are separate dynamic fields, not pasted fixed text. Entries are stored locally or in a chosen local template; no online gallery or cloud sync is provided. Insertion is undoable and preserves supported formatting, links and accessibility metadata.

**AutoCorrect and AutoFormat as You Type** are controlled from File > Options > Proofing. Provide separate on/off settings for replacement entries and formatting behaviours (for example smart quotes, fraction/ordinal substitutions, automatic bullets and numbering, and other specifically tested rules). The user can add/edit/remove personal replacements, inspect which rule caused a change, undo it immediately, and restore defaults. Auto-list recognition must not unexpectedly renumber existing content or change a paragraph the user did not intend to format. Every automatic change is a normal undoable transaction. All rules run locally and have no network dependency.

**Translate** is available from Review > Language. Offer Translate Selection and Translate Document only when a compatible, approved offline translation pack is installed. A selection translation shows source language, target language, the proposed result and a preview; the user can insert as a copy or explicitly replace the selection. A document translation creates a separate copy by default and reports any content that could not be translated safely. Never replace the original document silently. Translation is separate from proofing dictionaries, dictation recognition models, Read Aloud voices and the application display language. Packs have their own locale coverage, revision, size, licence, integrity hash and quality acceptance; do not infer that a language supported for dictation is also supported for translation. No Microsoft Translator service, hosted translation, customer-document upload or automatic network fallback is permitted.

## 3. Complete ribbon and command map

The following is the target information architecture. Tab groups are requirements, not permission to display unfinished controls. A group or tab becomes visible when its first useful workflow is tested; later commands may be disabled with a clear explanation.

| Tab | Groups | Intended commands and workflows |
|---|---|---|
| **File** | Start, New, Open, Save, Export, Print, Info, Options, Help | Backstage actions described above |
| **Home** | Clipboard, Font, Paragraph, Styles, Editing, Voice | Paste and paste options; cut/copy; Format Painter; font family, size, grow/shrink, bold, italic, underline, strike, subscript/superscript, case, clear formatting, text effects, font colour, highlight; bullets, numbering, multilevel lists, indent, alignment, spacing, line spacing, borders, shading, show/hide marks; built-in/custom styles; Find, Replace, Select; local Dictate controls |
| **Insert** | Pages, Tables, Illustrations, Links, Header & Footer, Text, Symbols, Media | Cover/blank page and page break; tables; pictures, screenshots, shapes, icons and diagrams; charts; hyperlinks, bookmarks and cross-references; headers, footers, page numbers; text boxes, WordArt-like original text effects, drop caps, date/time and signature line; Reusable Content gallery/manager for saved local text, graphics and document-property fields; equation, symbols, emoji and local media |
| **Draw** | Pens, Highlighters, Tools, Convert | Pen/pencil/highlighter, colour and thickness, eraser, lasso/select, ruler where supported, ink-to-shape and ink-to-math only when recognition is proven; ink objects must be selectable, editable where possible and undoable |
| **Design** | Themes, Document Formatting, Style Sets, Colours, Fonts, Paragraph Spacing, Page Background | Original Brightdesk theme sets, coordinated colour/font sets, style-set previews, paragraph spacing presets, watermark, page colour and borders; save/apply document design sets |
| **Layout** | Page Setup, Breaks, Columns, Paragraph, Line/Page Control, Arrange | Margins, orientation, paper size, custom paper, columns, page/section/column breaks, line numbers, hyphenation, paragraph indents/spacing, keep-with-next, keep-lines-together, widow/orphan control, text direction, object position and wrapping |
| **References** | Table of Contents, Footnotes, Citations & Bibliography, Captions, Index, Authorities | Automatic/manual TOC, update fields, footnotes/endnotes, source manager, citation styles, bibliography, captions, table of figures, cross-references, index entries and generated index; table of authorities only when its legal-document workflow is implemented |
| **Mailings** | Create, Recipients, Write & Insert Fields, Preview, Finish | Letters, labels, envelopes and directories; local recipient sources from CSV, supported workbook ranges, Lists and Database; sort/filter, deduplicate, field mapping, conditional rules, address blocks, greetings, preview one/all records, generate individual documents or print batch, or send personalised email through the shared Brightdesk Email Delivery Service after preview and explicit confirmation |
| **Review** | Proofing, Language, Accessibility, Comments, Tracking, Compare & Combine, Inspect, Protect | Spelling, grammar where a local engine/language pack is available, thesaurus, AutoCorrect/AutoFormat options, word count, language, offline Translate Selection/Document when an approved local pack is installed, accessibility checker, comments/replies/resolve and local comment links, Track Changes, previous/next, accept/reject, compare local documents, restrict editing only where locally secure and supported |
| **View** | Views, Page Movement, Show, Navigation, Window, Zoom, Read | Print Layout, Read Mode, Web Layout, Draft, Outline, Focus, distraction-free/immersive reading, vertical/side-by-side page movement, Navigation pane, ruler, gridlines, formatting marks, zoom, 100%, page width, one/two pages, new window and switch window |
| **Developer** | Controls, Mapping, Templates, Automation | Content controls, fillable fields, document properties, template controls and supported XML/field inspection; do not run VBA/macros or embedded scripts. Any future Brightdesk automation must be a separately designed, sandboxed, explicit and undoable capability |
| **Help** | Search, Learn, Support, About | Local command/help search, keyboard shortcut reference, task-based guides, file compatibility help, update and recovery guidance, accessibility and dictation guidance, About and diagnostic export only when user explicitly selects it |

### 3.1 Contextual tabs

Contextual tabs appear only when the active selection supports them. Their appearance must not steal editor focus.

| Selected object | Contextual tools |
|---|---|
| Table | Table Design; Table Layout |
| Picture | Picture Format |
| Shape or drawing | Shape Format / Drawing |
| Chart | Chart Design; Chart Format |
| Header or footer | Header & Footer |
| Equation | Equation / Math |
| Smart diagram or grouped objects | Diagram/Shape Format |
| Ink object | Ink / Draw |
| Footnote/endnote | Footnote/Endnote navigation and formatting |
| Linked Brightdesk object | Object / Link status and update controls |

Contextual tabs must not be decorative. If a selected object does not support a command, the command must be disabled and its reason announced.

### 3.2 Command discovery

- Search local command names, synonyms and help topics.
- Search respects current document selection and enabled state.
- Results identify what the command does and whether it will change the document.
- Keyboard navigation, Escape to dismiss and Enter to execute.
- No network search and no AI-generated commands.
- Search cannot execute shell commands, arbitrary scripts or raw OS actions.

## 4. Document workspace

### 4.1 Paper canvas and pagination

- Neutral Brightdesk workspace surrounding a clearly defined page surface.
- Paper size, orientation, margins, columns and section settings drive the actual layout.
- Pages, paragraph lines, tables, images and anchored objects must flow according to the layout model.
- Manual page breaks and section breaks are represented distinctly.
- Show page boundaries and optional margin/text-boundary guides.
- Ruler units follow the document/application measurement setting; centimetres are the default for the Australian English locale.
- Page count is shown only when pagination has completed and is current.
- Keep the document paper readable in both Light and Dark workspace themes.
- Support high-DPI and fractional scaling; avoid clipped ribbon groups, overlapping status controls and unreadable page previews at 4K resolutions.

### 4.2 Navigation pane

Provide independently switchable views:
- Headings/outline, based on semantic heading styles.
- Pages/thumbnails when actual pagination is current.
- Find results with next/previous and clear match highlights.
- Replace controls with match case, whole word and safe confirmation for Replace All.
- Bookmarks and document links when implemented.
- Navigation updates must preserve the active selection and return focus to the editor predictably.

### 4.3 Task panes

The pane framework supports:
- Navigation and Find/Replace.
- Styles gallery/manager and style inspector.
- Clipboard history limited to the current local session, with explicit clear controls.
- Selection pane for object ordering and visibility.
- Format panes for selected pictures, shapes, tables and charts.
- Comments and Reviewing pane.
- Accessibility checker results.
- Dictation transcript preview and language/microphone controls.
- Transcription progress and transcript editing.
- Thesaurus/proofing and local language resource status.

Panes must be resizable where useful, keyboard closable, labelled, and must not cover the caret or silently change document content.

### 4.4 Context menus and dialogs

- Context menus depend on selection type: text, paragraph, list, table, cell, picture, shape, link, page, comment or revision.
- Menus can be opened by pointer and keyboard (Shift+F10 or the platform menu key).
- Dialogs explain the effect of their settings and identify irreversible actions.
- Enter confirms only when the primary action is safe; Escape closes without applying.
- Focus returns to the correct editor selection after closing.
- Long forms use tabs/sections with accessible headings and labels.
- Destructive commands require clear confirmation and preserve Undo where possible.

## 4.5 Document Inspector and local version history

**Document Inspector** is a Review/File tool that scans a safe working copy before a document is shared or exported. It should report, where the format exposes them, comments, tracked revisions, author/document properties, hidden text, headers/footers, watermarks, invisible or off-page objects, custom XML, external relationships, embedded files and unsupported fields. Clearly distinguish items Pages can identify, items it cannot reliably inspect and items it cannot safely remove. Keep the original untouched. Require review of findings and an explicit per-category removal action on a new copy; re-inspect after removal. Never promise that the inspector finds every concealed item or removes all private information.

**Local Version History** is a Brightdesk local-first equivalent for useful recovery/version workflows, not a cloud sync or collaboration service. Allow user-created checkpoints and bounded automatic local snapshots, show dates and document names, compare snapshots, open a snapshot read-only, and restore only as a new copy by default. Provide storage limits, retention settings, clear/delete controls and privacy disclosure. Keep version checkpoints separate from crash-recovery snapshots; do not overwrite an original file during restore.

## 5. Status bar and document state

Persistent status items:
- Current page and total pages, only when current.
- Word count and a separate detailed count view for characters/paragraphs/pages where accurate.
- Proofing language for the caret/selection, including mixed-language ranges.
- Accessibility status when an actionable checker result exists.
- View mode and zoom percentage, minus/plus and keyboard-operable slider.
- Optional focus/reading-state indicator.

Status changes should be announced without speaking on every keystroke. Stale page counts must display “Updating” or be hidden, not presented as a reliable total.

## 6. Dictation, transcription and reading

These are three different workflows and must have separate controls and wording.

### 6.1 Live dictation

- Home > Voice > Dictate and a clear microphone session panel.
- Explicit user start gesture and OS permission.
- Visible listening, paused, processing, stopped, permission-denied and device-unavailable states.
- Select local microphone, language/model and punctuation behaviour.
- Show partial results in a transcript preview; partials never rewrite the document repeatedly.
- User chooses when to insert final text, or enables a clearly explained final-segment auto-insert mode.
- Insert at the saved caret/selection as a single undoable transaction.
- Clear pause/resume/stop, cancel and resource-release behaviour.
- No audio saved by default and no network recognition.
- Voice editing commands, if implemented, use a closed allow-list of safe document actions. Never execute shell commands, arbitrary scripts or unreviewed OS actions.

### 6.2 Audio-file transcription

- Separate File/Review entry for a user-selected local audio file.
- File type/size/duration validation, local processing progress, cancel and clear.
- Transcript editor with timestamps only when verified.
- Optional export to a text document; never imply it is live dictation.
- No automatic speaker identification or profiling.

### 6.3 Read Aloud and reading assistance

- Local OS speech voices or separately approved locally installed voice resources.
- Read selection/current page/document, pause/resume/stop, speed and voice selection where supported.
- Follow the current proofing language where possible.
- Reading mode can adjust column width, page colour, line spacing and text size without modifying the document.
- Immersive/focus reading features remain usable with keyboard and screen reader.
- A missing voice is explained; no cloud voice fallback.

## 7. Print and output experience

File > Print opens a full print workspace:
- Live print preview with page navigation and zoom.
- Printer selection through the native OS print service.
- Copies, collation, page range, current page, selection where supported, odd/even pages, reverse order and all pages.
- Paper size, orientation, margins, scaling, pages per sheet, duplex and colour/grayscale where the printer/OS exposes them.
- Print markup/comments controls separate from document markup visibility.
- Page count and printer status; Cancel must be available while waiting and must accurately distinguish waiting, spooling and already-sent jobs.
- Return to document without losing selection.
- Test across Windows, macOS and Linux with real printer drivers where available.

Full settings and acceptance requirements are in [PAGES_PRINT_AND_OUTPUT_SPEC.md](PAGES_PRINT_AND_OUTPUT_SPEC.md).

## 8. Brightdesk Office Suite integrations

Pages should cooperate with the other approved Brightdesk products through local, versioned and permission-bounded file/object contracts. This does not create new products or introduce remote services.

| Brightdesk product | Pages integration target |
|---|---|
| Sheets | Insert editable charts/tables or a static snapshot; optionally link to a local workbook/range with explicit update/relink/break-link controls |
| Decks | Insert a selected slide as a supported image/object or attach the presentation as a local embedded object; show clear editing boundary |
| Notes | Insert or link selected local notes as a citation/source or appendix content |
| Database | Use selected local tables/query results as a mail-merge data source; preview fields before generation |
| Forms | Support document form fields/content controls and import/export of supported local form definitions where an agreed schema exists |
| Lists | Use filtered local list records for mail merge and insert selected records as formatted tables |
| Planner | Insert local plan/task summaries or links as document references; do not imply live collaboration |
| To Do | Insert selected local task lists or task summaries as document content/references |
| Workspace | Open/insert local pages and supported blocks; maintain source references and make snapshots explicit |

Integration safety:
- No live remote links, background network connections or automatic uploads.
- Linked objects identify their source path and last refresh time.
- Updating linked content is explicit and previews the changes.
- Embedded objects must be bounded in size, validated and covered by package-safety tests.
- Missing source data results in a clear “source unavailable” state, not silently stale content.
- Mail-merge data is previewed locally before a batch is generated.
- Each other product keeps its own data model and release readiness. Pages must not make the other product a runtime dependency if its integration contract is not available.

Optional local Zotero integration may be evaluated separately as an external desktop-app bridge. It must be optional, user-initiated, local, documented and non-essential to Pages.

The Pages-side product hand-off, data envelope, snapshot/embed/link semantics, Mailings source picker, linked-object controls, privacy rules and per-product acceptance requirements are defined in [PAGES_SUITE_INTEGRATION_CONTRACTS.md](PAGES_SUITE_INTEGRATION_CONTRACTS.md). The shared transport is intentionally not claimed as implemented: it requires a separate Common-Libs/Suite architecture decision and contract tests.

## 9. Accessibility, localisation and platform behaviour

### Accessibility baseline

- All commands keyboard reachable with a logical focus order.
- Visible focus that is not obscured by sticky ribbon/pane elements.
- Semantically correct names, roles, states and relationships.
- Screen-reader announcements for tab changes, save state, listening state, word count changes on request, errors and completed actions.
- Contrast targets based on WCAG 2.2 AA: 4.5:1 ordinary text and 3:1 large text and meaningful UI boundaries.
- Never rely on colour, motion or sound alone.
- Text scaling to 200% without loss of controls or clipped dialogs.
- Reduced-motion setting honoured.
- Document accessibility checker covers headings, reading order, image alt text, table header structure, link text and other supported checks.
- Test Windows with NVDA, macOS with VoiceOver, and Linux with Orca where supported; keyboard-only testing is mandatory.
- Braille display support should use the host OS accessibility APIs; test actual supported combinations rather than claiming generic support.

### Localisation

- User interface language is separate from document proofing language.
- Document ranges can use different proofing languages.
- Australian English (en-AU) is the initial language target; punctuation, spelling, date/number conventions and units must be tested.
- Language packs and dictionaries are explicit local installs with version, licence, checksum, size and removal controls.
- No online translation, cloud grammar or remote voice service is required.

### Windows, macOS and Linux

- Same feature and visual hierarchy on every platform.
- Respect native keyboard conventions, window menus, file pickers, microphone prompts, print services, fonts and high-DPI scaling.
- Windows x64, macOS universal (x64 and arm64), Linux x64 remain the current approved targets.
- No platform may advertise dictation, print, voice or file workflows solely because a unit test passes.
- Installer, upgrade, uninstall and first-launch acceptance are separate from application test success.

## 10. Explicit boundaries and decisions

The following Microsoft/WordCraft capabilities are not copied blindly:

- Cloud storage, co-authoring, share links, OneDrive/SharePoint, account sync and version history services are excluded. Local recovery and local snapshots provide the appropriate Brightdesk equivalent.
- Copilot and all hosted AI analysis, rewrite, generation, transcription and document upload are excluded.
- Microsoft Office Add-ins and web add-in stores are excluded.
- Microsoft 365 product/service integration is excluded. Brightdesk email sending is a shared provider-neutral capability that uses an existing email-provider authorisation only; it does not require Microsoft 365, Outlook as an application, or a Brightdesk account.
- VBA and third-party macros are not executed. Imported macro parts may be preserved as opaque content only where safe; they are never run. A future native Brightdesk automation system requires a separate sandbox/security design.
- PDF import/conversion to editable Pages documents is excluded. Pages may export/print to PDF and may support safe PDF attachment/preview only as a separate non-editable object.
- Third-party Zotero is optional and local; it is not a dependency.
- No user accounts, subscriptions, tiers, activation, telemetry, advertisements or customer document uploads.

## 11. Implementation and evidence gates

Every feature must carry six independent states:
1. **Specified:** user workflow, UI entry point and failure states documented.
2. **Implemented:** code exists on main.
3. **Automated:** unit/integration tests pass at the exact head commit.
4. **Visually verified:** running Electron UI has been inspected, including screenshots labelled by commit and platform.
5. **Platform accepted:** real Windows, macOS and Linux workflow is tested.
6. **Interoperable:** applicable file formats survive open/edit/save/reopen tests.

A feature cannot be called complete when only one of these states passes.

Required design evidence:
- Main editor workspace in Light and Dark.
- File backstage start/open/save/export/print and document-info states.
- Every ribbon tab, collapsed state, keyboard focus and responsive overflow.
- Selection/contextual tabs for table, image, shape and chart.
- Navigation, Styles, Review, Accessibility, Dictation and Transcription panes.
- Print preview, printer-unavailable, print-failed and cancelled states.
- High-DPI/4K and text scaling states.
- Windows, macOS and Linux visual comparisons.

Required engineering evidence:
- Command registry contract and command-to-shortcut/ribbon/context-menu parity tests.
- Document model, undo/redo and selection-preservation tests.
- DOCX package safety, feature mapping, opaque part preservation and round-trip corpus.
- Pagination and print-layout golden tests.
- Microphone, speech-provider and offline-network blocking tests.
- Native printer, microphone, accessibility and installer tests on each target OS.
- Performance budgets for typing, layout, search, file open/save and large documents.

## 12. Delivery order

The sequence is a dependency order, not a reduction of the target feature set:

1. **Shell and command foundation:** title/save state, command registry, QAT, File backstage, ribbon navigation and search.
2. **Core editing:** Home, styles, clipboard, lists, tables, object insertion, keyboard focus and undo/redo.
3. **Page and output foundation:** continuous pagination, sections, headers/footers, print preview and reliable PDF/print output.
4. **Professional document workflows:** References, Mailings, Review, comments, Track Changes, compare, document accessibility and reading modes.
5. **Voice and proofing:** offline dictation/transcription proof, Read Aloud and local language resources.
6. **Suite interoperability and advanced tools:** Sheets/Decks/Lists/Database objects, Draw, Developer safe controls and optional local Zotero.
7. **Cross-platform and interoperability acceptance:** real DOCX corpus, native UI/accessibility, print, microphone, installer and uninstall verification.

Do not mark later capabilities as complete because earlier stages have shipped. Keep every requirement in the feature catalogue and parity matrix until it has its own evidence.


## 13. Additional Microsoft desktop workflows — interface and interaction details

This section turns the latest feature-catalogue additions into concrete Brightdesk screen behaviour. It is a design target, not evidence that the controls are already implemented.

### 13.1 Insert tab: media and reusable content

Add task groups only when their command handlers and document objects exist:

- **Media:** Picture, Audio, Video, Animated GIF and Screenshot/Screen Clipping. Each opens a native local file picker or explicit OS capture flow. Before insertion, show a preview, file type and size, and the supported behaviour. Never fetch a URL or open a network gallery.
- **Symbols:** Symbol, Special Character, Emoji and Equation. Unicode emoji are inserted as text with platform font fallback; symbol fonts must not be silently substituted.
- **Reuse:** Text from File / Reuse Content opens a local file picker, then a preview of supported headings, paragraphs, tables and images. The user chooses where to insert. Unsupported structures are excluded from the preview and reported before insertion.
- **Objects:** Shapes, diagrams, charts and supported 3D models. A selected object opens its contextual tab and a keyboard-operable Selection pane.

Audio/video objects show a stable placeholder or poster in Print Layout, accessible title/description, playback state and an explicit local file reference. Print and PDF never start media playback. Animated GIFs respect reduced-motion settings and use a predictable static poster in print output.

### 13.2 Draw tab and ink workspace

The Draw tab contains Select, Pen, Highlighter, Eraser, Lasso Select, colour, thickness and supported touch/stylus settings. A user can switch between ink and text editing without losing the document caret. Ink strokes are selectable and removable with undo/redo. Any ink-to-text or ink-to-shape conversion is a separate offline recognition command with a preview-and-accept step; it is not silently applied.

### 13.3 References: legal and research workflows

- **Source Manager:** a local pane listing the document's citation sources, source type, required fields and validation warnings. Users add or edit sources manually or import a supported local bibliography file.
- **Citations/Bibliography:** insert at the caret, choose a locally available style, and preview the generated citation and bibliography before updating fields.
- **Table of Authorities:** when implemented, provide Mark Citation, category selection, Next/Previous marked authority, and Insert/Update Table of Authorities. It remains hidden or clearly unavailable until the legal citation model, category formats and update logic are complete.
- **Research:** use local source notes and citations only. No Microsoft Researcher, online research panel, hosted content discovery or background browsing.

### 13.4 Mailings: local recipient and email-merge workflow

The Mailings tab uses a guided local workflow: choose document type → select a local CSV/XLSX/Lists/Database source → map fields → sort/filter and validate records → preview individual recipients → generate editable documents, print, or send personalised email through the shared Brightdesk Email Delivery Service. Email sending requires a connected provider sender, a final preview and explicit confirmation. Any valid recipient address can be used; provider compatibility applies to the sender account. The original template and source remain unchanged.

**Email merge interaction:** Start Mail Merge → Select Recipients → Edit Recipient List → Match Fields (including an explicitly mapped email field) → Insert Merge Fields → Preview Results → Finish & Merge. The final confirmation shows the sender, recipient count, subject, attachments and provider limits. Each recipient receives an individual message; the unsent remainder can be paused or cancelled. Provider acceptance is not described as proof of inbox delivery.

Use the common Brightdesk Email accounts area for provider authorisation. This is an existing email-provider connection, not a Brightdesk login, Microsoft 365 sign-in or requirement to use Outlook. Without a connected sender, keep local document generation available and offer the operating-system mail app only as a clearly labelled single-message fallback; do not imply that it can reliably attach files or complete bulk mail merge.

### 13.5 Review: comment and document-inspection workflows

- Comments remain anchored to selected content. A comment thread shows author label, date where available, replies, resolved state and accessible actions. Reactions or image attachments are optional advanced additions; image attachments require alt text and size/type validation.
- Provide a **Link to Comment** action that creates a stable, document-local reference to one comment thread. Opening the reference in Pages should open the relevant document and focus the thread only when the document and comment identifiers resolve safely. Do not create cloud share URLs, expose absolute file paths or imply that another device can open a local reference without the document. Preserve the reference in supported DOCX output or explain when it is Pages-local only.
- Document Inspector opens on a protected copy and lists each inspection category with one of four states: found, not found in inspected scope, cannot inspect, or removal available. Removal requires an explicit per-category confirmation and a new output copy. The original is not overwritten.
- Compare and Combine always create a new output document. The source files remain unchanged and the destination is explicit.
- Print markup is configured in File > Print independently of whether revisions/comments are visible in the editor.

### 13.6 Developer and form controls

A Developer tab may appear only when its safe features are implemented. It can contain Content Controls, Form Design, Properties, Restrict Editing (only after security approval) and XML/field inspection where supported. There is no VBA editor, macro runner, ActiveX activation or arbitrary script execution. Content controls must have labels, keyboard interaction, validation messages and a clear fill/edit mode.

### 13.7 Immersive reading and accessibility

The View tab exposes Focus, Read Mode/Immersive Reading, page/side-to-side view where supported, navigation, ruler, gridlines, zoom and multiple-window controls. Reading settings (text size, column width, line spacing and page colour) are a temporary view layer, not edits to document formatting. On exit, restore the prior caret, selection, scroll position and view.

The Accessibility pane separates:
- **Application accessibility:** ribbon/tab semantics, focus order, keyboard navigation, screen reader announcements, contrast, text scaling, reduced motion and supported Braille display workflows.
- **Document accessibility:** heading structure, alt text, table headers, meaningful link text, language, reading order and contrast.
A clean accessibility report must identify what was actually inspected and must not imply that all content is accessible automatically.

### 13.8 Local file history and recovery

Start/File exposes two distinct concepts:
- **Recovery:** automatically maintained local recovery copies after interruption; restore or discard with clear status.
- **Version History:** user-created checkpoints and bounded local snapshots; preview/compare and restore as a new copy. Show storage use, retention limits and clear/delete actions. Never silently replace the active document or imply cloud history.

### 13.9 Print, export and media

The print workspace follows the separate print specification. It uses the same page layout engine as the editor and PDF output. Printer-specific options are capability-detected. Print preview supports physical page navigation, not just a static screenshot. For audio/video/GIF/3D content, show the actual print representation and warn if the object cannot be represented faithfully. Print-markup controls are independent of on-screen review display.

### 13.10 Responsive and contextual command rules

- Contextual tabs appear only when the caret/selection is inside a supported object (Table, Picture, Shape, Chart, Header/Footer, Equation or Media).
- Contextual tabs disappear when selection leaves that object, without changing the selection or document.
- On narrow desktop windows, ribbon groups may scroll or overflow into a labelled More Commands menu. Commands must not vanish without an alternate keyboard route.
- Every command shares a stable command ID across ribbon, QAT, command search, shortcuts and context menus.
- Commands with no implemented handler are omitted or disabled with a plain-language reason. No placeholder command is presented as functional.


## 14. Multilingual dictation experience

The Dictation pane and Home ribbon control must make speech input feel like a normal, predictable Pages editing tool. Language choice must be visible before and during listening, while microphone state and document insertion remain clear.

### Dictation controls and language choice
- Home > Voice group contains Dictate, Pause/Resume and Stop. A compact language selector sits beside Dictate; the full Dictation pane exposes model details and language-resource management.
- The selector displays a human-readable language and region, such as English (Australia), rather than an unexplained model identifier.
- Offer explicit language selection as the reliable default. Offer Detect language only for a locally installed model that demonstrably supports it; show the detected choice and let the user confirm or switch.
- Display the active language throughout Listening, Paused and Processing states. Switching language must not discard pending text or lose the saved document caret.
- Show an honest state when a language is not installed or not validated. Never silently substitute English, start an unapproved download or switch models mid-sentence.

### Local language-resource manager
- List installed and available Brightdesk-approved language packs with locale, script, dialect/region, model version, engine compatibility, download size, disk use, licence and validation status.
- Provide explicit Install, Remove and Details actions. Explain that installation downloads model files and show the source and licence before the user confirms.
- Support more than one installed language pack and safe switching without reinstalling Pages.
- Keep language-resource management separate from document proofing dictionaries and the application UI language.
- Do not show a language as Supported until its model has passed the published accuracy, latency, resource and packaged-platform gates.

### Script, locale and mixed-language behaviour
- Insert Unicode text without losing combining marks, diacritics, punctuation or script shaping. Test right-to-left Arabic and mixed right-to-left/left-to-right paragraphs, including caret movement and selection replacement.
- Apply locale-aware text handling without silently rewriting recognised words, names, numbers or dates.
- Provide mixed-language/code-switch recognition only for model combinations validated for that behaviour. Otherwise keep a single selected language and explain the limitation.
- Keep input language, proofing language, display language and Read Aloud voice language distinct but easy to review.
- Australian English (`en-AU`) is the first mandatory test locale; additional locales are added through evidence-backed language packs, not a fixed closed list.

The current engine research is recorded in [SHERPA_OFFLINE_DICTATION_REVIEW_2026-12-07.md](research/SHERPA_OFFLINE_DICTATION_REVIEW_2026-12-07.md). These are design requirements only; they do not claim that multilingual dictation is implemented.