# Brightdesk Pages — sherpa speech stack review

**Reviewed:** 7 December 2026  
**Status:** Research decision and implementation guidance only. No engine, runtime dependency or model has been added.  
**Product:** Brightdesk Pages for Windows, macOS and Linux  
**Related work:** [Issue #166 — prove offline Australian-English dictation on all desktops](https://github.com/conz20/Brightdesk-Pages/issues/166)

## Decision

Keep **sherpa-onnx** as the primary engine candidate for the first Pages offline-dictation proof of concept, including multilingual evaluation. Its upstream model catalogue includes multilingual Whisper ASR models and spoken-language identification; that is a stronger starting point for broad language coverage than selecting a single English-only recogniser. Keep **sherpa-ncnn** as a fallback/comparison candidate, especially for its small native runtime and documented local Windows/macOS/Linux support. Do not add both engines to Pages by default.

**Multilingual dictation is a product requirement.** Pages must be designed to add languages through separately versioned, locally installed model packs rather than hard-coding English into the editor or bundling one model for every user. Australian English (`en-AU`) is the first required quality baseline, not the only intended language.

The other supplied repositories have narrower roles:

- **k2:** FSA/FST algorithms and supporting speech research/training infrastructure. It is not a default runtime dependency for a sherpa-onnx based Pages dictation feature.
- **icefall:** speech-recognition training recipes built around k2 and Lhotse. Its repository lists datasets and recipes spanning English, Mandarin Chinese, Japanese, Arabic and multilingual collections such as CommonVoice and VoxPopuli. This is useful for understanding and evaluating language/model options; a dataset recipe is not proof that a packaged, production-ready model exists for Pages.
- **ZipVoice:** Chinese/English text-to-speech (TTS), not speech recognition. It cannot recognise microphone speech and is not needed for dictation.
- **OmniVoice:** a separate multilingual TTS/voice-cloning research project advertising 600+ output languages. That is speech generation, not speech recognition. Do not use its “600+ languages” claim as a dictation-coverage claim, and do not add it to the dictation dependency chain.
- **sherpa-ncnn:** an alternative local streaming speech-recognition/VAD engine. Its upstream README demonstrates Chinese/English mixed recognition and lists Windows, macOS and Linux support. Evaluate it only if sherpa-onnx packaging, resource use or model compatibility fails the Pages proof-of-concept gates, or a specific tested language/model combination favours it.

The user-facing goal is live speech-to-text inserted into the active document. Audio-file transcription is a separate feature and acceptance path. Read Aloud is also separate: it uses local operating-system voices today and does not imply that Pages needs a bundled TTS engine.

## Repository review

| Repository | Upstream licence observed | Actual role | Pages decision |
|---|---|---|---|
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache-2.0 repository licence | Local streaming and non-streaming ASR; includes multilingual Whisper model options and spoken-language identification | **Primary multilingual POC candidate** |
| [sherpa-ncnn](https://github.com/k2-fsa/sherpa-ncnn) | Apache-2.0 repository licence | Local streaming ASR and VAD using ncnn; README documents Windows, macOS and Linux and a Chinese/English mixed-language demo | **Fallback/comparator; assess language/model coverage before selection** |
| [k2](https://github.com/k2-fsa/k2) | Apache-2.0 repository licence | FSA/FST algorithms and PyTorch-compatible speech research/training infrastructure | **Do not bundle by default**; add only if a proven selected model/runtime path requires it |
| [icefall](https://github.com/k2-fsa/icefall) | Apache-2.0 repository licence | ASR recipes built on k2 and Lhotse for multiple datasets and languages | **Research/evaluation reference; not a customer runtime dependency** |
| [ZipVoice](https://github.com/k2-fsa/ZipVoice) | Apache-2.0 repository licence | Zero-shot TTS; the released example model is bilingual Chinese/English | **Exclude from dictation**; separate TTS research only |
| [OmniVoice](https://github.com/k2-fsa/OmniVoice) | Apache-2.0 repository licence | Multilingual TTS/voice cloning; upstream advertises 600+ spoken output languages | **Exclude from dictation**; do not treat TTS language count as ASR coverage |

Repository licence is not the same as model-weight, training-data, tokenizer, vocabulary, or third-party runtime licensing. Each selected model and each redistributed binary must receive its own provenance and licence review before distribution.

## Multilingual language and model design

The language list must be driven by verified **ASR model capability**, not by the number of languages advertised by a TTS project or by the number of datasets in a training repository. The sherpa-onnx documentation lists multilingual Whisper models and spoken-language identification. Its model documentation distinguishes English-only `.en` variants from multilingual model variants. This makes multilingual Whisper a concrete candidate to evaluate, not an automatic promise that every language, dialect or locale will meet Brightdesk quality standards.

The Pages design must provide:

1. A **Dictation language** selector with a clear language and regional variant (for example, English — Australia), plus an optional **Detect language** mode only when the selected local model supports it.
2. A locally stored **language/model catalogue** showing the exact supported languages and variants for each model, model version, download size, required disk space, engine compatibility and licence status. Do not show a language as supported until its selected model passes the relevant tests.
3. A separate explicit **Install language pack** action. Never download models automatically when a document opens, when the microphone starts, or merely because a language is selected. Explain download size and licence before installation.
4. Support for multiple installed language packs, switching between them without reinstalling Pages, and a per-document language preference. Keep dictation language separate from spelling/proofing language and the operating-system display language.
5. Clear handling of unsupported or uncertain speech: show the recognised language and confidence only when the engine provides meaningful values, ask before switching language when appropriate, and never silently substitute English for a language that is not available.
6. Unicode-safe insertion for Latin, Cyrillic, Greek, Arabic, Indic and CJK scripts; preserve combining marks, punctuation and right-to-left text direction. Test mixed right-to-left/left-to-right paragraphs and caret positioning.
7. An optional mixed-language/code-switching mode only for models proven to support it. The sherpa-ncnn upstream demo shows Chinese/English mixed recognition, but that single demo does not prove general multilingual coverage.

A sensible first evaluation pool is `en-AU` plus selected multilingual pilot locales such as Simplified Chinese, Japanese, Spanish, French, German, Arabic and Hindi, subject to the exact model's published support and local quality results. This is a **test shortlist**, not a claim that those languages are already supported or production-ready. Add further languages by evidence and user demand, without making the editor architecture depend on a fixed list.

The language-pack catalogue must also support model-specific dialect/locale labels, vocabulary or phrase hints where supported, punctuation behaviour, numerals/date formatting expectations, script direction, text segmentation rules and known limitations. For languages without whitespace word boundaries, evaluate character error rate and suitable language-specific segmentation metrics rather than relying on word error rate alone.

## Windows, macOS and Linux target fit

The sherpa-onnx README lists Windows, macOS and Linux support, including x64 on all three and arm64 on macOS. It also lists a Node.js API and native bindings for multiple languages. This makes it the best first candidate for the existing Electron application, but the upstream support table is not proof that the exact packaged Brightdesk app works.

| Brightdesk target | POC target | Required verification |
|---|---|---|
| Windows x64 NSIS | sherpa-onnx x64 native runtime | DLL loading from installed app; microphone permission; no PATH or environment-variable setup |
| macOS universal DMG/PKG/ZIP | both x64 and arm64 native slices | Correct architecture selection, dependent dylibs, signing/notarisation compatibility and microphone permission |
| Linux x64 AppImage/DEB | sherpa-onnx x64 native runtime | Shared-library resolution from installed package; supported distro baseline; no LD_LIBRARY_PATH requirement |

Do not treat upstream's broad Linux/ARM/device matrix as a reason to expand Brightdesk's currently approved release targets. The Pages product targets remain Windows x64, macOS universal and Linux x64.

## Engine integration guidance

1. Keep the editor UI independent of the recognition engine behind a small Pages-owned speech-provider interface.
2. Prototype sherpa-onnx using the existing documented Node binding or a narrowly scoped native bridge. Confirm compatibility with the exact Electron embedded Node runtime before choosing the packaging approach.
3. Do not change Node.js, Electron, electron-builder, the product architecture or release workflows just to accommodate the POC.
4. Do not assume a Node-API addon automatically works in Electron. Test the actual binary, ABI/Node-API requirements, dependent libraries and lifecycle in development and packaged builds.
5. If the Node binding needs environment variables, manual library installation, external Python, CUDA or user shell configuration, it fails the normal customer installation requirement. Bundle only legally cleared required runtime files and resolve libraries within the installed application.
6. Use sherpa-ncnn only for a measured comparison if sherpa-onnx fails a stated gate. Its static-link option and ncnn-only inference stack may simplify deployment, but its model accuracy, language coverage, CPU use and packaging still need the same tests.
7. Avoid shipping two recognisers or duplicate inference runtimes unless evidence demonstrates a material user benefit that justifies the larger install and maintenance burden.

## What is deliberately excluded

### k2

The k2 repository is not automatically needed simply because it belongs to the same project family. ZipVoice's own instructions say k2 is necessary for training and can speed up inference, while ZipVoice inference can run without it. Pages is not training or fine-tuning speech models. Do not add k2 to the Pages runtime unless the exact selected deployment path proves it is required.

### ZipVoice

ZipVoice generates speech from text. The released example model is bilingual Chinese/English. It is not an ASR engine and does not turn microphone audio into document text. Its repository describes a Python/PyTorch workflow and model downloads; that is not part of the offline dictation path. Do not add ZipVoice, Python, PyTorch, voice-cloning models or downloaded TTS weights to the Pages dictation package.

### OmniVoice

OmniVoice is a multilingual TTS and voice-cloning project whose README advertises 600+ output languages. This is relevant only to a separate future speech-generation evaluation. It does **not** establish microphone speech-recognition coverage. Do not use its language count to claim dictation support, and do not add its Python/PyTorch stack, voice-cloning workflow or model weights to the Pages dictation package.

### sherpa-ncnn

Keep as a backup candidate, not a second default engine. Its README advertises offline streaming ASR and VAD on Windows, macOS and Linux, with C/C++ and JavaScript bindings and a statically linked build option. A controlled POC should compare it only if needed, using the same Australian-English test corpus and the same packaged-app checks as sherpa-onnx.

## Dictation behaviour Pages must provide

- Dictation starts only after a clear user action and an explicit microphone permission grant.
- Show a persistent, accessible listening state and a clear Pause/Resume/Stop control.
- Process microphone audio locally. No network access is needed after a model is installed.
- Keep partial recognition results in a preview; do not continually rewrite the document as words change.
- Insert final text at the saved caret/selection as one undoable document transaction.
- Stop microphone capture and release audio/recogniser resources on Stop, window close, permission revocation, device loss or application shutdown.
- Do not save raw dictation audio by default.
- Keep dictation separate from audio-file transcription and from voice commands.
- Keep the selected input language visible while listening; allow Pause/Resume/Stop without losing the selected model or saved caret.
- Support explicit locale selection first. Language auto-detection and mid-sentence language switching are optional capabilities gated by model-specific tests; do not infer them from the presence of a multilingual model alone.
- Handle code-switching only when the installed model specifically supports the language combination. Otherwise show the limitation and let the user choose a single language.
- Voice commands, if ever added, must use an explicit allow-list and must never execute shell, scripts or arbitrary operating-system actions.
- Make controls keyboard-accessible and screen-reader announced; never communicate listening state by colour or sound alone.
- Respect the selected document language and proofing language. Australian English remains unverified until measured.

## Model and licensing gate

The engine's Apache-2.0 licence does not grant the same licence to every model available for it. Before any model is offered through Brightdesk's controlled language/resource process:

- Pin the exact model repository revision and every model file.
- Record model task, locale, language variant, quantisation, file sizes and SHA-256 hashes.
- Record model-card licence, upstream checkpoint licence, training-corpus provenance and required attribution/notices.
- Check redistribution rights for weights, tokenizer, vocabulary and any VAD/punctuation companion model separately.
- Show the licence, locale, download size and required disk space before an explicit user installation action.
- Never auto-download a model, and never include model weights in a release until the legal and technical gates pass.

The previously documented English streaming Zipformer candidate is a research candidate only. Generic English training is not evidence of acceptable Australian-English recognition. Use the authorised en-AU evaluation dataset route already specified in the existing offline speech evaluation document; do not commit or re-host evaluation recordings or transcripts.

## Required proof-of-concept gates

- Measure `en-AU` WER/CER using the authorised fixed test subset and synthetic challenge phrases; this is the mandatory first locale baseline.
- For each additional pilot language, define a separately authorised and licensed fixed evaluation set, locale/dialect metadata, a language-appropriate error metric and a minimum quality threshold before calling it supported.
- Evaluate at least one non-Latin script and right-to-left language before declaring multilingual UI/insertion complete; test code-switching only for a specific supported model combination.
- Measure first-partial latency, finalisation latency, real-time factor, CPU, memory, startup and model-load time per model, language and target platform.
- Test quiet speech, natural speech, punctuation, names, numbers, local place names, numerals, dates, and common document vocabulary in every language under evaluation.
- Test microphone allow/deny/revoke, unavailable input, device switching, pause/resume/stop and window/application shutdown.
- Block outbound network access during recognition after model installation and verify dictation still works.
- Verify saved-caret insertion, selection replacement, one-step Undo, no duplicate partial insertion and no loss of existing text.
- Test Windows x64, macOS x64, macOS arm64 and Linux x64 using the actual Electron runtime and packaged application.
- Test the configured NSIS, universal DMG/PKG/ZIP and AppImage/DEB packaging paths when the POC is ready. A unit test or upstream platform table is not native packaging acceptance.
- Verify each installed language pack's integrity, model hash, engine compatibility, uninstall/removal and update behaviour without leaving orphaned files or removing a model still used by another document.
- Keep all test audio local and temporary; retain only aggregate metrics and build/model metadata.

Do not declare Australian English supported or dictation production-ready until the acceptance thresholds are set from measured results and all three desktop platforms pass.

## Source references

- [sherpa-onnx repository and supported platforms/APIs](https://github.com/k2-fsa/sherpa-onnx)
- [sherpa-onnx documentation](https://k2-fsa.github.io/sherpa/onnx/)
- [sherpa-onnx Apache-2.0 licence](https://github.com/k2-fsa/sherpa-onnx/blob/master/LICENSE)
- [k2 repository](https://github.com/k2-fsa/k2)
- [k2 Apache-2.0 licence](https://github.com/k2-fsa/k2/blob/master/LICENSE)
- [ZipVoice repository and inference requirements](https://github.com/k2-fsa/ZipVoice)
- [ZipVoice repository and Chinese/English TTS model](https://github.com/k2-fsa/ZipVoice)
- [ZipVoice Apache-2.0 licence](https://github.com/k2-fsa/ZipVoice/blob/main/LICENSE)
- [OmniVoice repository and 600+ language TTS claim](https://github.com/k2-fsa/OmniVoice)
- [OmniVoice Apache-2.0 licence](https://github.com/k2-fsa/OmniVoice/blob/master/LICENSE)
- [sherpa-ncnn repository and platform support](https://github.com/k2-fsa/sherpa-ncnn)
- [sherpa-ncnn Apache-2.0 licence](https://github.com/k2-fsa/sherpa-ncnn/blob/master/LICENSE)
- [sherpa-onnx multilingual pre-trained model catalogue](https://k2-fsa.github.io/sherpa/onnx/pretrained_models/)
- [sherpa-onnx Whisper model export and English-only versus multilingual model note](https://k2-fsa.github.io/sherpa/onnx/pretrained_models/whisper/export-onnx.html)
- [sherpa-onnx spoken-language identification models](https://k2-fsa.github.io/sherpa/onnx/spoken-language-identification/pretrained_models.html)
- [icefall ASR recipes and dataset list](https://github.com/k2-fsa/icefall)
- [icefall Apache-2.0 licence](https://github.com/k2-fsa/icefall/blob/master/LICENSE)
- [k2 FSA/FST and PyTorch integration](https://github.com/k2-fsa/k2)
- [Existing Pages offline speech evaluation](./PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md)
- [Issue #166 — offline Australian-English dictation](https://github.com/conz20/Brightdesk-Pages/issues/166)

**Implementation status:** research only. No production engine, model, package dependency, runtime permission change or installer content is added by this document.
