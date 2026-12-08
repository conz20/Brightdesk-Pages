# Microsoft Word desktop and WordCraft reference research

**Research date:** 7 December 2026  
**Product under design:** Brightdesk Pages  
**Purpose:** Reconcile Microsoft Word desktop capabilities, the current WordCraft alpha project and Brightdesk's local-first product rules into one auditable Pages feature scope.

This is research for an original product. It does not authorise copying Microsoft or WordCraft source code, artwork, product icons, screenshots, fonts, distinctive interface assets or protected wording.

## 1. Product decisions

- Microsoft Word desktop is the primary user-workflow and feature-breadth benchmark.
- WordCraft is a supporting reference for document-engine architecture, commands, document structure, OOXML/package preservation, layout, editing and examples of a broad ribbon-based editor.
- Craft Wiki remains a help and user-documentation quality reference.
- Brightdesk Pages remains a standalone Electron desktop product for Windows, macOS and Linux, with its own branding, UI, code and assets.
- The target feature scope is expanded and recorded in [PAGES_FEATURE_COMPLETENESS_CATALOG.md](../PAGES_FEATURE_COMPLETENESS_CATALOG.md). The interface structure is defined in [PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md](../PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md).
- All additions remain local-first. Microsoft-connected services and WordCraft's optional agent/server services are not copied into Pages.

## 2. Current Microsoft Word desktop feature surface

Microsoft's official desktop-versus-web feature comparison is useful because it distinguishes many capabilities that are available in desktop Word but absent or reduced in Word for the web. It lists, among others:

### Document design and layout
- Styles and templates.
- Advanced alignment, paragraph spacing, page colour, theme and watermark.
- Columns, ruler, gridlines and section breaks.
- Headers/footers, page numbers and page breaks.
- Pictures, screenshots, shapes, text boxes, WordArt-like effects, charts, SmartArt/models and embedded objects.
- Special characters, symbols and equations.
- Draw/ink functions and media insertion.
- Page and section-specific formatting.

### References and long documents
- Table of contents.
- Footnotes and endnotes.
- Citations and bibliography.
- Captions, cross-references and index-related workflows.

### Review and authoring
- Spelling and language tools, dictionary and thesaurus.
- Word count and Editor/proofing tools.
- Track Changes, comments, compare and merge revisions.
- Accessibility Checker and document accessibility features.
- Dictation and transcription.
- Read/immersive reading and dark mode.

### Mailings and developer-level capabilities
- Mail merge for letters, labels, envelopes and directories.
- Envelopes and labels.
- Content controls, macros and other developer features.
- Document restrictions and form-oriented workflows.

### Desktop-specific behaviours and output
- Offline viewing and authoring.
- Export to PDF.
- Print and print preview.
- Embedded objects and desktop-only table capabilities.
- Multiple document views and window controls.

**Brightdesk conclusion:** Pages should include this breadth in its target catalogue. Features must be added as working, tested workflows in a dependency-aware sequence; they must not be represented as implemented merely because they appear in a ribbon specification.

