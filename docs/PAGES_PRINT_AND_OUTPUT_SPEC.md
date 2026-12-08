# Brightdesk Pages — printing, print preview and output specification

**Status:** Target product and engineering specification, 7 December 2026  
**Owner:** Brightdesk Pages  
**Related:** [Product experience blueprint](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md), [Feature completeness catalogue](PAGES_FEATURE_COMPLETENESS_CATALOG.md), [Microsoft Word parity matrix](MICROSOFT_WORD_PARITY_MATRIX.md)

Printing is a core desktop word-processing workflow, not a secondary export button. Pages must provide a trustworthy preview, native printer selection, complete page settings and predictable error/cancellation behaviour. The same pagination engine must drive the document canvas, preview, print and PDF output.

## 1. User journey

1. The user chooses File > Print or the supported keyboard shortcut.
2. Pages completes or refreshes pagination and shows the print workspace.
3. The user sees the first page and can navigate all pages without changing the document.
4. The user selects a printer or the OS print service, copies and print settings.
5. Pages validates the destination and settings before starting a job.
6. The user can cancel while the job is waiting or being prepared; once the OS has accepted/sent the job, Pages clearly reports that cancellation may no longer be possible.
7. On completion or error, the user can return to the document without losing selection or editing state.

Print must never begin merely because the user opens the preview.

## 2. Print workspace layout

### Left settings area
- Printer selector, default printer indication and printer availability.
- Printer Properties/Preferences entry where exposed by the host OS.
- Copies and collate.
- Page range.
- One-sided/two-sided (duplex) when the selected printer supports it.
- Colour or grayscale when the printer exposes the setting.
- Paper size, paper source/tray where exposed, portrait/landscape.
- Margins and scale/fit controls where application-managed.
- Pages per sheet.
- Print selection/current page/all pages and supported odd/even ranges.
- Print markup/comments/revisions controls.
- Optional reverse page order where available.
- Primary Print action and a clear Cancel/Back action.

### Right preview area
- Current page as the actual paginated output.
- Previous/next page buttons and page number field.
- Page count only while pagination is current.
- Zoom slider and fit-page/fit-width controls.
- Optional page thumbnails for long documents.
- Visible warning if the preview is stale or a page failed to paginate.
- The preview must never show an optimistic success state for unrendered pages.

## 3. Required print options

| Option | Expected behaviour |
|---|---|
| Printer | Enumerate available printers through the platform print service; show offline/unavailable state |
| Copies | Validate positive integer and pass to native spooler when supported |
| Collate | Preserve document page order for each copy; expose only when supported |
| All pages | Print entire document |
| Current page | Print page under the active caret/selection when pagination is current |
| Selection | Print only selected content only when the platform/export pipeline supports a faithful selection layout; otherwise disable with a reason |
| Custom page range | Accept validated lists and ranges (for example 1-3, 5, 8-10); reject malformed, reversed or out-of-range values before spooling |

| Sections | Where section-based page numbering is implemented, allow printed page ranges to be mapped to physical pages unambiguously |
| Odd/even pages | Filter the final physical page sequence, not the displayed page number label |
| Reverse order | Reverse the selected physical page sequence if the OS supports it |
| Orientation | Use page/section orientation from document layout unless the user explicitly selects a print-only override |
| Paper size | Match document page size or explicit print selection; warn on unsupported printer paper size |
| Scaling | No scaling, fit to printable area or percentage only when preview recalculates to match |
| Duplex | Expose only when the device/driver reports support; allow long-edge/short-edge if available |
| Pages per sheet | 1, 2, 4, 6, 9, 16 or supported host options; preview arrangement must match output |
| Colour/grayscale | Use printer capabilities; never imply colour output on a monochrome device |
| Print markup | Print visible Track Changes/comments markup or clean document; this is separate from on-screen display mode |
| Backgrounds | Document page backgrounds, watermark and shading must follow explicit print settings and user preview |
| Printer properties | Open OS-native property UI; return without losing Pages print settings |

**Platform-specific range safety:** Electron's `webContents.print()` API documents that macOS honours only one `pageRanges` entry. Brightdesk must not send multiple disjoint ranges to the macOS direct-print path and silently lose all but one. Adjacent entries may be coalesced into one continuous range. If separate ranges remain, stop the direct job with a clear explanation and offer the operating-system print dialog; the user must enter the range selection in that dialog because the Pages range field is not automatically carried over. Windows and Linux may use the validated list when the installed Electron/OS combination passes acceptance. Recheck the Electron API and actual packaged Electron version before changing this workaround.

Unsupported printer options must be hidden or disabled with a plain explanation, never shown as working but ignored.

## 4. Print markup and review output

