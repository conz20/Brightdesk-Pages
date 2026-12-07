# Brightdesk Pages — Familiar Desktop Workspace Specification

**Status:** Initial shell specification for issue [#183](https://github.com/conz20/Brightdesk-Pages/issues/183), expanded 7 December 2026. The complete target is defined in [PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md) and [PAGES_FEATURE_COMPLETENESS_CATALOG.md](PAGES_FEATURE_COMPLETENESS_CATALOG.md).  
**Product target:** Brightdesk Pages for Windows, macOS and Linux.  
**Primary workflow benchmark:** Microsoft Word desktop.  
**Supporting interaction/implementation reference:** WordCraft and its supplied Craft Wiki guides.  
**Research source set:** [WordCraft and Word reference analysis](research/wordcraft-and-word-reference-for-pages.md).

This specification defines the next visible product milestone. It describes the experience Pages should provide; it does not claim that unimplemented controls or workflows already work.

## 1. Design intent

Pages should feel immediately understandable to a person who has used a modern desktop word processor: a clear File area, quick common actions, task-based ribbon, a page-oriented document surface, navigation, and a useful status/zoom strip.

Use the familiar *workflow patterns*, not a pixel copy of Microsoft Word or WordCraft. Keep Brightdesk's original product identity, accent, iconography, typography, illustrations, wording, code and component design. Follow the canonical Brightdesk Suite design contract already used by the product.

The user should not have to learn a new interface just to perform everyday writing tasks. At the same time, every visible action must be real, clearly unavailable, or explicitly deferred. No decorative command that pretends to work.

## 2. Desktop workspace anatomy

The normal Pages workspace has five persistent horizontal/vertical regions:

1. **Application title area** — product/document identity, local save state and window-level actions.
2. **Quick Access Toolbar** — small set of common actions, initially Save, Undo and Redo.
3. **Ribbon** — File entry and task tabs, with commands grouped by task.
4. **Document work area** — optional navigation pane, horizontal ruler and page canvas.
5. **Status bar** — truthful page/word information, proofing language, view controls and zoom.

At desktop widths, keep the page canvas visually central and let the navigation pane and ribbon remain independently usable. At narrower window widths, scroll or overflow ribbon groups predictably; do not hide commands without an alternate route.

### 2.1 Title area and Quick Access Toolbar

- Display the current document name and a truthful saved/unsaved indicator.
- Keep the local-storage statement understandable without implying cloud sync.
- Place Save, Undo and Redo in a Quick Access Toolbar that is reachable by keyboard and screen reader.
- Do not make the Quick Access Toolbar customisable until commands have stable identifiers and a tested command registry.
- Keep Open, Save project and Export available through File; avoid duplicate competing primary buttons.
- Platform window controls remain native to the host operating system.

### 2.2 File / backstage

File opens a dedicated full-height workspace or backstage view rather than behaving like an ordinary formatting tab. Initial actions:

- New document
- Open local file
- Save
- Save As
- Save Brightdesk project
- Export (format and destination clearly shown)
- Print
- Document information

Settings/help can be reached from a clearly labelled secondary area. Recent files, if shown, must be local-only, user-clearable and must not reveal document contents in telemetry (there is no telemetry). No cloud locations, account prompts, online templates, subscription offers or upload destinations.

File actions must explain overwrite behaviour and preserve the original imported file unless the user explicitly chooses to replace it.

### 2.3 Ribbon information architecture

The first shell milestone should limit visible tabs to workflows Pages can genuinely support. This is not the final product tab set; the full target tab/group architecture, including Draw, Mailings, Developer and contextual object tabs, is defined in the complete [product experience blueprint](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md):

| Tab | Main purpose | First useful groups |
|---|---|---|
| Home | Everyday writing and editing | Clipboard, Font, Paragraph, Styles, Editing |
| Insert | Add document content | Pages, Table, Picture, Link, Header/Footer, Symbols |
| Layout | Page and paragraph layout | Page Setup, Margins, Orientation, Size, Paragraph, Arrange |
| Design | Document-wide appearance | Themes, Style Sets, Colours, Watermark, Page Background |
| References | Navigation and document references | Table of Contents, Footnotes, Citations, Captions |
| Review | Proofing and review | Proofing, Language, Word Count, Comments, Changes |
| View | Change the workspace view | Navigation, Ruler, Page Movement, Zoom, Focus |

File is the backstage entry, not a pretend formatting tab. Help is available through local command/help search and a clear Help destination. Add Draw, Mailings, Developer, Zotero or object-specific contextual tabs only when their workflows are implemented and tested. Do not show a tab simply because WordCraft or Word has one.

Ribbon behaviour:
- Selected tab has a clear visual indicator and correct accessible selected state.
- Tab movement and command traversal work by keyboard; focus is never trapped.
- Ribbon can collapse/expand and remembers the user's local preference.
- Groups have concise labels and consistent alignment; frequently used actions are visually easy to find.
- Commands expose tooltips, accessible names, disabled reasons and keyboard shortcuts where applicable.
- A local command search finds commands by name and synonym and can execute only a real, enabled command.
- Contextual tabs appear only when a supported object is selected; selection changes must not unexpectedly steal focus.
- Undo/Redo state reflects the editor history, not merely a decorative button state.

### 2.4 Document work area

- Use a neutral Brightdesk workspace around a white paper page with clear page edge, margin guides and restrained shadow.
- Keep the editing surface aligned to the page's actual paper size and margins.
- Support continuous multi-page flow and page breaks only to the extent proven by layout tests; never imply Word-perfect pagination prematurely.
- Keep the centimetre ruler aligned with the text area and page margins. Draggable indent/margin markers require keyboard-accessible alternatives.
- Navigation pane supports heading outline and Find & Replace. It can be shown/hidden without destroying selection or editor state.
- Keep zoom independent from actual document dimensions and provide a reliable reset to 100%.
- Use the same information hierarchy on all operating systems. Native file dialogs and keyboard conventions may vary.

### 2.5 Status bar

The status bar should be persistent at the bottom of the Pages workspace and display only values that can be calculated accurately:

- Page number and total pages, only when pagination is current.
- Word count, updated after edits.
- Proofing language, with a clear path to change it.
- View mode controls when those modes exist.
- Zoom percentage, decrement/increment controls and a slider with keyboard operation.

If page count is not yet reliable for a document, do not display a misleading total. Status values must be announced appropriately to assistive technology without speaking on every keystroke.

## 3. Visual language

- Follow the current canonical Brightdesk design tokens and Pages accent; do not hard-code a competing Word-like colour scheme.
- Use clear hierarchy, restrained borders, modest corner radii and consistent spacing.
- Use original Brightdesk SVG icons with a consistent stroke/filled treatment and text labels for unfamiliar or high-impact commands.
- Prefer real live previews for styles and document design presets.
- Distinguish the app chrome from the white page surface.
- Provide light and dark workspace themes without forcing the paper itself to become dark.
- Respect system text scaling, high contrast and reduced-motion preferences.
- Avoid dense icon-only command rows; tooltips supplement, not replace, visible labels.

## 4. Accessibility and interaction requirements

- All actions work by keyboard and pointer; keyboard shortcuts do not conflict with platform conventions.
- Provide visible focus indicators and logical focus order across title area, ribbon, navigation pane, editor and status bar.
- Use semantic buttons, tablists, tabs, labels and live status announcements.
- Support screen readers with concise names and truthful selected/expanded/disabled states.
- Respect reduced motion, OS high-contrast settings and text scaling.
- Do not rely on colour alone for active, selected, warning or disabled states.
- Ensure the editor can regain focus after a ribbon action and preserves the user's selection where the command requires it.
- Avoid focus loss when tabs rerender or navigation updates.

## 5. Delivery order

### Phase A — shell foundations
- Establish a command registry with stable command IDs, enabled/disabled state, labels, tooltips and keyboard shortcuts.
- Add Quick Access Toolbar and File/backstage.
- Consolidate title, document name and local save state.
- Add automated interaction tests for focus, keyboard use and file action routing.

### Phase B — ribbon
- Complete the Home groups and command search.
- Add collapse/expand and responsive overflow.
- Audit each tab against the parity matrix; hide or disable unsupported commands honestly.
- Add contextual tabs only after corresponding object models exist.

### Phase C — page workspace
- Refine paper canvas, margins, ruler, navigation and page boundaries.
- Add persistent status bar with accurate word/page counts, language and zoom.
- Add real Electron screenshot capture from GitHub-hosted runners where feasible. Do not make a private self-hosted Mac runner a required build dependency.

### Phase D — platform acceptance
- Verify Windows, macOS and Linux separately for keyboard conventions, dialogs, fonts, display scaling, printing, accessibility and focus.
- Keep native installer acceptance separate from source-level or unit-test success.
- Capture screenshots from the actual application, tied to exact source commit and platform.

## 6. Test and acceptance gates

- Unit tests for command registry, command search, tab state, collapse state, shortcut dispatch and status calculations.
- Integration tests for File actions, editor selection preservation, focus restoration, local recent-file handling and document save state.
- Accessibility checks for keyboard-only use, semantic roles/names/states, contrast, text scaling and reduced motion.
- Visual regression screenshots from the running Electron application; static stylesheet checks alone are insufficient.
- Manual/native acceptance on each supported desktop operating system.
- No visible command may be represented as working unless its behaviour is implemented and tested.
- All documents remain local; no customer document upload, cloud storage, account, subscription, telemetry, ads or hosted AI.

## 7. Current source baseline and known gaps

The inspected main workspace already has a basic ribbon tab strip (Home, Insert, Design, Layout, References, Review, View), grouped toolbar, title/local-save bar, navigation and Find & Replace pane, centimetre ruler, editor surface and zoom controls.

The following are not yet evidenced as complete in the inspected main UI: File/backstage, Quick Access Toolbar, persistent status bar, local command search, ribbon collapse/keyboard navigation, complete font/paragraph controls, contextual object tabs, true Word-style pagination, and full platform visual acceptance.

The source-level feature matrix remains authoritative for implemented/partial/missing product capabilities: [Microsoft Word parity matrix](MICROSOFT_WORD_PARITY_MATRIX.md). DOCX preservation and editing limitations remain tracked in [issue #163](https://github.com/conz20/Brightdesk-Pages/issues/163); this interface milestone is tracked in [issue #183](https://github.com/conz20/Brightdesk-Pages/issues/183).

## 8. Reference boundaries

- Microsoft Word is the primary benchmark for familiar user workflows and feature expectations.
- WordCraft is the supporting reference for ribbon organisation, contextual workflows, document model separation and DOCX handling.
- Craft Wiki is the help and documentation quality benchmark.
- Use the supplied references already recorded in the research plan; do not repeat research simply to recreate the same list.
- Build original Brightdesk implementation and artwork. Do not copy WordCraft code/assets or Microsoft's proprietary code, icons, screenshots or branding.


## 9. Full product scope extension — 7 December 2026

This document originally described the first familiar desktop shell milestone. It is now paired with a complete product experience specification so the shell does not become the ceiling of the Pages product.

Use the companion [PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md) as the master design reference for:
- the full File backstage/start page, QAT, ribbon and command registry;
- all target tabs and groups: Home, Insert, Draw, Design, Layout, References, Mailings, Review, View, Developer and Help;
- contextual tabs for tables, pictures, shapes, charts, headers/footers and equations;
- navigation, Styles, Clipboard, Selection, Comments/Review, Accessibility, Dictation and Transcription panes;
- page views, print preview, status bar and zoom;
- local Brightdesk Suite content/data integration;
- accessibility, language, high-DPI and Windows/macOS/Linux requirements.

The full target feature register is [PAGES_FEATURE_COMPLETENESS_CATALOG.md](PAGES_FEATURE_COMPLETENESS_CATALOG.md). Printing has its own acceptance specification in [PAGES_PRINT_AND_OUTPUT_SPEC.md](PAGES_PRINT_AND_OUTPUT_SPEC.md). Microsoft feature research and source decisions are recorded in [MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md](research/MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md).

The shell milestone remains a delivery sequence. It does not delete or defer requirements from the complete catalogue. Mailings, Draw, Developer, Accessibility Checker, reading modes, Track Changes, document comparison, advanced References, complete section pagination and local dictation must remain in the tracked target even if they ship in later tested slices.

**Status clarification:** the Pages main branch remains separate from these open implementation branches. The current QAT/ribbon, File/backstage, Home formatting, command-search, status-bar and Styles slices are not part of main until their respective PRs are integrated and their latest exact-head checks pass. Design-document updates do not implement the described UI.