Primary source: [Microsoft Word features comparison: Word for the web vs desktop](https://support.microsoft.com/en-us/word/word-features-comparison-word-for-the-web-vs-desktop).

## 3. Specific Microsoft behaviour translated into Brightdesk requirements

### Ribbon and keyboard operation

Microsoft documents ribbon customisation, including adding/removing/reordering tabs and commands, hiding the ribbon and resetting customisation. Its keyboard reference documents access keys, tab movement, command traversal, tooltips, menu access, shortcut use and ribbon collapse.

Brightdesk requirements:
- A single stable local command registry.
- QAT, ribbon, command search, shortcuts and context menus share the same command IDs and execution logic.
- Keyboard access keys, visible focus, proper tab/group navigation and command tooltips.
- A two-pane Customize Ribbon editor: search available commands, preview the current tab/group tree, create/rename/reorder/remove custom tabs and groups, add/remove supported commands, hide/show eligible default tabs, keep File reachable, and reset the layout.
- A Customize Keyboard Shortcuts editor: browse commands, show current assignments, capture new combinations, assign/remove, identify conflicts before replacing them, protect essential editing shortcuts, and reset one/all.
- Keep customisation local and versioned. Explicit settings-file export/import is allowed after validating the file and previewing changes; no account sync or cloud profile.
- Use platform-specific defaults and conflict maps for Windows, macOS and Linux; test international keyboard layouts and IMEs.
- Customisation never exposes unimplemented or unsafe commands, scripts, macros, add-ins or shell actions.

Microsoft's custom-shortcut instructions are specifically documented for Word on Windows; the same support page warns that Mac/web steps and options differ. Brightdesk should provide one consistent cross-platform design with the correct native key mapping, not assume Microsoft's Windows dialog or shortcut set works unchanged on every OS.

Sources:
- [Customise the ribbon in Word](https://support.microsoft.com/en-us/word/customize-the-ribbon-in-word)
- [Keyboard shortcuts in Word](https://support.microsoft.com/en-us/accessibility/word/keyboard-shortcuts-in-word)
- [Customise keyboard shortcuts in Word](https://support.microsoft.com/en-us/word/customize-keyboard-shortcuts)
- [Customize the ribbon in Word](https://support.microsoft.com/en-us/word/customize-the-ribbon-in-word)
- [Customize keyboard shortcuts in Word](https://support.microsoft.com/en-us/word/customize-keyboard-shortcuts)
- [Quick Access Toolbar keyboard customisation](https://support.microsoft.com/en-au/accessibility/office-accessibility/use-a-keyboard-to-customize-the-quick-access-toolbar)


### Reusable content, AutoCorrect and translation

Microsoft's Quick Parts guidance describes saving selected text/graphics and document-property fields in a reusable gallery, then previewing, inserting, editing, replacing, renaming and deleting those building blocks. Its AutoFormat guidance documents controls for automatic bullets and numbering while typing. Word's Translate guidance offers selection and whole-document translation, but Microsoft Translator requires an internet connection and connected experiences. Brightdesk should reproduce the familiar task flow with local, explicitly installed resources only.

Brightdesk requirements:
- Provide a local Reusable Content gallery/manager for selected text, supported graphics, paragraph formatting and document-property fields; support categories, search, preview, insert, update, rename, delete and local export/import.
- Provide separate AutoCorrect and AutoFormat settings for replacement rules, smart punctuation and automatic lists; make every automatic modification undoable and explainable.
- Provide Translate Selection and Translate Document only when a licensed offline translation pack has passed language-specific quality and packaging tests. Preview before replacing a selection; create a separate translated document by default.
- Keep translation models separate from speech recognition, speech synthesis, proofing dictionaries and UI language packs. A model's coverage in one domain does not imply coverage in another.

Sources:
- [Use Quick Parts and AutoText in Word](https://support.microsoft.com/en-au/word/use-quick-parts-and-autotext-in-word-and-outlook)
- [Turn automatic bullets or numbering on or off](https://support.microsoft.com/en-us/word/turn-on-or-off-automatic-bullets-or-numbering-in-word)
- [Translate text into a different language](https://support.microsoft.com/en-au/office/languages/translate-text-into-a-different-language)

### Mail merge

Microsoft describes mail merge as a main document plus a data source and merge fields. Supported workflows include personalised letters, email, envelopes, labels and directories/catalogues, with record selection and field preview.

Brightdesk requirements:
- Use local CSV, supported XLSX ranges and local Brightdesk Lists/Database sources.
- Provide field mapping, sorting/filtering, preview and generation to separate editable documents or print output.
- Support envelope/label layouts and a small sample print before batch printing.
- Email is now in scope through the provider-neutral Email Delivery Service described in the following research section; this is not a Microsoft 365 integration.

Sources:
- [Use mail merge for bulk email, letters, labels and envelopes](https://support.microsoft.com/en-us/word/use-mail-merge-for-bulk-email-letters-labels-and-envelopes)
- [Mail merge with envelopes](https://support.microsoft.com/en-us/word/mail-merge-with-envelopes)

### Provider-neutral email delivery

Brightdesk now treats outbound email as a shared capability across all ten products, not as an Outlook or Microsoft 365 integration. Users connect an existing sender account directly with its provider; this does not create a Brightdesk account. The connected sender is the compatibility boundary, while any valid recipient email address may be used.

- Gmail: use the Gmail send API with the narrow send permission where feasible, or SMTP with OAuth2/XOAUTH2.
- Personal Outlook.com: use documented OAuth2/Modern Authentication SMTP submission where supported. This does not add OneDrive, SharePoint, Teams, Microsoft 365 storage or Office Add-ins.
- Other providers: support only documented secure TLS submission with modern authentication. Provider compatibility must be tested rather than assumed.
- All ten products share the same local compose/send service, secure OS credential storage, attachment checks, explicit preview and confirmation, and per-message result reporting.
- No inbox, contacts, calendar, Brightdesk mailbox/relay, background sending or customer-document upload to Brightdesk.
- Pages Mailings adds email as a Finish & Merge destination using local CSV/XLSX/Lists/Database sources, explicit recipient-field mapping, personalised subject/body fields, per-recipient preview and confirmed batches.

Sources:
- [Gmail API send](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send)
- [Gmail SMTP and OAuth2](https://developers.google.com/workspace/gmail/imap/imap-smtp)
- [Gmail XOAUTH2](https://developers.google.com/workspace/gmail/imap/xoauth2-protocol)
- [Outlook.com SMTP settings](https://support.microsoft.com/en-au/outlook/pop-imap-and-smtp-settings-for-outlook-com)
- [Microsoft OAuth for IMAP/POP/SMTP](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth)

The full Brightdesk-specific architecture, security boundaries and ten-product entry points are specified in [PAGES_EMAIL_INTEGRATION_AND_MAIL_MERGE_SPEC.md](../PAGES_EMAIL_INTEGRATION_AND_MAIL_MERGE_SPEC.md).

### Review and tracked changes

Microsoft documents Track Changes, inline or balloon revisions, display modes, previous/next change, reviewing pane, accept/reject selected/all changes, comments as a distinct system, and the distinction between hiding markup and accepting/rejecting it.

Brightdesk requirements:
- Treat comments and tracked revisions as separate document models.
- Support visible review modes and an accessible Reviewing pane.
- Print markup options must not mutate or delete saved revisions.
- Local document comparison must preserve both input documents.

Sources:
- [Track Changes in Word](https://support.microsoft.com/en-us/word/training/track-changes-in-word)
- [Track changes and comments](https://support.microsoft.com/en-us/word/track-changes-and-view-add-or-edit-comments)

### Section layout and page numbering

Microsoft uses section breaks to apply different columns, page orientation, headers/footers, page borders and numbering within one document. Page-number formats may restart or continue by section and may use different numbering schemes for front matter and body pages.

Brightdesk requirements:
- First-class section model, including next-page, continuous, odd-page and even-page breaks.
- Section-local page setup and header/footer linking.
- Page-number format and restart/continue state.
- True paginated layout and print-preview tests; manual page breaks alone do not meet the requirement.

Sources:
- [Insert a section break](https://support.microsoft.com/en-us/word/insert-a-section-break)
- [Use section breaks to change layout or formatting](https://support.microsoft.com/en-us/word/use-section-breaks-to-change-the-layout-or-formatting-in-one-section-of-your-word-document)
- [Customise page numbers and their formats in different sections](https://support.microsoft.com/en-us/word/customize-page-numbers-and-their-formats-in-different-word-document-sections)
- [Line and page breaks](https://support.microsoft.com/en-us/word/line-and-page-breaks)

### Print and output

Microsoft's print workflow combines preview and settings. It exposes page navigation, zoom, copy count and settings such as selected pages, orientation and other printer options. Track Changes guidance also explains that print markup is a separate setting; hiding revisions on paper does not remove the revisions from the document.

Brightdesk requirements:
- Dedicated File > Print view, with live pages and settings.
- Validated page-range parsing and printer capability detection.
- Print markup/comments on/off separately from the editor display.
- OS-native printer handoff, useful failure messages and cancellation before a job is irrevocably sent.
- One layout engine for canvas, preview, print and PDF.

Sources:
- [Print a document in Word for Windows](https://support.microsoft.com/en-us/word/print-a-document-in-word)
- [Printing and print preview](https://support.microsoft.com/en-us/office/printing-and-print-preview)
- [Track Changes in Word — print markup](https://support.microsoft.com/en-us/word/training/track-changes-in-word)



**Cross-platform print caveat:** Microsoft Word for Mac documents comma-separated page/range selections (for example, a single page plus a page range). The Electron `webContents.print()` API, however, documents that macOS honours only one `pageRanges` entry for direct printing. Brightdesk must not silently claim the same direct-print behaviour on macOS. Adjacent ranges can be combined into a single continuous range; disjoint ranges use the system print dialog, where the user must re-enter the selection because Pages does not forward its range field into that dialog.

Additional sources:
- [Print a document in Word for Mac](https://support.microsoft.com/en-au/word/print-a-document-in-word-for-mac)
- [Electron webContents.print() API](https://www.electronjs.org/docs/latest/api/web-contents/)

### Dictation and transcription

Microsoft's current Dictate help says dictation uses a microphone and a reliable internet connection and requires the user to be signed into Microsoft 365. Its privacy notes say speech utterances are sent to Microsoft to provide text results. This is not an acceptable implementation for Brightdesk's offline, account-free requirements.

Brightdesk requirements:
- Local streaming recognition only after a model has been explicitly installed and verified.
- Separate live dictation and local audio-file transcription.
- No remote speech service, network fallback, audio upload or automatic microphone activation.
- Show the active microphone and listening state, allow pause/resume/stop, preview partial speech and insert final speech as one undoable operation.
- Australian English is not supported until measured against an authorised en-AU corpus and packaged-app tests on all target OSes.
- Model licence/provenance is checked independently of engine licence.

Sources:
- [Dictate your documents in Microsoft Word](https://support.microsoft.com/en-au/word/dictate-your-documents-in-word-for-the-web)
- [Brightdesk offline speech engine evaluation](../PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md)
- [Brightdesk sherpa stack review PR #199](https://github.com/conz20/Brightdesk-Pages/pull/199)

### DOCX and Open XML

Word's Open XML documentation describes the document as a package with a main document part and related parts such as comments, document settings, endnotes, headers, footers, styles, numbering, relationships and media. Text itself is structured into blocks, paragraphs, runs and text elements.

Brightdesk requirements:
- Keep package parts, content types, relationships and unknown parts in the model.
- Do not reduce “DOCX opened” to “text extracted”.
- Extend editable source mappings in controlled slices.
- Preserve unsupported package parts where safe; warn before converting/loss.
- Build a legally usable fixture corpus and test open → inspect → edit → save → reopen with structural, relationship and rendered-output comparisons.
- Keep ZIP/XML limits, resource limits and malicious-package checks separate from format fidelity.

Sources:
- [Structure of a WordprocessingML document](https://learn.microsoft.com/en-us/office/open-xml/word/structure-of-a-wordprocessingml-document)
- [Microsoft Open XML documentation](https://learn.microsoft.com/en-us/office/open-xml/word/overview)

### Document Inspector, Compare/Combine and local history

Microsoft documents a **Document Inspector** workflow that finds hidden data and personal information before a document is shared. Its Word inspectors include comments, tracked-change revisions, document properties/personal information, headers/footers/watermarks, hidden text, custom XML and invisible objects. Microsoft warns that some information cannot be removed reliably and recommends inspecting a copy because removal may not be undoable.

Brightdesk requirements:
- Inspect a protected working copy, never the only original file.
- Report each category separately and distinguish detected, potentially present but not fully inspectable, removable, and report-only content.
- Cover comments, revisions, document properties/author details, hidden text, headers/footers, watermarks, invisible/off-page objects, custom XML, external relationships and embedded files where the format provides evidence.
- Require the user to review findings and explicitly approve removals by category. Re-inspect the result and report any remaining/unsupported items.
- Do not claim that a clean report proves there is no hidden information. Do not delete content automatically or make the action depend on Undo.

Microsoft's Compare and Combine workflow can compare two versions or merge two local revisions into a new document with revision marks; the source documents remain unchanged. Brightdesk should provide both operations as separate actions:
- **Compare:** create a separate comparison document with insertions/deletions and navigation.
- **Combine:** create a new document based on the chosen original, bringing in changes as tracked revisions for review.
- Keep both input documents unchanged and require an explicit destination for the result.

Microsoft documents recovery of unsaved and AutoRecovered content. Its SharePoint/OneDrive version history is a cloud service and is not a Brightdesk dependency. Brightdesk may add a local-only **Version History** as an original product feature: user-created checkpoints plus bounded local snapshots, preview/compare, and restore-as-new-copy. Keep it distinct from crash recovery, expose retention/storage limits and clear/delete controls, and never overwrite an original on restore.

Sources:
- [Microsoft Document Inspector: remove hidden data and personal information](https://support.microsoft.com/en-us/office/collab-files/remove-hidden-data-and-personal-information-by-inspecting-documents-presentations-or-workbooks)
- [Microsoft Compare and merge two versions of a document](https://support.microsoft.com/en-us/word/compare-and-merge-two-versions-of-a-document)
- [Microsoft Recover an earlier version of a Word file](https://support.microsoft.com/en-us/word/recover-an-earlier-version-of-a-word-file)

## 4. Current WordCraft position — 7 December 2026

WordCraft's latest stable release checked is [v0.20.2](https://github.com/storytold/wordcraft/releases/tag/v0.20.2), published on 7 December 2026. Its upstream README still calls the project alpha. Its target-app parity report and public readiness estimates have not been remeasured against the 7 December release, and the report still identifies real-world DOCX/page comparison as an outstanding evidence gap.

WordCraft's value to Pages is therefore:
- command registry and shared command execution;
- separation of model, layout, editor and format adapters;
- extensive DOCX part/relationship handling and test philosophy;
- ribbon organisation and contextual workflow ideas;
- editing, navigation, review and layout feature breadth.

Do not treat WordCraft command catalogue coverage as Word parity or release readiness. Do not import its engine as a plug-in; its Rust/egui architecture is different from Pages' Electron architecture. Do not reuse WordCraft/ArtCraft source, assets or branding.

Current upstream references:
- [WordCraft README and UI tour](https://github.com/storytold/wordcraft)
- [WordCraft v0.20.2 release](https://github.com/storytold/wordcraft/releases/tag/v0.20.2)
- [WordCraft roadmap](https://github.com/storytold/wordcraft/blob/main/ROADMAP.md)
- [WordCraft target-app parity report](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md)
- [WordCraft gap register](https://github.com/storytold/wordcraft/blob/main/docs/gaps.md)
- [WordCraft architecture](https://github.com/storytold/wordcraft/blob/main/docs/architecture.md)
- [WordCraft craft-ui migration tracker #8993](https://github.com/storytold/wordcraft/issues/8993)
- [WordCraft post-v0.20 bug tracker #8994](https://github.com/storytold/wordcraft/issues/8994)

## 5. Brightdesk implementation status checked

Pages main was still at commit c437f59f517570edf0c9552e65ee5f54dfaf903a when this research started. The major interface and dictation items described below are still on open pull requests or in research documentation, not on main.

- PR #184: familiar workspace specification and refreshed upstream handover; documentation branch.
- PR #185: Quick Access and accessible ribbon slice; open, not merged.
- PR #186: File backstage; open draft, branch needs reconciliation with the current #185 foundation.
- PR #187: Home font/paragraph controls; open draft, branch needs reconciliation.
- PRs #188–#191: command search, status bar, searchable Styles pane and custom-style model; dependent stack, not on main.
- PR #192: alternate custom Styles implementation; recorded full test run has four failures and must not be treated as validated.
- PRs #193–#196: editable Styles manager, keep-with-next pagination and Format Painter; stacked open work, not on main.
- PR #198: Electron 45.6.1 toolchain alignment; exact-head CI passed on its recorded commit, but it remains an open review and is not merged.
- PR #199: sherpa stack research; documentation only, no engine/model/runtime implementation.

An old successful exact-head workflow validates only that exact commit. Any rebase or additional commit needs new CI. Source tests do not prove native printer, microphone, screen-reader or installer behaviour.

## 6. Brightdesk-specific decisions from this research

| Microsoft/WordCraft concept | Brightdesk decision |
|---|---|
| Ribbon, Quick Access Toolbar, command search and keyboard access | Include with one original Brightdesk command registry |
| Draw/ink and contextual tabs | Include when the corresponding object model and device input are implemented |
| Mail merge, envelopes, labels and directories | Include using local CSV/XLSX/Lists/Database; no Outlook sending |
| Comments, revisions, compare and reviewing pane | Include as local document workflows; no co-authoring service |
| Accessibility checker, screen-reader support, reading mode | Include; test application UI and document accessibility separately |
| Spelling, grammar, thesaurus and language | Include local resources only; no cloud Editor |
| Dictation | Include as offline POC then production only after en-AU and native packaging acceptance |
| Audio transcription | Separate optional local feature; never conflate with dictation |
| Print/print preview/markup | Include with native print services and independent markup visibility |
| DOCX fidelity and embedded objects | Include incrementally with package preservation and explicit unsupported-feature handling |
| VBA, macros, ActiveX, arbitrary embedded code | Do not execute; future Brightdesk automation requires a separate secure design |
| Copilot and hosted AI | Excluded |
| Online templates, cloud storage, share links, co-authoring, accounts | Excluded |
| PDF editing/conversion | Excluded; PDF output remains supported |
| Zotero | Optional local integration only; not a runtime dependency |

## 7. Source list and review cadence

Sources are public Microsoft Support/Open XML documentation and WordCraft public repository materials listed above. Recheck official documentation and platform availability before implementation; Microsoft editions and platform features can differ. Record the accessed date, target OS and exact behaviour. Use current public sources as requirements evidence, not as a substitute for runtime acceptance.

A future research refresh should add only genuinely new capabilities or changed behaviour. It should not overwrite the evidence status of features already in the Pages implementation register.


## 8. Desktop feature comparison closure — 7 December 2026

A second pass against Microsoft's official desktop-versus-web comparison and Word help index identifies several desktop capabilities that are easy to miss when the interface is planned only around the main ribbon tabs. These are now explicit Brightdesk decisions and must remain visible in the feature catalogue or its exclusions.

| Microsoft capability or workflow | Brightdesk requirement / decision | Boundary and acceptance |
|---|---|---|
| Gridlines and document guides | Add optional non-printing gridlines/guides for page and object alignment | Separate from printed borders; toggle must not alter document content |
| Cover pages and reusable building blocks | Include original Brightdesk cover-page templates and local reusable content blocks | Local catalogue only; insert as editable content; never fetch online templates |
| Screen clipping and screenshots | Support explicit user-triggered OS capture/import for a selected region or window | Show the capture action and preview; never capture silently or upload screen contents |
| Signature lines | Support a simple printable signature-line object and local signature placeholder | Do not imply a legally verified digital-signature or certificate workflow |
| Embedded objects | Support only a documented, bounded set of safe embedded file/object types | Never execute embedded content; show type/size and activation boundary; preserve unsupported objects opaquely when safe |
| Table conversion and advanced table tools | Add text-to-table and table-to-text, sorting, repeat header rows, row/cell controls and table-specific contextual tabs | Keep semantic table structure, accessibility headers and DOCX round-trip tests |
| Braille and assistive technology | Treat supported screen-reader and refreshable-Braille workflows as an accessibility acceptance target | Verify actual Windows/macOS/Linux assistive-technology combinations; do not claim Braille support from semantic HTML alone |
| Immersive reading | Include a local reading workspace with adjustable text, columns, spacing and page colour | Keep it separate from document formatting; preserve editor caret and selection when entering/exiting |
| Translate selection/document | Provide only through an independently approved offline translation pack; selection preview with insert-copy or confirmed replace, whole-document output as a separate copy | Microsoft Translator currently requires an internet connection and connected experiences; Brightdesk uses no hosted translation, network fallback or document upload; test each language/locale and file structure independently |
| Password protection / restricted editing | Keep as a separately gated security feature, not an assumed checkbox in File | Do not implement weak custom encryption; require a dedicated threat model, format compatibility and recovery design before enabling |
| Macros, ActiveX and executable controls | Explicitly excluded from execution | May inspect/report or preserve inert content where safe; never execute VBA, ActiveX or arbitrary embedded scripts |
| Real-time co-authoring, cloud links and cloud version history | Explicitly excluded | Local compare/combine and local version checkpoints are the Brightdesk alternatives |
| Desktop print controls | Include copies, collation, duplex, pages-per-sheet, selected/ranged/odd/even pages and native driver properties where the OS exposes them | Capability-detect the selected printer; never show unsupported settings as active |
| Review markup in print | Include independent print-markup/comment controls | Printing without markup must not accept, reject, hide or delete revisions in the saved document |
| Multiple windows and document views | Include multiple local document windows and task-specific views where the editor model supports them | Each window has independent document identity, selection, save state and recovery; no stale status-bar values |

The Microsoft comparison is a capability inventory, not a command to reproduce every Microsoft service. Brightdesk keeps the useful desktop workflow while excluding account/cloud dependencies, hosted AI, Outlook delivery, unsafe executable content and PDF-to-editable conversion.

Sources:
- [Microsoft Word features comparison: desktop vs web](https://support.microsoft.com/en-au/word/word-features-comparison-word-for-the-web-vs-desktop)
- [Word help and learning: print, dictate, recover, mail merge and table of contents](https://support.microsoft.com/en-us/word/index)
- [Microsoft ribbon customisation](https://support.microsoft.com/en-us/word/customize-the-ribbon-in-word)
- [Microsoft Word navigation pane](https://support.microsoft.com/en-us/word/use-the-navigation-pane-in-word)
- [Microsoft Word keyboard shortcuts](https://support.microsoft.com/en-au/accessibility/word/keyboard-shortcuts-in-word)

These additions are requirements and exclusions only. Each positive capability still needs an implementation issue, exact-head tests, real Electron visual review and Windows/macOS/Linux acceptance before it can be called complete.


## 9. Additional desktop workflows checked against the current Microsoft feature inventory

The current Microsoft feature comparison also lists media insertion, GIF/emoji, document reuse, advanced reference tools and form/security features. These are not all ordinary text formatting commands, so they need explicit product decisions rather than being lost in a generic “Insert” or “Developer” label.

### Local media and visual content
- **Audio and video:** allow inserting a user-selected local media file as a bounded document object where the target file format and playback surface are supported. Show a poster/placeholder, file name, duration/type where available, alt description and playback controls. Never fetch media from a URL or stream from a remote source. If the file format cannot be safely embedded or previewed, insert a clearly labelled attachment/link only with the user's approval.
- **Animated GIFs and emoji:** support local GIF insertion and Unicode emoji. Preserve animation only in supported output/view paths; provide a static poster in print/PDF and a reduced-motion alternative. No online GIF/emoji gallery.
- **3D models and richer diagram objects:** keep as a P2/P3 capability. Support only bounded, documented formats and a safe renderer; no arbitrary external asset fetch. Provide original Brightdesk diagram/shape tools first.
- **Draw and ink:** include pen/highlighter/eraser, colour/width, touch/stylus input and undo. Handwriting-to-text or ink-to-shape conversion is a separate optional local recognition capability and must not be implied by drawing support.

### Reuse and source research
- **Reuse Files:** provide a local file picker to insert selected content from another supported local Pages/DOCX file, preserving only the structures that have verified import support. Preview the insertion and retain a source note where useful. No cloud file picker.
- **Researcher-like workflow:** provide a local source manager and citation workflow. A user may enter or import bibliographic details from a local file; do not reproduce Microsoft's online Researcher service or silently browse/upload document content. Any future network research feature requires a separate explicit user request and security/privacy design, not a Pages runtime dependency.
- **Table of Authorities:** add as a specialist long-document feature only after citation marking, categories, jurisdiction-specific formatting and generated-index updates have a validated model. It must be clearly labelled unavailable until that complete workflow exists.

### Forms, controls and document security
- **Content controls and fillable forms:** include plain-text, rich-text, date, checkbox, dropdown and repeating-section controls where the underlying DOCX format and accessibility model are verified. Support local form fill/save and a Brightdesk Forms connection through a versioned local contract. Do not execute scripts or macros.
- **Document protection:** password encryption and restricted editing remain gated by a separate threat model and interoperability/security review. Do not show active protection controls until the implementation has safe encryption, format compatibility, password recovery guidance and failure tests.
- **Comments:** consider local comment reactions and image attachments as P2 additions, with size limits, accessible alternatives and DOCX compatibility checks. These are not prerequisites for the first stable review workflow.

### Export and accessible distribution
- Provide accessible HTML and other approved local export formats only where the semantic structure and reading order are preserved. Investigate DAISY/accessible publication export as a separate P3 feasibility item; do not promise DAISY output until a supported format library, licence, navigation model and assistive-technology tests are approved.

Microsoft references:
- [Word desktop and web feature comparison](https://support.microsoft.com/en-au/word/word-features-comparison-word-for-the-web-vs-desktop)
- [Differences between Word in a browser and desktop Word](https://support.microsoft.com/en-us/word/differences-between-using-a-document-in-the-browser-and-in-word)
- [Word Help and Learning](https://support.microsoft.com/en-au/word/)

The feature comparison is periodically updated and may describe capabilities across multiple Word editions. Brightdesk should record the exact target workflow, not assume every Microsoft 365-only capability is present in every desktop edition.
