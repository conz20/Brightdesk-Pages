# WordCraft upstream snapshot and Brightdesk Pages continuation

**Assessment date:** 7 December 2026, 17:15 Australia/Sydney  
**Purpose:** Record the latest verified WordCraft baseline and the current Brightdesk Pages continuation point.  
**Scope:** Upstream research only; Brightdesk implementation work remains in the Pages pull requests below.

## 1. Current WordCraft upstream snapshot

Repository: [storytold/wordcraft](https://github.com/storytold/wordcraft)

- Latest upstream `main` checked: [`3248ef92626078e692b900231b25b2f1d203ed30`](https://github.com/storytold/wordcraft/commit/3248ef92626078e692b900231b25b2f1d203ed30), committed 7 December 2026 at 05:11 UTC.
- Latest non-prerelease release: [v0.20.2](https://github.com/storytold/wordcraft/releases/tag/v0.20.2), published 7 December 2026 at 03:43 UTC. The previous handover's v0.20.1 release reference is now superseded.
- The current README explicitly labels WordCraft **alpha**. The latest release does not make it a beta or establish complete Microsoft Word compatibility.
- The README describes approximately 60% readiness for real work, 55% for a typical professional's weekly work and 63% for everyday essentials. These are the project's estimates, not independent measurements.
- The detailed [target-app parity report](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md) is still dated 28 November 2026 and reports 510/522 (97.7%) ribbon/menu catalogue coverage. It has not been remeasured against v0.20.2. The README separately lists 422 command IDs and rounds catalogue coverage to 97%; those are different counts and must not be presented as one current parity measurement.
- The README's beta gates still include testing with real-world DOCX files, round-trip retention of charts and SmartArt, closer pagination fidelity, a stability sweep and native printing. The parity report says its real-world page-by-page DOCX comparison was not done because no legally usable corpus was available.
- The two major open trackers remain open: [#8993 — craft-ui port regressions and audit items](https://github.com/storytold/wordcraft/issues/8993) and [#8994 — bugs reported since v0.20.0](https://github.com/storytold/wordcraft/issues/8994).

### Recent upstream reports — not all verified against v0.20.2

These issues were open when checked on 7 December. Filing an issue is not proof that the behaviour reproduces in the latest release.

| Issue | Report | Date/version qualification |
|---|---|---|
| [#9964](https://github.com/storytold/wordcraft/issues/9964) | Print-preview accuracy comparison with an older 19.01 build | Filed before v0.20.2 was published; needs a controlled reproduction on v0.20.2 |
| [#9954](https://github.com/storytold/wordcraft/issues/9954) | Editing/moving an image can jump the page to the top | Report names v0.20.1; predates v0.20.2 |
| [#9871](https://github.com/storytold/wordcraft/issues/9871) | Updating TOC fields in Web, Draft or Outline view writes page 1 for each entry | Open report dated 6 December; reproduce on current main |
| [#9971](https://github.com/storytold/wordcraft/issues/9971) | Japanese kinsoku compatibility-mode behaviour differs from Word | Filed before v0.20.2; specific to compatibility mode 14 |
| [#9986](https://github.com/storytold/wordcraft/issues/9986) | 4K display problem | Filed after the v0.20.2 release; still requires maintainer triage/reproduction |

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
| [#184 — familiar workspace specification](https://github.com/conz20/Brightdesk-Pages/pull/184) | Open, ready for review; docs-only. README, archive and Pages workflow checks passed before this handover refresh | Review the design specification; it does not implement the runtime shell |
| [#185 — Quick Access and accessible ribbon](https://github.com/conz20/Brightdesk-Pages/pull/185) | Open, ready for review; exact-head Pages, README and archive checks passed | Review and perform live Electron keyboard/focus/screen-reader and platform acceptance |
| [#186 — File/backstage workspace](https://github.com/conz20/Brightdesk-Pages/pull/186) | Open, ready for review; exact-head Pages, README and archive checks succeeded | Direct compare from the current #185 head to #186 reports 28 commits ahead and 0 behind; the earlier stale-base warning is no longer accurate |
| [#187 — Home ribbon font and paragraph controls](https://github.com/conz20/Brightdesk-Pages/pull/187) | Open, ready for review; exact-head Pages, README and archive checks succeeded | Direct compare from #186 to #187 reports 16 commits ahead and 0 behind; stack is coherent through Home formatting |
| [#188–#190 — command search, status bar and searchable Styles pane](https://github.com/conz20/Brightdesk-Pages/pulls) | Open, ready for review; #188/#189 recorded checks passed; #190 latest exact head passed 580 tests, 0 failures, 2 skips plus README/archive checks | Direct compare confirms #188 descends from #187, #189 from #188 and #190 from #189. Live Electron/accessibility/platform acceptance remains open |
| [#192 — alternate combined custom Styles editor](https://github.com/conz20/Brightdesk-Pages/pull/192) | Open draft from main; exact-head workflow failed: 572 tests, 566 passed, 4 failed, 2 skipped | Failing tests cover custom-style project/recovery persistence, DOCX warning propagation, and Styles-pane refresh. Do not merge this alternate aggregate branch without resolving the failures and choosing one canonical Styles path |
| [#193–#196 — editable Styles manager, keep-with-next pagination and Format Painter](https://github.com/conz20/Brightdesk-Pages/pulls) | Open stacked drafts; their recorded exact-head checks passed on the old #191 line | They are based on the stale #191 model branch and must be ported/revalidated on replacement PR #201 before integration |
| [#197 — Electron 45.6.1 Dependabot update](https://github.com/conz20/Brightdesk-Pages/pull/197) | Original automated PR remains open | Use the combined, validated companion PR #198 rather than integrating both separately |
| [#198 — Electron 45.6.1 plus test/README alignment](https://github.com/conz20/Brightdesk-Pages/pull/198) | Open, now ready for review. Exact-head checks all passed on `96de34430fba1f5a70e82cb91b912784581c0317`: 530 tests, 528 passed, 0 failed, 2 skipped; dependency-lock, README freshness and archive checks also passed | Review and integrate through the normal PR process. Installer-build and release jobs were skipped as designed; no native installer or release is claimed |
| [#199 — sherpa offline-dictation research](https://github.com/conz20/Brightdesk-Pages/pull/199) | Open, ready for review; exact-head Pages, README and archive checks passed | Research only; no speech runtime, model, microphone permission or installer payload has been added |

### Stack dependency detail

- #186 and #187 were created against the earlier #185 base commit `deb5fe560dad477f10c6d6d401ecdf5a35dc976e`.
- The current #185 head is `74875e9b0f838bc45d190b8c7f9650a57711dfb5`. Comparing the two shows seven newer #185 commits absent from both dependent branches. Their green historical runs therefore do not validate the combined latest stack.
- #188 follows #187; #189 follows #188; #190 follows #189; #191 follows #190. #193 follows #191; #194 follows #193; #195 follows #194; #196 follows #195. Preserve that order when reconciling the stack.
- #192 is a separate broad branch with four failing tests. Compare its unique changes against the #191 → #193 route before choosing; do not integrate both paths blindly.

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

1. Keep #198's successful exact-head result and review it before any toolchain change reaches main.
2. Review #185, then reconcile #186 and #187 against the current #185 head. Re-run their exact-head workflows after the update.
3. Continue #188 → #191 in order, then #193 → #196. Choose a single tested custom-Styles path; resolve or retire the failed #192 alternative only after comparing its unique changes.
4. Capture and inspect the real Electron workspace. Test File, Home, Review, References, Design, Layout and dark mode; keyboard-only focus; screen-reader names/states; zoom/text scaling; reduced motion; and real document save/reopen behaviour.
5. Build the legally usable DOCX fixture route and open/edit/save/reopen evidence. Then tackle real paragraph/table pagination, sections, tables, headers/footers, review markup and references.
6. Complete offline dictation proof-of-concept and native print/platform acceptance without introducing hosted AI, cloud document storage, telemetry, accounts or a self-hosted Mac runner dependency.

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

The user experience remains local-first. Cloud storage/co-authoring, hosted AI/Copilot, email sending, Office Add-ins, accounts, telemetry, advertisements, PDF-to-editable conversion and execution of VBA/ActiveX/arbitrary embedded scripts remain outside Brightdesk scope.


## 9. Live PR and validation refresh — 7 December 2026

The following state was checked against GitHub after the expanded requirements work:

| Work | Current state | Validation / next action |
|---|---|---|
| #184 documentation branch | Open, ready for review; latest head at last check was ed4fc22518f4dc71df532d41f39ce9493a19f34a | README freshness and archive checks succeeded on the prior documentation head; Pages workflow was still running for the latest head. Recheck exact latest head before claiming final validation. |
| #185 Quick Access/ribbon | Open, ready for review | Pages, README and archive checks succeeded on recorded head. |
| #186 File backstage | Open, ready for review | Pages, README and archive checks succeeded on recorded head. Its current head is a descendant of #185's latest recorded head; the earlier stale-base concern was no longer present in the direct compare. |
| #187 Home formatting | Open, ready for review | Pages, README and archive checks succeeded on recorded head; descendant of #186. |
| #188 command search | Open, ready for review | Pages, README and archive checks succeeded on recorded head; descendant of #187. |
| #189 status bar | Open, ready for review | Pages, README and archive checks succeeded on recorded head; descendant of #188. |
| #190 searchable Styles pane | Open, ready for review (changed from draft after fixing stale test expectations) | Latest exact head 4dec4d6ff9c1c11fe469d10c27ba40b37c91f29d: 582 tests, 580 passed, 0 failed, 2 skipped; README freshness and archive checks succeeded. Installer builds and publishing are skipped in the PR validation workflow by design. |
| #191 custom Styles model | Open draft; currently reports mergeable=false | Diverged from current #190; superseding model work is in replacement PR #201, based on #190. Do not use #191 as the active dependency for #193. |
| #201 replacement custom Styles model | Open draft, based on current #190 head | Model and tests were rebuilt on #190 to avoid the old #191 divergence. Initial README freshness failed because code/tests changed without a README update; README status was added and exact-head checks are running. |
| #192 alternate Styles editor | Open draft | Recorded run had four test failures; keep it out of the canonical path until fixed and compared with #201/#193. |
| #193–#196 Styles manager, keep-with-next and Format Painter | Open drafts | Their recorded exact-head Pages/README/archive checks passed, but they are based on the old #191 line. Those results do not validate a rebased or combined stack. |
| #198 Electron 45.6.1 alignment | Open, ready for review | Recorded exact-head Pages, README, archive and dependency-lock checks succeeded. Not merged. |
| #199 sherpa offline dictation research | Open, ready for review | Recorded exact-head Pages, README and archive checks succeeded. Documentation only; no engine/model implementation. |

The #190 repair changed only the two outdated test expectations: one now verifies the current focus/selection restoration sequence, and the other verifies the current PAGES_BUILT_IN_STYLES array definition. The first repair commit still failed because its test string used a literal backslash-n; that was corrected in the next commit. The final exact-head run then passed with 580/582 tests and two skips.

**Stack decision:** #185 → #186 → #187 → #188 → #189 → #190 is currently a coherent dependency line by direct commit comparison. The custom Styles model in #191 is the remaining broken link; it diverged from the current #190 head. Do not force-update or merge any branch. Rebuild the #191 model as a new branch from the validated #190 head, then port the dependent #193–#196 work in order with fresh exact-head tests. Retain #192 as a separate alternate until its four failures and overlap are resolved.

Repeated failures of .github/workflows/brightdesk-private-maintenance.yml were observed on push events from these feature/document branches. Those are separate from the product PR validation workflows and their cause has not been established here. Do not claim the private maintenance workflow passed; inspect its exact logs and permissions separately before changing it.