Track Changes and comments must have separate on-screen and print visibility:
- A document can show markup on screen while printing the clean final text.
- A user can choose to print comments/revisions and their supported balloons/markup.
- Hiding markup for printing does not accept or reject revisions and does not delete comments.
- The preview must display the exact selected print markup mode.
- The print report/summary must identify whether markup was included.

Comments and tracked changes must not disappear from the saved document as a side effect of printing.

## 5. Pagination, fonts and layout fidelity

- The print preview, page canvas, exported PDF and actual print output use the same layout calculations.
- Font fallback is resolved consistently; missing fonts are reported before final output when they materially affect layout.
- Section breaks control orientation, margins, columns, headers/footers, page borders and numbering as supported by the document model.
- Header/footer placement, first/even/odd variants, page numbers and fields are rendered on the correct pages.
- Footnotes/endnotes, captions, table headings, anchored images and floating shapes must respect their layout anchors.
- Tables can flow across pages with repeatable header rows and documented row-splitting behaviour.
- Long paragraphs and table pagination must pass regression/golden tests before being described as Word-like.
- Print scaling must not silently clip text or reduce it below the selected scale.
- Background and border settings must be consistent with an explicit “print background” option.

## 6. PDF output

PDF generation is a supported output workflow:
- Export PDF from File > Export or File > Print > Save as PDF where the host supports it.
- Preserve page size, orientation, pagination, text selection, links and bookmarks where implemented.
- Embed/subset fonts where redistribution rights permit; do not embed restricted fonts.
- Preserve images and vector graphics at expected quality.
- Provide a clear destination, overwrite warning, progress, completion and failure state.
- PDF output must match the selected print range and print-markup options when initiated from Print.

Brightdesk Pages does not convert an input PDF to editable Pages/DOCX content. Safe read-only PDF attachment/preview, if later added, is a separate non-editable object workflow and must not be described as conversion.

## 7. OS-native behaviour and reliability

- **Windows:** native printer discovery/properties, spool submission, cancellation where possible, paper/tray/duplex capabilities and driver failure reporting.
- **macOS:** native print panel, paper/scale/duplex options, print queue handoff and correct universal application behaviour. Validate that disjoint multiple ranges are entered directly in the OS panel; the app's Pages field must not be represented as carried over. Direct Electron printing may use one effective range only.
- **Linux:** desktop print service integration, available printer enumeration, paper/duplex settings and clear handling of missing print services.
- Do not require shell environment variables or manual driver setup from the user.
- A slow or stalled printer driver must not freeze the editor or block the user from cancelling a waiting job.
- Print jobs should use isolated work where required so cancellation and shutdown are deterministic.
- Temp files must be private, bounded and cleaned after job completion/cancellation; logs must not contain document text.
- When the OS has already accepted a job, do not falsely report it as cancelled.
- Multiple jobs must not cross-contaminate printer settings or document content.

## 8. Accessibility and interaction

- The Print button, printer selector, copy count, range entry, duplex options, preview navigation and zoom are keyboard operable.
- Every control has a visible label and accessible name, state and disabled reason.
- Page change announcements are concise and do not announce every render or zoom movement.
- Errors identify the failed step and preserve the user's settings.
- Focus returns to the document or the prior control after leaving Print.
- High contrast, dark application chrome, display scaling and screen magnification are tested.
- Preview text remains readable at 200% UI scaling and on 4K displays.

## 9. Test plan and acceptance

### Automated tests
- Range parser: valid ranges, duplicates, whitespace, reversed/out-of-range ranges, oversized lists and malformed input.
- macOS direct-print regression: coalesce adjacent entries; reject multiple disjoint ranges with a clear error and verify the system-dialog route rather than silently printing only one range.
- Copies, collate, odd/even and reverse order mapping.
- Print markup selection independent from saved revision state.
- Section page-number mapping and physical page mapping.
- Preview and PDF export settings parity.
- Printer capability mapping and unavailable-printer state.
- Cancellation before spooling, during waiting and after spooler acceptance.
- Multiple jobs and concurrent document windows.
- Temp-file cleanup, disk-full and spooler error paths.
- No document text or audio is written to public logs.

### Visual tests
- Single page, multi-page, long paragraph, multi-page table, section orientation change, first/even/odd headers, footnotes, floating picture, watermark, borders, background shading and tracked-change markup.
- Compare actual app screenshot, print preview and PDF rendered pages.
- Screenshots must come from the running Electron application and be labelled with commit, OS, display scale and test fixture.

### Native platform acceptance
- Windows x64: printer discovery, properties, print range, duplex, cancel, output and recovery from driver failure.
- macOS universal: native print panel, paper handling, duplex, PDF save and queue handoff on x64 and arm64.
- Linux x64: print service detection, available printers, PDF output, duplex where supported and no manual environment-variable setup.
- Physical-printer testing is recommended on at least one representative device per OS where hardware is available; virtual output alone does not prove physical margins, duplex or tray handling.

