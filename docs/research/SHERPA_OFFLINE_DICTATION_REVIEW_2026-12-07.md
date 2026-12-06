# Brightdesk Pages — sherpa speech stack review

**Reviewed:** 7 December 2026  
**Status:** Research decision and implementation guidance only. No engine, runtime dependency or model has been added.  
**Product:** Brightdesk Pages for Windows, macOS and Linux  
**Related work:** [Issue #166 — prove offline Australian-English dictation on all desktops](https://github.com/conz20/Brightdesk-Pages/issues/166)

## Decision

Keep **sherpa-onnx** as the primary engine candidate for the Pages offline-dictation proof of concept. Keep **sherpa-ncnn** as a fallback/comparison candidate only. Do not add both engines to Pages.

The other supplied repositories have narrower roles:

- **k2:** supporting speech research/training infrastructure. It is not a default runtime dependency for a sherpa-onnx based Pages dictation feature.
- **ZipVoice:** text-to-speech (TTS), not speech recognition. It is not needed for dictation and must not be pulled into the dictation dependency chain.
- **sherpa-ncnn:** an alternative local streaming speech-recognition/VAD engine. Evaluate only if sherpa-onnx native packaging, startup, resource use or model compatibility fails the Pages proof-of-concept gates.

The user-facing goal is live speech-to-text inserted into the active document. Audio-file transcription is a separate feature and acceptance path. Read Aloud is also separate: it uses local operating-system voices today and does not imply that Pages needs a bundled TTS engine.

## Repository review

| Repository | Upstream licence observed | Actual role | Pages decision |
|---|---|---|---|
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache-2.0 repository licence | Local streaming and non-streaming ASR; also offers TTS, VAD and other speech functions | **Primary POC candidate** |
| [k2](https://github.com/k2-fsa/k2) | Apache-2.0 repository licence | FSA/FST algorithms and PyTorch-compatible speech research/training infrastructure | **Do not bundle by default**; add only if a proven selected model/runtime path requires it |
| [ZipVoice](https://github.com/k2-fsa/ZipVoice) | Apache-2.0 repository licence | Zero-shot text-to-speech generation, including dialogue generation | **Exclude from dictation**; revisit only for a separate TTS decision |
| [sherpa-ncnn](https://github.com/k2-fsa/sherpa-ncnn) | Apache-2.0 repository licence | Local streaming ASR and VAD using ncnn; can be statically linked | **Fallback/comparator only** |

Repository licence is not the same as model-weight, training-data, tokenizer, vocabulary, or third-party runtime licensing. Each selected model and each redistributed binary must receive its own provenance and licence review before distribution.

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

ZipVoice generates speech from text. It is not an ASR engine and does not turn microphone audio into document text. Its README describes a Python/PyTorch workflow and model downloads from Hugging Face. That is not part of the offline dictation path. Do not add ZipVoice, Python, PyTorch, voice-cloning models or downloaded TTS weights to the Pages dictation package.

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

- Measure Australian-English WER/CER using the authorised fixed test subset and synthetic challenge phrases.
- Measure first-partial latency, finalisation latency, real-time factor, CPU, memory, startup and model-load time.
- Test quiet speech, natural speech, punctuation, names, numbers, Australian place names and common document vocabulary.
- Test microphone allow/deny/revoke, unavailable input, device switching, pause/resume/stop and window/application shutdown.
- Block outbound network access during recognition after model installation and verify dictation still works.
- Verify saved-caret insertion, selection replacement, one-step Undo, no duplicate partial insertion and no loss of existing text.
- Test Windows x64, macOS x64, macOS arm64 and Linux x64 using the actual Electron runtime and packaged application.
- Test the configured NSIS, universal DMG/PKG/ZIP and AppImage/DEB packaging paths when the POC is ready. A unit test or upstream platform table is not native packaging acceptance.
- Keep all test audio local and temporary; retain only aggregate metrics and build/model metadata.

Do not declare Australian English supported or dictation production-ready until the acceptance thresholds are set from measured results and all three desktop platforms pass.

## Source references

- [sherpa-onnx repository and supported platforms/APIs](https://github.com/k2-fsa/sherpa-onnx)
- [sherpa-onnx documentation](https://k2-fsa.github.io/sherpa/onnx/)
- [sherpa-onnx Apache-2.0 licence](https://github.com/k2-fsa/sherpa-onnx/blob/master/LICENSE)
- [k2 repository](https://github.com/k2-fsa/k2)
- [k2 Apache-2.0 licence](https://github.com/k2-fsa/k2/blob/master/LICENSE)
- [ZipVoice repository and inference requirements](https://github.com/k2-fsa/ZipVoice)
- [ZipVoice Apache-2.0 licence](https://github.com/k2-fsa/ZipVoice/blob/main/LICENSE)
- [sherpa-ncnn repository and platform support](https://github.com/k2-fsa/sherpa-ncnn)
- [sherpa-ncnn Apache-2.0 licence](https://github.com/k2-fsa/sherpa-ncnn/blob/master/LICENSE)
- [Existing Pages offline speech evaluation](./PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md)
- [Issue #166 — offline Australian-English dictation](https://github.com/conz20/Brightdesk-Pages/issues/166)

**Implementation status:** research only. No production engine, model, package dependency, runtime permission change or installer content is added by this document.
