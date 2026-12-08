# WordCraft upstream snapshot and Brightdesk Pages continuation

**Assessment baseline:** 7 December 2026, 17:15 Australia/Sydney; live-state correction checked 8 December 2026, 12:31 Australia/Sydney  
**Purpose:** Record the latest verified WordCraft baseline and the current Brightdesk Pages continuation point.  
**Scope:** Upstream research only; Brightdesk implementation work remains in the Pages pull requests below.

## 1. Current WordCraft upstream snapshot

Repository: [storytold/wordcraft](https://github.com/storytold/wordcraft)

- Latest upstream main checked: [7350982fed2e5c30ca18d914a4ce638538f777b6](https://github.com/storytold/wordcraft/commit/7350982fed2e5c30ca18d914a4ce638538f777b6), committed 7 December 2026 at 06:56:58 UTC.
- Latest non-prerelease release: [v0.20.2](https://github.com/storytold/wordcraft/releases/tag/v0.20.2), published 7 December 2026 at 03:43 UTC. The previous handover's v0.20.1 release reference is now superseded.
- The v0.20.2 release notes include desktop browser-image paste, clipboard-pixel paste when rich formats have no content, tracked-change hover details, Windows maximize/full-screen restoration, comment-thread resolution, review/caret fixes, font-fallback checks and PDF link reading order. See the release notes for the full change list.
- The GitHub comparison from the v0.20.2 release target (683cf4f8c89b7cad951f6189aa57696f8acd20a4) to the current main commit reports diverged (34 commits ahead, 12 behind). Keep the release-tag and current-main snapshots distinct; do not assume a simple fast-forward relationship.
- The current README explicitly labels WordCraft **alpha**. The latest release does not make it a beta or establish complete Microsoft Word compatibility.
- The README describes approximately 60% readiness for real work, 55% for a typical professional's weekly work and 63% for everyday essentials. These are the project's estimates, not independent measurements.
- The detailed [target-app parity report](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md) is still dated 28 November 2026 and reports 510/522 (97.7%) ribbon/menu catalogue coverage. It has not been remeasured against v0.20.2. The README separately lists 422 command IDs and rounds catalogue coverage to 97%; those are different counts and must not be presented as one current parity measurement.
- The README's beta gates still include testing with real-world DOCX files, round-trip retention of charts and SmartArt, closer pagination fidelity, a stability sweep and native printing. The parity report says its real-world page-by-page DOCX comparison was not done because no legally usable corpus was available.
- The two major open trackers remain open: [#8993 — craft-ui port regressions and audit items](https://github.com/storytold/wordcraft/issues/8993) and [#8994 — bugs reported since v0.20.0](https://github.com/storytold/wordcraft/issues/8994).

### Recent upstream reports — not all verified against v0.20.2

These issues were open when checked on 7 December. Filing an issue is not proof that the behaviour reproduces in the latest release.

| Issue | Report | Date/version qualification |
|---|---|---|
| [#10006](https://github.com/storytold/wordcraft/issues/10006) | Typing performance: one pass per key frame | Opened after v0.20.2; performance report, not independently reproduced |
| [#10004](https://github.com/storytold/wordcraft/issues/10004) | Right-to-left paragraph direction buttons display conditionally | Opened after v0.20.2; current UI bug report |
| [#10000](https://github.com/storytold/wordcraft/issues/10000) | Merge Formatting drops bold/italic from pasted fields and inline objects | Opened after v0.20.2; formatting regression report |
| [#9999](https://github.com/storytold/wordcraft/issues/9999) | WordCraft benchmarked in neurotic_docx_bench 2026-12 | Open benchmark/infra discussion; not a product defect by itself |
| [#9986](https://github.com/storytold/wordcraft/issues/9986) | 4K display problem | Filed after v0.20.2; still requires maintainer triage/reproduction |
| [#9984](https://github.com/storytold/wordcraft/issues/9984) | Text-box typing triggers repeated whole-document scans | Opened after v0.20.2; performance report |
| [#9976](https://github.com/storytold/wordcraft/issues/9976) | Dictate capsule clearance check covers only part of the capsule | Opened after v0.20.2; test/visual regression report |
| [#9975](https://github.com/storytold/wordcraft/issues/9975) | Bibliography sources have no translator field | Open missing-feature report |
| [#9971](https://github.com/storytold/wordcraft/issues/9971) | Japanese kinsoku compatibility-mode behaviour differs from Word | Filed before v0.20.2; specific to compatibility mode 14 |
| [#9964](https://github.com/storytold/wordcraft/issues/9964) | Print-preview accuracy comparison with an older 19.01 build | Filed before v0.20.2; needs controlled reproduction on v0.20.2 |
| [#9954](https://github.com/storytold/wordcraft/issues/9954) | Editing/moving an image can jump the page to the top | Report names v0.20.1; predates v0.20.2 |
| [#9949](https://github.com/storytold/wordcraft/issues/9949) | Tables | Open missing-feature / needs-decision discussion; assess scope, not a reproduced regression |
| [#9948](https://github.com/storytold/wordcraft/issues/9948) | Text boxes | Open missing-feature / needs-decision discussion; assess scope, not a reproduced regression |

Use WordCraft's observed workflows and public format behaviour as research only. Do not import WordCraft or ArtCraft code, logos, screenshots, fonts, illustrations or distinctive wording. Its MIT/Apache code licence does not automatically license every model, font, image or other asset. Recreate useful interaction patterns with original Brightdesk design and implementation.

## 2. Microsoft Word is the primary workflow benchmark

Microsoft Word desktop is the primary reference for familiar document workflows and feature expectations. WordCraft is the secondary reference for interaction ideas, document-model separation and engineering lessons. The Pages specification in [PAGES_WORD_STYLE_WORKSPACE_SPEC.md](PAGES_WORD_STYLE_WORKSPACE_SPEC.md) and [MICROSOFT_WORD_PARITY_MATRIX.md](MICROSOFT_WORD_PARITY_MATRIX.md) defines the Brightdesk interpretation.

The goal is not to clone either application's appearance or copy code. Brightdesk Pages must keep its own identity, icons, typography, layouts, language and implementation. A command should appear active only when it works and has appropriate tests; otherwise it must be clearly unavailable or deferred.

Microsoft's public Word feature comparison also distinguishes desktop from web capabilities. Microsoft Dictate currently has an internet/sign-in requirement, so it is not an offline implementation source for Brightdesk. Brightdesk's planned offline dictation remains its own local feature and acceptance path.

## 3. Brightdesk Pages main-branch baseline

The Pages `main` branch checked for this handoff is [`c437f59f517570edf0c9552e65ee5f54dfaf903a`](https://github.com/conz20/Brightdesk-Pages/commit/c437f59f517570edf0c9552e65ee5f54dfaf903a). It has not advanced to include the open feature pull requests below.

Main contains the initial loss-aware DOCX foundation: bounded package inspection, an OPC inventory and relationship checks, retained source-package handling, a read-only WordprocessingML source model, strict paragraph mapping and a restricted copy-on-write text-edit/export path. The supported edit path is deliberately narrow. It is not full DOCX round-trip parity and does not mean complex tables, lists, sections, graphics, comments, revisions or fields are generally editable.

Main also contains the first Pages foundations: local recovery of the active Pages document, outline navigation, Find & Replace, page-size/ruler foundations, block-level multi-page flow, initial design presets, linked table of contents, dark application chrome and local Read Aloud. The open PRs extend the visible workspace and formatting commands, but none should be described as part of main until integrated.

Important remaining product-level evidence:
- Long paragraphs and tables are not yet split and paginated with full Word fidelity.
- The DOCX implementation still needs a legally usable interoperability corpus and open/edit/save/reopen comparison.
- Live Electron visual review, screen-reader acceptance and native Windows/macOS/Linux acceptance are not established by unit tests alone.
- Multi-document/crash recovery, printing and offline dictation still need their own acceptance work.

## 4. Current Brightdesk Pages pull-request status

Status below was checked against the live pull requests, their branch refs and exact-head workflow runs on 7 December 2026.

| Work | Verified state | Remaining action |
|---|---|---|
| [#184 — familiar workspace specification](https://github.com/conz20/Brightdesk-Pages/pull/184) | Open, ready for review; docs-only; 11 files, 2,467 additions / 23 deletions at head `5145197b2fd2d256a165055b79289f9d88e92680` | Exact-head Pages checks passed, README freshness passed, archive validation passed; installer/release jobs skipped because this PR contains documentation only. Review and merge only through the normal PR process; no runtime features are implemented by this PR |
| [#185–#190 — ribbon, backstage, Home formatting, command search, status bar and searchable Styles](https://github.com/conz20/Brightdesk-Pages/pulls) | Open, ready for review; recorded exact-head Pages, README and archive checks passed; #190 passed 580 tests, 0 failed, 2 skipped | All remain unmerged; real Electron, keyboard/screen-reader and native-platform acceptance remains open |
| [#191–#196 — earlier custom-style and Format Painter branches](https://github.com/conz20/Brightdesk-Pages/pulls) | Closed unmerged. Their branches followed the old #191 route and are no longer canonical; #192 had four test failures | Do not reopen or merge these stale branches. Useful work was rebuilt on #201–#207 |
| [#201 — replacement custom paragraph-style model](https://github.com/conz20/Brightdesk-Pages/pull/201) | Open draft based on #190; exact-head Pages, README and archive checks passed | Remains a separate model foundation in the draft stack; DOCX style mapping/round-trip is still open |
| [#202 — editable custom paragraph Styles manager](https://github.com/conz20/Brightdesk-Pages/pull/202) | Open draft on #201; exact-head checks passed: 594 tests, 0 failed, 2 skipped, plus README/archive | Native UI, Undo/Redo, screen-reader and DOCX interoperability remain open |
| [#203 — keep headings with following content](https://github.com/conz20/Brightdesk-Pages/pull/203) | Open draft on #202; exact-head checks passed: 597 tests, 0 failed, 2 skipped, plus README/archive | Long paragraph and table pagination remain whole-block and are not solved by this slice |
| [#204 — paragraph Format Painter](https://github.com/conz20/Brightdesk-Pages/pull/204) | Open draft on #203; exact-head checks passed: 603 tests, 0 failed, 2 skipped, plus README/archive | Repeat operation, native Undo/Redo and platform acceptance remain open |
| [#205 — selected-text Format Painter](https://github.com/conz20/Brightdesk-Pages/pull/205) | Open draft on #204; exact-head checks passed: 606 tests, 0 failed, 2 skipped, plus README/archive | Captures supported formatting from the source selection's anchor text; mixed-run formatting is not preserved |
| [#206 — DOCX warning for custom paragraph styles](https://github.com/conz20/Brightdesk-Pages/pull/206) | Open draft on #205; exact-head checks passed: 610 tests, 0 failed, 2 skipped, plus README/archive | DOCX style mapping/round-trip remains unimplemented; cancel-first warning is the current protection |
| [#207 — create paragraph style from selection](https://github.com/conz20/Brightdesk-Pages/pull/207) | Open draft on #206; exact-head checks passed: 614 tests, 0 failed, 2 skipped, plus README/archive | Captures approved paragraph properties into a reviewable form; does not automatically create the style |
| [#210 — local custom character Styles](https://github.com/conz20/Brightdesk-Pages/pull/210) | Open draft on #207; exact head 53b17b60d5bff9fea14e2bbe0bc46f8cf2e0776c passed 623 tests, 0 failed, 2 skipped, plus README freshness and archive checks. Four commits ahead, zero behind #207 | Basic selected-text character styles are under review; DOCX mapping, Undo/Redo, native UI/accessibility and Windows/macOS/Linux acceptance remain open |
| [#208 — duplicate custom Styles draft](https://github.com/conz20/Brightdesk-Pages/pull/208) | Closed unmerged as a duplicate; it is not part of the canonical feature stack | No action; do not revive |
| [#209 — Word-style Start and native Print Backstage](https://github.com/conz20/Brightdesk-Pages/pull/209) | Open draft; directly stacked on #207; exact head `bd3ccb3c18052d175cdb3b3cb7bc043c409da34e`; GitHub compare confirms 30 commits ahead and zero behind #207; after retarget, its diff is 13 files (1,259 additions / 48 deletions) | Exact-head Pages tests passed: 638 passed, 0 failed, 2 skipped; README and archive validation passed; installer/release jobs skipped. Still requires real Electron visual/keyboard/screen-reader and native Windows/macOS/Linux printer acceptance |
| [#198 — Electron 45.6.1 alignment](https://github.com/conz20/Brightdesk-Pages/pull/198) | Open, ready for review; exact-head tests passed (528 passed, 0 failed, 2 skipped), README/archive/dependency-lock checks passed | Review through the normal PR process; no native installer or release is claimed |
| [#199 — sherpa offline-dictation research](https://github.com/conz20/Brightdesk-Pages/pull/199) | Open, ready for review; exact-head Pages, README and archive checks passed | Documentation only; no engine or model has been integrated |

### Stack dependency detail

The current feature stack is:

#185 → #186 → #187 → #188 → #189 → #190 → #201 → #202 → #203 → #204 → #205 → #206 → #207 → #210

PR #201 is based on the validated #190 Styles-pane head. PR #202 adds the editable local paragraph Styles manager. PR #203 adds keep-with-next pagination, #204/#205 add paragraph and selected-text Format Painter, #206 adds the cancel-first DOCX warning for custom paragraph styles, #207 adds New style from selection and optional paragraph background colour, and #210 adds local custom character styles. The exact current #210 head is four commits ahead and zero behind #207.

PRs #191–#196 are closed unmerged. Their older branches are no longer active dependencies. PR #192's alternate editor had four test failures. PR #208 was a duplicate draft and is also closed unmerged.

PR #198 and PR #199 are separate main-based review items, not part of the stacked editor branch. PR #209 is now a direct continuation of #207 and contains the new Start/Recent and native Print work. PR #184 is the documentation/research branch. No PR in this feature stack is merged into main.



The test counts above apply only to the exact commit that was tested. Any rebase, conflict resolution or new commit requires fresh exact-head validation. A green source test suite does not prove native installation, printing, visual correctness or screen-reader acceptance.

## 5. Offline dictation: research decision, not implementation

Issue [#166](https://github.com/conz20/Brightdesk-Pages/issues/166) remains open. The companion research in [#199](https://github.com/conz20/Brightdesk-Pages/pull/199) selects sherpa-onnx as the first proof-of-concept candidate; sherpa-ncnn is a fallback/comparison only. k2 is supporting research/training infrastructure, and ZipVoice is text-to-speech rather than dictation. Do not bundle either as part of the live ASR runtime by default.

The Pages acceptance gates still include:
- Australian-English accuracy (WER/CER) on an authorised fixed test subset;
- first-partial/final latency, real-time factor, CPU, memory and model-load time;
- microphone grant/deny/revoke, device loss, switching, pause/resume/stop and shutdown;
- final text insertion at the saved caret/selection as one undoable transaction;
- successful recognition with outbound network blocked after the model has been installed;
- actual Electron package tests on Windows x64, macOS x64/arm64 and Linux x64;
- separate model-weight, tokenizer, corpus-provenance and redistribution licence review.

Do not add a production dependency or model weights to Pages until those gates pass. Live dictation, audio-file transcription and Read Aloud remain separate features.

## 6. Recommended continuation order

1. Keep PR #198's successful exact-head toolchain result and PR #199's offline-dictation research as separate review items; do not merge or publish either automatically.
2. Review the coherent #185 → #186 → #187 → #188 → #189 → #190 workspace stack through the normal PR process. Its historical exact-head checks do not replace live Electron visual, keyboard, screen-reader or native OS acceptance.
3. Continue the canonical Styles branch in dependency order: #201 model → #202 editable paragraph Styles → #203 keep-with-next → #204 paragraph Format Painter → #205 selected-text Format Painter → #206 DOCX warning → #207 create paragraph style from selection → #210 custom character Styles. The old #191–#196 branches are closed unmerged; #192 had four test failures; duplicate #208 is closed. Do not revive those branches.
4. Complete Styles acceptance: verify selection retention, custom-style inheritance, delete dependencies, Undo/Redo, local recovery, keyboard focus and screen-reader names/states. Add linked styles, Style Inspector and richer character effects only as separately tested slices.
5. Implement real DOCX style mapping and open/edit/save/reopen fixtures. Used custom paragraph and character styles currently trigger a cancel-first conversion warning; do not claim DOCX style round-trip.
6. Capture and inspect the real Electron workspace. Test File, Home, Review, References, Design, Layout and dark mode; keyboard-only focus; screen-reader names/states; zoom/text scaling; reduced motion; and real document save/reopen behaviour.
7. Continue true paragraph/table pagination, sections, tables, headers/footers, review markup and references. Complete offline dictation proof-of-concept and native print/platform acceptance without hosted AI, cloud document storage, telemetry, accounts or a self-hosted Mac runner dependency.

## 7. Completion rules

Record each capability separately as:
- implemented on main;
- present only on an open pull request;
- automated tests passed at an exact commit;
- visually inspected in the running Electron product;
- accepted on Windows, macOS and Linux;
- interoperable through open/edit/save/reopen DOCX fixtures.

Do not claim full Word compatibility, complete DOCX fidelity, offline dictation or cross-platform acceptance until the matching evidence exists. Preserve Brightdesk's fixed ten-product scope, original branding and all existing local-first, privacy and release-approval rules.


## 8. Expanded Pages requirements added — 7 December 2026

The handover has now been expanded from a shell-only review into the complete Word desktop feature and integration target:

- [PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md) — full File backstage, QAT, ribbon tabs/groups, contextual tabs, navigation/task panes, canvas, status bar, voice, accessibility and local suite integration.
- [PAGES_FEATURE_COMPLETENESS_CATALOG.md](PAGES_FEATURE_COMPLETENESS_CATALOG.md) — complete feature register and acceptance expectations across editing, styles, tables, objects, pagination, References, Mailings, Review, reading, proofing, dictation, transcription, printing and interoperability.
- [PAGES_PRINT_AND_OUTPUT_SPEC.md](PAGES_PRINT_AND_OUTPUT_SPEC.md) — dedicated print preview, page ranges, native printer options, markup, PDF output, cancellation and cross-platform acceptance.
- [research/MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md](research/MICROSOFT_WORD_DESKTOP_REFERENCE_2026-12-07.md) — official Microsoft desktop comparison, ribbon/keyboard, mail merge, review, section layout, print and dictation behaviours with Brightdesk-specific decisions.
- [PAGES_USER_HELP_CONTENT_PLAN.md](PAGES_USER_HELP_CONTENT_PLAN.md) — offline customer Help structure, onboarding topics, article standards, screenshots and release accuracy checks.
- Document Inspector, Compare/Combine and Brightdesk-local Version History are explicitly included in the blueprint, feature catalogue and Help plan. Inspector works on a copy and never silently removes data; Compare/Combine creates a new file and preserves both originals; local version checkpoints are separate from crash recovery and do not use cloud sync.
- [MICROSOFT_WORD_PARITY_MATRIX.md](MICROSOFT_WORD_PARITY_MATRIX.md) and [WORDCRAFT_PARITY_PLAN.md](WORDCRAFT_PARITY_PLAN.md) have been expanded to link and preserve this catalogue.
- [Issue #200 — complete Word desktop feature set and Brightdesk integration scope](https://github.com/conz20/Brightdesk-Pages/issues/200) is the new umbrella tracking item. Existing #183, #163 and #166 remain the focused shell, DOCX and offline dictation workstreams.

These are documentation and planning additions on the #184 documentation branch. They do not implement the listed runtime features, merge the existing PR stack or change the Pages main branch.

The final product target intentionally includes features beyond the current shell milestone: Draw/ink, Mailings, document accessibility checking, reading modes, comments and tracked revisions, local compare, advanced References, section-aware pagination, native printing/preview, offline dictation, separate audio transcription, safe Developer/content-control workflows and local Brightdesk Suite integrations. See the feature catalogue for exact boundaries and acceptance rules.

The user experience remains local-first. Cloud storage/co-authoring, hosted AI/Copilot, Office Add-ins, accounts, telemetry, advertisements, PDF-to-editable conversion and execution of VBA/ActiveX/arbitrary embedded scripts remain outside Brightdesk scope. The original 7 December email exclusion is superseded by the user's 8 December approval of provider-neutral email sending through existing sender accounts; the updated boundary is recorded in issue #241 and PR #247. No Microsoft 365 integration or Brightdesk mailbox is included.


## 9. Live PR and validation refresh — 7 December 2026

The following state was checked against GitHub after the expanded requirements work:

| Work | Current state | Validation / next action |
|---|---|---|
| #184 documentation branch | Open, ready for review; documentation-only branch with the final 7 December handover refresh | Recheck README freshness and archive validation on this final documentation head |
| #185–#190 workspace stack | Open, ready for review | Recorded exact-head checks passed; native visual, keyboard/screen-reader and OS acceptance remain open |
| #191–#196 stale Styles branches | Closed unmerged | Their work was superseded by the #201–#210 route; do not revive |
| #201 custom paragraph-style model | Open draft on #190 | Exact-head Pages/README/archive checks passed |
| #202–#207 paragraph Styles, pagination and Format Painter | Open drafts, correctly stacked in order | Recorded exact-head checks: 594, 597, 603, 606, 610 and 614 passed respectively; all had 0 failures and 2 skips, plus README/archive checks |
| #210 custom character Styles | Open draft, four commits ahead and zero behind #207 | Exact head 53b17b60d5bff9fea14e2bbe0bc46f8cf2e0776c: 623 passed, 0 failed, 2 skipped; README freshness and archive checks passed |
| #208 duplicate draft | Closed unmerged | No action; it is not part of the canonical stack |
| #198 Electron 45.6.1 | Open, ready for review | Recorded exact-head Pages, README, archive and dependency-lock checks succeeded |
| #199 offline dictation research | Open, ready for review | Documentation only; no engine or model implementation |

The #190 repair changed only the two outdated test expectations: one now verifies the current focus/selection restoration sequence, and the other verifies the current PAGES_BUILT_IN_STYLES array definition. The first repair commit still failed because its test string used a literal backslash-n; that was corrected in the next commit. The final exact-head run then passed with 580/582 tests and two skips.

**Stack decision:** Continue only on #185 → #186 → #187 → #188 → #189 → #190 → #201 → #202 → #203 → #204 → #205 → #206 → #207 → #210. The old #191–#196 branches are closed and superseded. PR #210 is the current draft for selected-text character styles. Do not merge or publish the stack while it remains in draft and native/format acceptance is outstanding.

Repeated failures of .github/workflows/brightdesk-private-maintenance.yml were observed on push events from these feature/document branches, including the current character-style branch. Those failures are separate from Pages product validation workflows; their cause has not been established. Do not treat them as product-test failures or claim the private maintenance workflow passed. Inspect its exact logs and permissions before changing it.


## 10. Live upstream recheck — 7 December 2026, 20:20 Australia/Sydney

The upstream repository and release were rechecked after the earlier 17:15 handover snapshot. The current `origin/main` is now [`c64dc1a9301c1684586f87182d270e0f9d30af41`](https://github.com/storytold/wordcraft/commit/c64dc1a9301c1684586f87182d270e0f9d30af41), merged at 07:15:59 UTC on 7 December. The feature commit [`6e79515ea8939029465703e3464096effc880ced`](https://github.com/storytold/wordcraft/commit/6e79515ea8939029465703e3464096effc880ced) keeps hyperlinks attached to inline pictures through PDF export. GitHub's compare API reports two commits ahead and zero behind the previously recorded `7350982fed2e5c30ca18d914a4ce638538f777b6`; this is a small forward movement, not evidence of a new stable release.

The latest non-prerelease release remains [v0.20.2](https://github.com/storytold/wordcraft/releases/tag/v0.20.2), published on 7 December at 03:43 UTC. Keep the stable release and current main commit distinct. The GitHub release page confirms v0.20.2 is tagged Latest.

### Current parity evidence and its limits

- The generated [parity checklist](https://github.com/storytold/wordcraft/blob/main/docs/parity-checklist.md) currently reports **512 / 524 catalog features with commands (97.7%)**. This measures command registration against the WordCraft feature catalogue; it does not mean 97.7% of Word's behaviour, file fidelity or platform reliability is complete.
- The WordCraft README continues to label the product **alpha**, describes command coverage as about 97%, and says readiness for real work is about 60%.
- The detailed [target-app parity report](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md) still records its last measured snapshot as 28 November 2026 against `6fbf780789`: approximately 63% readiness (range 58–66%), with a beta estimate of 175–275 hours. These are stale estimates relative to the 7 December main head, not a new independent remeasurement.
- The report says the six core alpha workflows passed before the craft-ui port and have not been rerun since that port. The generated command checklist and old readiness report must therefore remain separate evidence types. Do not describe the 97.7% command count as a readiness score or the 63% estimate as a current measured score.
- The checked-in parity report explicitly says it has not compared real-world DOCX documents page-by-page with Word. Complex layout, object retention, pagination and print output therefore remain separate acceptance gates.

### Newer open reports to triage, not assume

These upstream reports were visible in the 7 December refresh and may need reproduction against the current build before being treated as confirmed defects:

| Issue | Report | Brightdesk lesson |
|---|---|---|
| [#10006](https://github.com/storytold/wordcraft/issues/10006) | Typing performance, one pass per key frame | Keep typing latency, selection stability and render cost in the Pages performance suite |
| [#10004](https://github.com/storytold/wordcraft/issues/10004) | RTL paragraph direction buttons shown conditionally | Test LTR/RTL command availability, focus, state and mixed-direction documents |
| [#10002](https://github.com/storytold/wordcraft/issues/10002) | Wrap Text menu can show the wrong selected wrap style | Test contextual ribbon/menu state against the actual selected object |
| [#10000](https://github.com/storytold/wordcraft/issues/10000) | Merge Formatting loses bold/italic in some pasted fields/objects | Add mixed-format paste fixtures and preserve unsupported source formatting visibly |
| [#9996](https://github.com/storytold/wordcraft/issues/9996) / [#9995](https://github.com/storytold/wordcraft/issues/9995) | Menu dismissal and option-selection highlight reports | Test outside-click dismissal and selected-state rendering, including keyboard operation |
| [#9986](https://github.com/storytold/wordcraft/issues/9986) / [#9984](https://github.com/storytold/wordcraft/issues/9984) | 4K display and repeated text-box document scans | Test high-DPI/200% scaling and avoid whole-document work per keypress or ribbon pass |
| [#9964](https://github.com/storytold/wordcraft/issues/9964) / [#9954](https://github.com/storytold/wordcraft/issues/9954) | Print-preview accuracy and image-edit scroll jumps | Compare preview/print page output and preserve viewport/caret during image editing |
| [#9971](https://github.com/storytold/wordcraft/issues/9971) | East Asian kinsoku behaviour | Include locale-specific line-breaking fixtures, not only Unicode insertion tests |
| [#9976](https://github.com/storytold/wordcraft/issues/9976) | Dictate capsule clearance check coverage | Verify that speech controls never overlap ribbon content and remain usable at supported scaling |

An open issue is a report, not independent proof that every current release reproduces the defect. Brightdesk should treat these as test ideas and reproduce only where the relevant feature is in Pages scope.

### Continuation decision

Continue using Microsoft Word desktop as the primary user-experience benchmark and WordCraft as a secondary technical/reference project. Do not import WordCraft's alpha readiness assumptions or copy its source, distinctive visual design, branding or assets. Recheck the latest upstream main/release before any future feature-specific comparison. The Brightdesk Pages work remains independently specified and implemented in `conz20/Brightdesk-Pages`.


## 11. Latest Pages exact-head and stack recheck — 7 December 2026, 20:30 Australia/Sydney

### PR #184 final documentation head

The current #184 head is `5145197b2fd2d256a165055b79289f9d88e92680` (11 files; 2,467 additions and 23 deletions). Its exact-head GitHub check runs completed successfully:

- Pages test/check job: success.
- README freshness: success.
- Brightdesk archive workflow validation: success.
- Archive mirror: skipped (this is not an Archives source change).
- Installer build and release: skipped (docs-only; no product release was requested or performed).
- Separate `.github/workflows/brightdesk-private-maintenance.yml` push workflow: failure. This is not the Pages PR product-check job. The failure cause has not been established, so do not describe it as repaired or as a product test failure.

### PR #209 stack correction

The Start/Recent and native Print Backstage PR was initially left based on `main` even though its commit history already contained the #207 Styles stack. That created a misleading duplicate full-stack comparison. A compare between the exact #207 head `e5e9a9a0ff2c2402f847c3e043436657ffa89f84e` and #209 head `bd3ccb3c18052d175cdb3b3cb7bc043c409da34e` confirmed **30 commits ahead, zero behind**. PR #209 has now been retargeted to #207; GitHub reports the new base as the exact #207 branch and the resulting incremental diff as 13 files, 1,259 additions and 48 deletions. It is open and remains draft.

The exact #209 head reports **638 passed, 0 failed, 2 skipped**; README freshness and archive validation passed; installer and release jobs were skipped. This does not prove native printing on three operating systems. Required follow-up remains real Electron interaction/visual acceptance, keyboard and screen-reader acceptance, actual Windows/macOS/Linux printer tests, output fidelity and cancellation/error handling in packaged builds.

### Microsoft-first additions on this documentation branch

The #184 specification now includes detailed UX and acceptance requirements for custom ribbon tabs/groups, custom keyboard shortcuts and conflict handling, a local Reusable Content/Quick Parts gallery, AutoCorrect/AutoFormat-as-you-type, and offline-only Translate Selection/Document. The Pages blueprint, feature catalogue, Microsoft reference and customer Help plan were all updated together. These requirements are still specified / missing-unverified: no implementation or runtime feature is being claimed by this documentation work.

A dedicated [local Office Suite integration contract](PAGES_SUITE_INTEGRATION_CONTRACTS.md) is now part of #184, specifying all nine Pages-to-product integration workflows, local snapshot/embed/link rules, Mailings sources, trust boundaries, data validation, privacy and accessibility. It explicitly records that the shared transport and adapters do not yet exist; the current Common-Libs API reviewed in this assessment is local JSON storage only.


## 12. Focused follow-up issues — 7 December 2026

The expanded Microsoft desktop requirements have now been split into four focused tracked work items under umbrella [issue #200](https://github.com/conz20/Brightdesk-Pages/issues/200):

- [#211 — Ribbon and keyboard shortcut customisation](https://github.com/conz20/Brightdesk-Pages/issues/211). The current catalogue/blueprint link this ticket from the relevant rows and UI sections. It remains specified, not implemented.
- [#212 — Local reusable content and AutoCorrect](https://github.com/conz20/Brightdesk-Pages/issues/212). Covers the Brightdesk Quick Parts/AutoText gallery and undo-safe local AutoCorrect/AutoFormat behaviour. Remains specified, not implemented.
- [#213 — Offline translation language-pack evaluation](https://github.com/conz20/Brightdesk-Pages/issues/213). Research only; no production engine/model has been selected. Translation remains separate from dictation, proofing and Read Aloud languages.
- [#214 — Local Brightdesk object integration contract](https://github.com/conz20/Brightdesk-Pages/issues/214). Coordinates the shared transport architecture decision and product-provider tests. The Pages contract itself is design only; no inter-product runtime transport is claimed.

These are not additional PRs or completed functions. The master feature catalogue remains the status authority, and each capability stays missing/unverified until its implementation and exact-head/native acceptance evidence exists.

The latest #184 documentation updates also link these issues from the blueprint, feature catalogue and integration specification. #184 remains an open documentation/research PR; do not count its branch content as part of Pages main. The latest exact-head Actions results must be checked on the current PR head before review; README/archive checks and product CI are distinct from the separate private-maintenance workflow failure recorded above.


## 13. Print Backstage implementation clarification — 7 December 2026

The current Print PR [#209](https://github.com/conz20/Brightdesk-Pages/pull/209) is the initial Start/Recent and native Print Backstage slice. It now accepts bounded comma-separated page lists/ranges, checks overlaps/out-of-range values, coalesces adjacent entries, and guards the macOS direct-print limitation (one effective range only) with a system-dialog workaround for separate ranges.

Exact head `ba6a3dd70e16325b0e58f209878c42a6ef3237ce` passed **645 tests, 0 failures, 2 skips**, plus README freshness and archive workflow validation. Installer build and release publishing were skipped. PR #209 is open draft, based on #207; GitHub compare confirms 47 commits ahead, zero behind, with a 13-file incremental diff. It remains unmerged/unreleased.

Do not treat this initial slice as complete Word print parity. The print panel currently uses the document's page size/orientation and does not yet provide print-only overrides, margins/scaling, selection/current/odd-even/reverse output, full preview navigation/zoom that reflows for settings, comment/revision print markup, or verified per-printer capability states. Follow-up [issue #215](https://github.com/conz20/Brightdesk-Pages/issues/215) tracks those requirements. Electron's `PrinterInfo.options` contains variable platform-specific data; raw printer URIs and vendor metadata must not be forwarded to the renderer.


## 14. Print capability follow-up — 7 December 2026

The initial Print Backstage feature in [PR #209](https://github.com/conz20/Brightdesk-Pages/pull/209) has an exact-head passing source suite (647 tests; 645 passed, 0 failed, 2 skipped) at `3ef6c98842468d195be615a3950bc52da2da8495`. README freshness and archive validation passed at that head. The branch is an open draft, stacked on #207, with a 13-file incremental diff and no merge/release.

The Print Backstage currently provides printer selection, copies, validated multi-range input, colour/grayscale, duplex, pages per sheet, background, collation, page overview and OS-dialog handoff. It inherits page size/orientation from document layout. This must not be described as complete print parity: printer capability discovery, print-only page size/orientation, margin/scale, page selection variants, settings-aware preview navigation/zoom and independent print markup remain open in [issue #215](https://github.com/conz20/Brightdesk-Pages/issues/215).

The Pages-side print specification now distinguishes this initial implementation from the full Word target and records the Electron macOS one-range limitation. The OS print dialog remains the current route for separate macOS page ranges; the Pages range field is not claimed to be forwarded into that dialog.


## 9. Live upstream refresh — 8 December 2026

A fresh read of the current `storytold/wordcraft` `main` README, workspace manifest, generated parity checklist, roadmap and gaps document was completed on 8 December. This refresh supersedes the 7 December parity-count figures above where the live generated report differs.

### Current facts verified from upstream files

- The current workspace manifest still reports version **0.20.2** and declares **MIT OR Apache-2.0**. No later version was found in the current manifest during this check.
- The current README explicitly says WordCraft is **in alpha**. It estimates roughly 60% readiness for real work, 55% for a typical professional's weekly work and 63% for everyday essentials. These are WordCraft's own estimates, not independent measurements.
- The README describes 422 engine commands and broad workflows across File, Home, Insert, Draw, Design, Layout, References, Mailings, Review, View and specialist contextual tabs.
- The current generated `docs/parity-checklist.md` reports **512 of 524 catalogue features with commands (97.7%)**. This supersedes the earlier 510/522 report dated 28 November. The generated table includes 25 tab/workflow groups, including Mailings (23/23), References (25/25), Layout (23/23), Review (31/33), Home (105/106) and Insert (47/53).
- The generated checklist explicitly identifies Dictate as a missing catalogue command requiring an OS speech-recognition service. It also lists online picture/video search, online add-in store, online translation, screen capture, ink recognition and author blocking as missing because they require services or OS capabilities. Those gaps matter to Brightdesk's offline-first decisions.
- The current README and roadmap continue to identify real-world DOCX validation, chart/SmartArt round-trip, pagination fidelity, stability and native printing as beta gates. The roadmap's latest reviewed/updated entry is 7 December, and the gaps document's latest reviewed/updated entry is 27 November; neither should be mistaken for a fresh independent test report.
- The upstream feature catalogue and command count are different measurements. Do not describe 422 commands as 422 of 524 features; keep the 422 command figure and 512/524 feature coverage separate.
- WordCraft's own README lists many relevant workflows that should remain on the Brightdesk feature register: tables that split across pages, repeated header rows, text-to-table/table-to-text, citations and bibliography, footnotes/endnotes, table of figures, index and table of authorities, compare documents, document inspector, accessibility checker, mail merge, envelopes/labels, contextual tabs, Developer tools and content controls.

### Brightdesk interpretation

Microsoft Word desktop remains the primary user experience and functional benchmark. WordCraft remains a secondary engineering/reference project. Use its document-model separation, command registry, pagination and OOXML test ideas as research; do not import its code or assets into Brightdesk merely because the repository is open source.

The fresh upstream scan reinforces three Brightdesk priorities:

1. Continue DOCX compatibility with a legally usable fixture corpus and Word open/edit/save/reopen comparisons. WordCraft's own lack of a legally usable real-world comparison corpus shows why synthetic tests alone are insufficient.
2. Continue full document pagination and native printing as independent acceptance gates. Passing source tests or helper builds is not native printer acceptance.
3. Keep dictation independent from WordCraft's online/service-dependent features. Brightdesk's candidate remains a local sherpa-onnx proof of concept, with Australian-English accuracy, packaging, licence and privacy gates.

### Sources checked

- [WordCraft current README](https://github.com/storytold/wordcraft/blob/main/README.md)
- [WordCraft workspace manifest](https://github.com/storytold/wordcraft/blob/main/Cargo.toml)
- [Generated parity checklist](https://github.com/storytold/wordcraft/blob/main/docs/parity-checklist.md)
- [WordCraft roadmap](https://github.com/storytold/wordcraft/blob/main/ROADMAP.md)
- [Where WordCraft falls short](https://github.com/storytold/wordcraft/blob/main/docs/gaps.md)

This is a live source-document refresh, not an independent execution of WordCraft or a claim that its current release has passed the outstanding beta gates.


## 9. Live-state correction — 8 December 2026

This section supersedes earlier statements in this snapshot where a pull-request, branch, release or tracker state has since changed. The original 7 December notes are retained as the audit trail.

### Current upstream WordCraft state

- Current upstream `main` is [`244df003a1b7eda613cf47f4bfdcc3bcf9b7bbae`](https://github.com/storytold/wordcraft/commit/244df003a1b7eda613cf47f4bfdcc3bcf9b7bbae), merged through PR #10071 on 8 December 2026 at 06:30 Australia/Sydney.
- The CI run for this exact main commit, workflow run [#16754](https://github.com/storytold/wordcraft/actions/runs/47929091758), completed successfully on 8 December. That is a code/CI result, not proof of six end-to-end desktop workflow acceptance.
- The latest non-prerelease release checked remains [v0.20.2](https://github.com/storytold/wordcraft/releases/tag/v0.20.2), published 7 December. The current main commit is later than that release; do not treat the latest main commit as a released build.
- The current upstream README still labels WordCraft **alpha**. It currently self-estimates roughly **60% readiness for real work, 55% for a typical professional's weekly work and 63% for everyday essentials**. These are WordCraft's own estimates, not independent benchmarks or acceptance results; its README does not present them as Word compatibility scores. The checked-in command-registration percentage is a separate, narrower measure.
- The checked-in generated [parity checklist](https://github.com/storytold/wordcraft/blob/main/docs/parity-checklist.md) reports 512 of 524 catalog features with registered commands (97.7%). The separate [target-app parity report](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md) still carries the older 510/522 measurement and 28 November readiness review. These reports have different measurement dates and scopes; do not combine them or describe either as 97.7% of Word working.
- The [roadmap](https://github.com/storytold/wordcraft/blob/main/docs/roadmap.md) still says its six core workflows passed before the craft-ui port and have not been re-run after it. It also records that real-world DOCX corpus/page-by-page comparison has not been completed. The detailed parity/gap assessments were last reviewed in November; their beta-hour estimates and dimension scores are historical and should not be presented as a fresh 8 December independent remeasurement.
- The previous migration tracker [#8993](https://github.com/storytold/wordcraft/issues/8993) is now **closed**; GitHub records its closure on 8 December at 12:08:58 Australia/Sydney. This supersedes the 7 December statement that it was open.
- The [#8994 post-release bug tracker](https://github.com/storytold/wordcraft/issues/8994) remains **open**; GitHub currently reports 90 linked items, 20 completed (22%). Its body still includes assorted keyboard, menu, clipboard, ruler and platform reports. Because its last body update predates the latest QA pass, treat individual entries as reports to re-check, not as confirmed current defects.
- The newer [#10029 v0.20.2 QA tracker](https://github.com/storytold/wordcraft/issues/10029) is also **open** and currently reports 23 linked findings with 0 completed. Its documented verification was on CachyOS Linux/Wayland using a local control channel plus physical-mouse checks. It records several passes (typing, AutoSave conflict protection, find/navigation and print-preview page edges) alongside confirmed problems: paragraph-indent ruler handles not dragging, table merge/split/insert operations not being tracked/rejected by Track Changes, and the font-size control consuming document scroll-wheel events; it also records relative-size/legacy-frame DOCX layout gaps. This is one Linux QA pass, not cross-platform acceptance and not evidence that all 23 findings reproduce on macOS or Windows.
- WordCraft remains a useful read-only source for workflow and document-format research, but it is not a Brightdesk dependency, code source or asset library. Do not copy its code, artwork, branding, fonts or distinctive wording.

### Current Brightdesk Pages state

- The Pages `main` branch is still [`c437f59f517570edf0c9552e65ee5f54dfaf903a`](https://github.com/conz20/Brightdesk-Pages/commit/c437f59f517570edf0c9552e65ee5f54dfaf903a), dated 3 December. The more recent work below remains in pull requests and must not be described as shipped or present on `main`.
- [PR #184](https://github.com/conz20/Brightdesk-Pages/pull/184) is the documentation and product-scope branch. It contains the full product experience blueprint, feature-completeness catalogue, print/output specification, suite integration contracts, customer Help plan, Word-style workspace specification, current Microsoft research and the WordCraft plan/snapshot.
- [PRs #185–#190](https://github.com/conz20/Brightdesk-Pages/pulls) form the Quick Access → File Backstage → Home formatting → local command search → status bar → searchable Styles stack. Their recorded exact-head Pages checks, README checks and archive validation passed, but they remain unmerged and still need running-app visual, accessibility and native-platform acceptance.
- The later feature stack continues from the custom Styles and Format Painter work into [PR #220](https://github.com/conz20/Brightdesk-Pages/pull/220), which combines Print Backstage, custom character Styles and platform printer-capability handling. Its Pages tests and the Windows/macOS printer-helper checks passed at the recorded exact head. This does not yet prove a real printer or packaged print workflow on all three operating systems.
- [PR #234](https://github.com/conz20/Brightdesk-Pages/pull/234) adds local customisable keyboard shortcuts. [PR #236](https://github.com/conz20/Brightdesk-Pages/pull/236) adds safe customisable ribbon tabs/groups. [PR #238](https://github.com/conz20/Brightdesk-Pages/pull/238) adds Word-style ribbon KeyTips. These are stacked draft work, not independent main-based releases. The KeyTips feature's exact-head suite recorded 690 passed, 0 failed and 2 skipped; its dependency on PR #220 remains.
- The first Customise Ribbon validation exposed stale test assertions. Test-only validation PR [#245](https://github.com/conz20/Brightdesk-Pages/pull/245) corrected the old command signature, Options function signature and ribbon visibility result assertion. Its exact-head Pages tests, README check, archive validation and Windows/macOS printer-helper checks passed. The corrections were then synced into the UI-test branch [PR #243](https://github.com/conz20/Brightdesk-Pages/pull/243). PR #245 is validation-only and should not be merged as a product change.
- PR #243's earlier README policy failure is now superseded: the README freshness workflow on its current exact head `730a9b573b1d5e54e4541cbdf53cd6beb1ce66ab` is green. This is a README-policy result only; do not infer that full feature tests, real Electron visual review or platform acceptance passed on that exact head.
- [PR #233](https://github.com/conz20/Brightdesk-Pages/pull/233) provides default-deny, user-armed, audio-only microphone permission groundwork and passed its recorded exact-head test suite (537 passed, 0 failed, 2 skipped). It does not capture audio, recognise speech, bundle a model or implement dictation.
- [PR #199](https://github.com/conz20/Brightdesk-Pages/pull/199) remains research only: sherpa-onnx is the first multilingual offline ASR proof-of-concept candidate, sherpa-ncnn is a fallback/comparator, and the separate en-AU accuracy, latency, licensing, packaging and network-blocked tests remain open.
- [PR #247](https://github.com/conz20/Brightdesk-Pages/pull/247) is the replacement provider-neutral email documentation follow-up, stacked on the current [PR #184](https://github.com/conz20/Brightdesk-Pages/pull/184) head. It adds the email/mail-merge specification and reconciles the Pages blueprint, feature catalogue, Suite integration contract, Word parity matrix, Help plan and research snapshot. The earlier [PR #242](https://github.com/conz20/Brightdesk-Pages/pull/242) was based on an older docs head and is superseded by #247. The shared foundation remains tracked by [Pages issue #241](https://github.com/conz20/Brightdesk-Pages/issues/241) and [Common-Libs issue #16](https://github.com/conz20/Brightdesk-Common-Libs/issues/16). No provider connection, OAuth registration, sending runtime or email UI is yet implemented.
- The DOCX copy-on-write path on `main` remains restricted to eligible plain-text paragraph changes. Preserve the cancel-first warning and keep expanding structured OOXML and real-file open/edit/save/reopen tests; import ZIP safety is not document fidelity.

### Continuation rules

Keep Microsoft Word desktop as the primary workflow and interaction benchmark, with original Brightdesk UI and code. Use WordCraft as secondary research only. Update the snapshot whenever upstream main, release, issue or PR status changes. Keep the status of every Pages capability separate: on main, only in a PR, automated tests passed at an exact SHA, visually inspected in the real app, and accepted on each packaged OS. Never claim full Word compatibility, complete DOCX round-trip, offline dictation, or three-OS print acceptance without matching evidence.


## 10. Email integration and repository ownership correction — 8 December 2026

The email scope now follows the user's 8 December instruction and supersedes the historic “no external email delivery” exclusions recorded earlier in this file. It is a shared capability, not an eleventh product or mailbox application. It uses existing sender-provider accounts, allows any valid recipient address, and has no Brightdesk login/account requirement or Microsoft 365 service dependency. Provider internet access is an explicit user-approved exception: only Connect and Send actions (including token refresh needed for those actions) may contact the provider. No inbox polling, background sends, contacts/calendar sync, tracking or telemetry are permitted.

The repository ownership split has been checked against current README and source-tree evidence:

- [Brightdesk-Common-Libs issue #16](https://github.com/conz20/Brightdesk-Common-Libs/issues/16): pure versioned email contracts and validation only; no credentials, network clients, Electron or filesystem operations.
- [Brightdesk-Design-System issue #26](https://github.com/conz20/Brightdesk-Design-System/issues/26): reusable accessible Brightdesk sender, composer, preview, confirmation and batch-status UI components. Presentation only; no provider authentication or network.
- [Brightdesk-Engine issue #20](https://github.com/conz20/Brightdesk-Engine/issues/20): architecture decision required before choosing the shared trusted provider-runtime location. Current Engine is documented as low-level Rust resource/language foundations and is not an existing email service.
- Brightdesk-Common-Actions is GitHub Actions and engineering-quality infrastructure, not a customer UI or email runtime repository.
- Product repositories own context-specific Send entry points and content-to-attachment conversion, without implementing their own provider adapters.

[PR #247](https://github.com/conz20/Brightdesk-Pages/pull/247) is the current integrated documentation follow-up stacked on PR #184. It includes the provider-neutral email/mail-merge spec, product blueprint, feature acceptance catalogue, Suite integration contract, Word parity matrix, customer Help plan, WordCraft parity plan and updated research snapshot. It replaces the stale-base [PR #242](https://github.com/conz20/Brightdesk-Pages/pull/242), which has been closed as superseded. PR #247 remains draft/unmerged; no runtime email, OAuth registration, sender connection or send UI is claimed as implemented.

The architecture, Help and feature specs must continue to distinguish design, source implementation, exact-head tests, real Electron interaction, and packaged Windows/macOS/Linux acceptance as separate evidence states.

## 11. Live upstream refresh — 8 December 2026, 13:07 Australia/Sydney

This section supersedes the earlier 8 December live-state figures above where they differ. It is a source-state refresh, not a claim that Brightdesk has adopted WordCraft code or that WordCraft has reached beta.

### Current upstream repository and release

- Current upstream repository: [storytold/wordcraft](https://github.com/storytold/wordcraft), default branch `main`.
- Latest `main` commit checked: [`244df003a1b7eda613cf47f4bfdcc3bcf9b7bbae`](https://github.com/storytold/wordcraft/commit/244df003a1b7eda613cf47f4bfdcc3bcf9b7bbae), committed 7 December 2026 at 19:30:29 UTC. It merges upstream PR #10071 and includes CLI save/copy/password handling, tests and file-dialog command changes. This supersedes the earlier snapshot SHA `7350982fed2e5c30ca18d914a4ce638538f777b6`.
- Latest non-prerelease release remains [v0.20.2](https://github.com/storytold/wordcraft/releases/tag/v0.20.2), published 7 December 2026 at 03:43:15 UTC, targeting `683cf4f8c89b7cad951f6189aa57696f8acd20a4`.
- The GitHub compare from the v0.20.2 release target to current `main` now reports **diverged: 92 commits ahead and 12 behind**, with merge base `d94298b2e599be0068c3254179850119e0bfa3`. This supersedes the earlier 34-ahead/12-behind comparison. Do not treat the release tag and current main as interchangeable snapshots or assume they are a simple fast-forward.

### Alpha and parity figures — keep their measurement limits visible

- The current upstream README still explicitly says **WordCraft is in alpha**.
- The README describes **422 engine command IDs** and says these cover 97% of the ribbon/menu items in its feature catalogue. It also gives project estimates of about **60% readiness for real work, 55% for a typical professional's weekly work and 63% for everyday essentials**. These are upstream self-estimates, not independently measured Microsoft Word compatibility or release-quality scores.
- The separate [target-app parity report](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md) still identifies its last review as **28 November 2026**, against Microsoft Word for Mac 16.113.4. Its 510/522 (97.7%) catalogue count and 678 command count are not a fresh measurement of the 8 December `main` head or v0.20.2. Do not combine that report's 678 count with the README's 422 count or present the older 510/522 score as current.
- Command/menu registration is not proof that a complete workflow works. Brightdesk should continue to require user-journey tests, document-format preservation, accessibility and native packaged-platform acceptance.

### Upstream issue-tracker roll-up

- [#8993 — craft-ui port regressions](https://github.com/storytold/wordcraft/issues/8993) is now **closed**, with its 9/9 sub-issues completed. The maintainer's 8 December comment says the outstanding reports were rolled into [#8994](https://github.com/storytold/wordcraft/issues/8994) and [#10029](https://github.com/storytold/wordcraft/issues/10029); closed issue history remains in #8993.
- [#8994 — bugs reported since v0.20.0](https://github.com/storytold/wordcraft/issues/8994) remains open. The tracker reports 90 sub-issues, 20 completed (22%), and still contains open reports around UI scaling, keyboard focus/Tab, menu dismissal, Wayland clipboard, rulers, save dialogs, macOS launch/search, scrolling, fonts and print/layout behaviour. These are reports to triage against the specific build and platform, not proof that every issue reproduces everywhere.
- [#10029 — v0.20.2 QA verification and findings](https://github.com/storytold/wordcraft/issues/10029) remains open with 23 sub-issues and none marked complete at this check. The posted QA pass was performed on **CachyOS Linux with Wayland**, not a cross-platform acceptance run. Its open findings include paragraph-indent ruler handles, tracked table operations, relative-size shape layout, framed equation numbering, font-size field mouse-wheel capture, comment-editor focus, Table of Figures/Tables navigation, menu active-state feedback, text-to-table column mapping, installed-font picker refresh, PDF hyperlinks for linked objects, local-image import paths and save permission/rename handling. Treat them as upstream test leads; independently reproduce only where Pages has the corresponding feature.

### Brightdesk actions from this refresh

- Keep Microsoft Word desktop as the primary workflow and interaction benchmark; keep WordCraft as a secondary engineering and feature reference only.
- Add targeted Pages regression cases where relevant: typing latency and caret stability; keyboard/IME and right-to-left input; drag/resize ruler markers; menu dismissal and selected-state feedback; safe focus movement into comment editors; tracked structural table edits; font picker refresh; relative object geometry; hyperlinks in PDF output; local image path handling; atomic save and permissions; and page-preview/rendering consistency.
- Run each applicable check on the exact Pages commit and the supported Windows, macOS and Linux packaged builds. A Linux-only upstream QA result must never be treated as proof of cross-platform behaviour.
- Continue implementing independently with original Brightdesk code, UI, wording and assets. This assessment imports no WordCraft source code, artwork, branding, fonts or screenshots.

### Brightdesk verification boundary on 8 December

The Word-first master design and feature register remain specifications, not a declaration that all Word features are complete. The Pages email specification remains documentation/architecture only: the provider runtime, OAuth setup, secure account vault integration, common composer and live sending are not yet implemented. The dictation permission foundation is not a recogniser. The combined Word-style/printing feature stack remains in reviewed draft branches and still needs real visual, assistive-technology, printer and packaged-platform acceptance. Keep these states separate in every status report.

## 12. Afternoon upstream security, QA and standards recheck — 8 December 2026

This adds issue-level findings that appeared or were updated after the 13:07 refresh above. These are upstream WordCraft reports, not findings from Brightdesk Pages and not independent reproductions by Brightdesk.

### Release baseline

- The latest non-prerelease release remains [WordCraft v0.20.2](https://github.com/storytold/wordcraft/releases/tag/v0.20.2), published on 7 December 2026. The 7 December nightly build is a prerelease and must not be treated as the stable release.
- The current release and upstream `main` are separate baselines. Brightdesk should pin research to an explicit release/commit and never infer release behaviour from a newer main-branch change.

### Newly surfaced upstream security reports

- [#10096 — bare-hex key silently disables mcpo authentication](https://github.com/storytold/wordcraft/issues/10096) is open and carries `security` and `bugfix` labels. The reporter says a systemd `EnvironmentFile=` ignored a key file containing only a bare hexadecimal value rather than an assignment such as `MCPO_API_KEY=...`; the local WordCraft bridge then started without authentication and accepted tool calls from the LAN. The report says a no-key request returned a tool result before the fix and an authentication error afterwards. It also warns that documentation/schema endpoints may remain visible unless strict authentication is enabled. This is an upstream bridge-configuration report, not evidence that the WordCraft document editor itself or Brightdesk Pages has this vulnerability.
- [#10091 — Save as Template may write an encrypted document as an unencrypted .dotx](https://github.com/storytold/wordcraft/issues/10091) is open and tagged as a security follow-up. Its body explicitly identifies itself as an AI-generated follow-up with no maintainer decision. Treat the described missing-password path as a serious report requiring maintainer confirmation and reproduction, not as a verified defect.
- Brightdesk must not adopt WordCraft's MCP/MCPO bridge, listener or credential-handling setup as a customer runtime. Pages remains local-first and must use its own reviewed, least-privilege architecture. These reports do not authorise adding a network listener, remote agent service or customer document exposure to Brightdesk.

### Standards and document-layout report

- [#10094 — Japanese Kinsoku line-start characters](https://github.com/storytold/wordcraft/issues/10094) is an open bug report concerning the default Japanese line-breaking set and ECMA-376 §17.3.1.16. The report proposes that small kana and the prolonged sound mark may be permitted at a line start in the default set unless the strict first/last character option is selected. The reporter says the standards text is the source and has not checked the proposed behaviour against Microsoft Word. Brightdesk should verify the normative OOXML text and compare actual Word behaviour before adopting a rule; do not treat the issue's proposal alone as conclusive Word parity evidence.

### Detail added to the v0.20.2 QA evidence

The open [#10029 QA tracker](https://github.com/storytold/wordcraft/issues/10029) was updated on 8 December. Its report is explicitly based on WordCraft v0.20.2 running on CachyOS Linux/Wayland, with the author's isolated local control channel and physical-mouse checks. The author records passes for typing, AutoSave external-change protection, Find/Navigation and print-preview page edges. The same report records confirmed gaps or bugs around paragraph indent-marker dragging, tracking/rejecting table merge/split/row/column insertion, and font-size controls consuming document wheel events. It also lists partial or failed cases involving relative-size DOCX shapes, framed equation numbering, comment-editor focus, Table of Figures/Tables navigation, font-picker refresh, linked-object PDF annotations and local-image import paths. This remains one Linux QA report, not a Windows/macOS test matrix or a claim that every listed issue affects Pages.

### Brightdesk implementation consequences

- Use the upstream QA report as a list of candidate acceptance scenarios only where Pages implements the corresponding feature. Reproduce each scenario with Pages' own tests and fixtures before recording a defect.
- Prioritise loss-prevention and security tests for password-protected document/template saves, safe save/rename behaviour, table structural edits under tracked changes, and attachment/link handling wherever those capabilities are in Pages scope.
- Keep OOXML rules tied to the specification and real Microsoft Word interoperability fixtures. Where evidence is incomplete, preserve source content, warn before lossy conversion and avoid claiming compatibility.
- Continue to use WordCraft as a secondary read-only reference. Do not copy its code, APIs, assets, branding, credentials, bridge service or distinctive wording.