### Completion rule
Printing is complete only when page layout, preview and output match on each supported OS and native failure/cancellation cases have passed. A working File > Print button or generated PDF alone is not acceptance.


## 10. Current Electron range compatibility note — 7 December 2026

The Pages repository currently pins Electron 45.6.0. The Electron API reference states that `pageRanges` entries are zero-based, inclusive at both ends, and that **on macOS only one range is honoured**. This affects the app's direct `webContents.print()` API; it is not a reason to claim the native dialog is incapable of taking a multi-range selection.

Implementation rule: parse and validate the full user entry; coalesce immediately adjacent ranges; on macOS, never submit more than one resulting range to a direct job. If more than one disjoint range remains, return to the Print workspace with an explanatory error and let the user open the OS print dialog and re-enter the selection there. The system-dialog route must explicitly tell the user that the Pages text field is not forwarded. Retest this behaviour against the exact packaged Electron version on both macOS architectures before changing it.

References: [Electron `webContents.print()` API](https://www.electronjs.org/docs/latest/api/web-contents/); [Microsoft Word for Mac — Print a document](https://support.microsoft.com/en-au/word/print-a-document-in-word-for-mac).


## 11. Current implementation boundary — 8 December 2026

The Print Backstage and capability work is progressing across several open, unmerged feature branches:

- [PR #220](https://github.com/conz20/Brightdesk-Pages/pull/220) combines the Start/Recent workspace and initial Print Backstage from #209 with local custom character Styles. Its validation bridge recorded **659 tests, 657 passed, 0 failed, 2 skipped**.
- [PR #226](https://github.com/conz20/Brightdesk-Pages/pull/226) adds capability-aware direct-print gating and was validated at **671 tests, 669 passed, 0 failed, 2 skipped**.
- [PR #227](https://github.com/conz20/Brightdesk-Pages/pull/227) adds the Linux IPP capability boundary and was validated at **656 tests, 654 passed, 0 failed, 2 skipped**.
- [PR #229](https://github.com/conz20/Brightdesk-Pages/pull/229) adds Windows/macOS native capability providers. Exact head `216de71044d630920281e289fb7360f0d33bcfe3` passed **677 tests, 675 passed, 0 failed, 2 skipped**. The Windows PowerShell helper probe and macOS universal CUPS helper build/self-test both passed on GitHub-hosted runners. README freshness and archive validation also passed.

The capability providers are deliberately platform-specific:

- **Linux:** use explicit, allow-listed IPP supported attributes from the installed queue.
- **Windows:** use `System.Printing.LocalPrintServer` and `PrintQueue.GetPrintCapabilities()`; load the documented `System.Printing` and `ReachFramework` assemblies. The provider returns only bounded, allow-listed capability values.
- **macOS:** use the CUPS destination/IPP capability APIs and return only allow-listed supported attributes.
- **All platforms:** do not infer support from printer names, descriptions, URIs or vendor strings. Keep absent, malformed or unavailable values unknown; block unsupported non-default direct-print options and offer the OS print dialog. Never expose raw printer/device metadata to the renderer.

**Integration status:** [PR #230](https://github.com/conz20/Brightdesk-Pages/pull/230) has now merged the native provider branch into the Print Backstage/custom-character-Styles feature branch in PR #220. Combined feature head: `8af12de3cd93f12a10ad63c99e2a0f50e0515011`. [Validation-only PR #231](https://github.com/conz20/Brightdesk-Pages/pull/231) is running the full suite and platform helper checks against that exact combined tree. The combined exact-head run passed 686 tests (684 passed, 0 failed, 2 skipped); Windows System.Printing validation and the macOS CUPS helper build/self-test both passed. README freshness and archive validation passed. The combined feature branch remains separate from `main`.

The following target requirements remain incomplete and are tracked in [issue #215](https://github.com/conz20/Brightdesk-Pages/issues/215):

- Print-only paper-size/orientation overrides, margins and scaling that leave document page settings unchanged and cause the preview to reflow accurately.
- Current-page, selection, odd/even physical page and reverse-order controls where the native/layout pipeline can support them faithfully.
- Previous/next/page-number navigation, zoom/fit controls and stale/failed page-preview states.
- Print comments/revisions markup independently from editor visibility.
- Real Windows/macOS/Linux printer-driver acceptance, packaged installer tests, and a true preview-to-PDF-to-printer output comparison.

The helper CI checks validate code paths without requiring a physical printer; they are not proof of real-driver compatibility or full Word print parity. Keep the OS print dialog as the safe escape route for printer-specific settings; do not claim that Pages' own settings are carried into it unless verified.
