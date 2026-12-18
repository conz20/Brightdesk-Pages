# Brightdesk Pages — offline speech engine evaluation

**Reviewed:** 4 December 2026  
**Status:** First version built on 18 December 2026 after the owner asked for dictation in the apps. Pages uses the WebAssembly build of sherpa-onnx 2.0.4 with the MIT-licensed Moonshine Tiny English int8 model, pinned in `src/speech-model.json`. Checked on Linux only, with a recording played through a pretend microphone. Real microphones, Windows, macOS and Australian English accuracy are still to be tested. The comparison below is the earlier research.  
**Product:** Brightdesk Pages for Windows, macOS and Linux.

## Decision summary

Evaluate **sherpa-onnx 2.0.3** first for low-latency offline dictation, using its native Node addon and the English streaming Zipformer int8 model as a candidate—not as an approved redistributable model yet. Compare the native addon with its WebAssembly package and retain **whisper.cpp 1.9.6** as a separate offline transcription/accuracy comparator.

Do not add either engine or model to `package.json`, the lockfile, an installer or Brightdesk language resources until the exact Electron 45.6.0 packaging, Windows/macOS/Linux runtime behaviour, model provenance/licence, Australian English accuracy and offline/privacy tests have passed.

**Australian English is not yet a verified capability.** The candidate streaming Zipformer model is documented as generic English and trained on LibriSpeech; there is no evidence yet that it reaches acceptable word error rates on Australian speech. The en-AU evaluation corpus must decide this.

## Product boundaries

- Dictation is live speech inserted at the active caret. Transcription processes an audio file selected by the user. They are separate workflows and acceptance tests.
- All recognition must run locally after a model is installed. Do not send audio or document text to Brightdesk servers, hosted AI, speech APIs or other external services.
- Model discovery and installation must use only the approved Brightdesk-controlled resource process. Show licence, locale, size and required disk space before the user chooses Install. Never auto-download a model.
- Each model manifest must contain exact upstream and derived repository revisions, model task, locale/variant, licence and notices, per-file SHA-256, file size, engine compatibility and a verification date.
- Never execute voice commands as shell or OS commands. Interpret only explicit, allow-listed editing commands, and make document changes undoable.
- The user must always be able to see the listening state and stop/pause it. Audio capture ends when dictation stops, the Pages window closes or the product switches away.
- Keep the shared implementation and model behaviour aligned across Windows, macOS and Linux. Differences may be platform microphone permissions, audio devices and native packaging—not missing speech features.

## Candidate comparison

| Candidate | Current evidence | Best role | Main concern / gate |
|---|---|---|---|
| **sherpa-onnx 2.0.3** | Apache-2.0 engine; local streaming and non-streaming ASR; Node addon and WASM APIs | First candidate for live dictation; potentially offline transcription too | Native addon/shared-library integration with Electron and the exact packaged apps; per-model licences and en-AU WER still need validation |
| **whisper.cpp 1.9.6** | MIT-licensed C/C++ project; multilingual quantised models; offline audio transcription | Independent accuracy comparator and later file transcription POC | Larger model footprint; the example microphone loop needs buffering/VAD and is not itself proof of a robust streaming editor experience |
| **Vosk** | Apache-2.0 API; published small English-US model ~40 MB and English-India ~36 MB | Lightweight comparison only | Current published catalogue reviewed does not list an English-Australia model; US/India models are not an acceptable substitute without testing |
| **Coqui STT** | Upstream says the project is no longer actively maintained and its online Model Zoo has stopped; historical models remain in release artifacts | Do not select for new Pages work | Maintenance and model supply-chain risk |

### sherpa-onnx engine and native packaging

- Current upstream release reviewed: `sherpa-onnx` v2.0.3. The npm native package `sherpa-onnx-node` is also v2.0.3 and uses `node-addon-api`; its documentation states Node.js 16 or later.
- Published native package targets include Windows x64, macOS x64/arm64 and Linux x64/arm64. Pages' current product targets are Windows x64, macOS universal (x64 + arm64) and Linux x64, so the advertised architectures appear to cover the target set.
- The upstream Node addon instructions require the sherpa native shared libraries to be discoverable at runtime. Their examples set `DYLD_LIBRARY_PATH` on macOS and `LD_LIBRARY_PATH` on Linux; Windows DLLs are bundled in the package. A user must not need to edit shell profiles or set environment variables to use Pages.
- Electron documents that native Node modules can have a different ABI from standalone Node.js builds and may need to be rebuilt for the exact Electron version. `node-addon-api` is based on Node-API, but that does not remove the need to load-test the actual sherpa package in Electron 45.6.0 and the packaged app.
- Pages currently pins Node.js 26.14.0 for development, Electron 45.6.0 for the desktop runtime and electron-builder 26.18.1. Do not change these pins to accommodate a candidate speech package. Test its binary compatibility against Electron's embedded Node.js 24.23.0.
- Compare `sherpa-onnx-node` with the `sherpa-onnx` WebAssembly package. The latter avoids a native addon but the upstream package describes the Node WASM wrapper as single-threaded. Measure latency and CPU before considering it suitable for real-time dictation.

### Streaming English model candidate

Candidate: `csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26`, selecting the chunk-16 / left-context-128 int8 files for the first POC.

| File | Published size (approx.) |
|---|---:|
| `encoder-epoch-99-avg-1-chunk-16-left-128.int8.onnx` | 71.1 MB |
| `decoder-epoch-99-avg-1-chunk-16-left-128.int8.onnx` | 1.31 MB |
| `joiner-epoch-99-avg-1-chunk-16-left-128.int8.onnx` | 259 kB |
| `tokens.txt` | 5.05 kB |
| `bpe.model` | 245 kB |
| **Approximate selected model files total** | **about 73 MB** |

The export model card is tagged Apache-2.0 and points to the upstream LibriSpeech checkpoint. The upstream licensing question in `k2-fsa/icefall#2102` reports that the original checkpoint initially had no licence metadata; subsequent maintainer comments say the team decided to put Apache-2.0 on the model cards, and the referenced checkpoint revision now shows an Apache-2.0 tag. The issue still appears open. Treat this as a positive update, not a completed legal clearance: pin the exact revision and record the current model-card metadata and notices before redistribution.

The model was trained on LibriSpeech, whose published dataset licence is CC BY 4.0. The model's Apache-2.0 tag must not be used to ignore the training-data provenance. Record the corpus attribution and have the final weight-redistribution terms reviewed before placing the model in a Brightdesk-controlled download catalogue.

## Australian English evaluation data

Use a fixed evaluation subset from the Mozilla Common Voice **English (Australia)** release when the current available dataset metadata and terms have been checked. The reviewed en-AU subset for Everything Open 2026 is listed as CC0-1.0; Common Voice terms prohibit attempts to identify speakers and the cited subset record says not to re-host or re-share the dataset.

Evaluation rules:

- Obtain the test set only through its authorised Mozilla Data Collective route.
- Keep the source audio and transcript files in a temporary, access-controlled evaluation workspace. Do not commit, mirror, package, attach to GitHub Actions or upload them as workflow artifacts.
- Do not attempt to identify or profile speakers. Do not retain personal recordings.
- Store only aggregate WER/CER, latency, CPU/RAM results and model/build metadata in Brightdesk engineering records. No individual clip/transcript content should enter logs.
- Use additional synthetic test phrases for punctuation, commands, names, numbers, Australian place names and document-specific vocabulary. Record their exact expected text and generation method.

## Proposed application architecture

Keep the Pages interface independent of the speech provider:

```text
Pages Review ribbon / Dictate control
        |
Local speech session controller
        |
Electron microphone permission boundary
        |
Audio capture (explicit user gesture, selected input device)
        |
16 kHz mono PCM + VAD / endpointing
        |
SpeechProvider interface
        |
sherpa-onnx adapter (POC) / alternative adapter
        |
Partial results -> transcript preview -> explicit insert
        |
Document editor insertion transaction + Undo
```

Suggested provider contract (names are design placeholders, not implemented APIs):

- `getCapabilities()` — languages, streaming/batch tasks, sample-rate/channel requirements.
- `initialize({ modelDirectory })` — load only verified local model files.
- `startStream({ language, inputDeviceId })` — open a session and report readiness.
- `acceptAudioFrame({ samples, sampleRate, timestamp })` — feed local PCM frames.
- `onPartialResult` / `onFinalSegment` — return text and timestamps without storing audio.
- `pause()` / `resume()` / `stop()` — close device and worker resources deterministically.
- `dispose()` — release native resources and model memory.

### Permission and privacy boundary

Electron's `media` permission is used for camera and/or microphone requests and exposes `details.mediaTypes`; `display-capture` is separate. Pages should allow only `audio` from its own trusted main frame following a visible user action, deny `video`, deny `display-capture`, and implement both permission-check and permission-request handlers. Do not grant all media permissions globally.

Microphone capture should use an explicit, visible user interaction. Device selection is local. On stop, close the input stream and release the recognizer stream. If the device disappears or permission is revoked, stop cleanly and keep already inserted text. Do not write raw audio to disk for dictation.

## Proof-of-concept test plan

### Accuracy

- Compute WER and CER on the exact en-AU subset and synthetic challenge phrases.
- Report results by audio condition (clean/noisy), read/spontaneous speech, and phrase category where permitted by the dataset; do not infer or publish speaker identity.
- Set acceptance thresholds only after a baseline is measured. Do not label English (Australia) supported based on generic English training or one successful sample.

### Responsiveness and resource use

- Time from first speech frame to first useful partial result.
- Time from end-of-utterance to final result.
- Real-time factor for live and file transcription.
- Peak and steady-state CPU and memory with the model loaded.
- Startup/load time, model download/install size, available disk validation, and cleanup after stop.

### Cross-platform and packaging

- Verify the native module on Windows x64, macOS x64, macOS arm64 and Linux x64 at the Electron 45.6.0 runtime.
- Test macOS universal packaging includes the correct native slices and all dependent `.dylib` files; test Linux `.so` search paths and Windows DLL loading from packaged resources.
- Test development mode and installed NSIS, DMG/PKG and AppImage/DEB builds. Shell environment variables must not be required.
- Test microphone permission grant, deny, revoke, unavailable device, device switch, close-window stop and audio-only enforcement.
- Block outbound network access during recognition and verify the inference path continues to work with the model already installed.

### Editing and accessibility

- Partial results remain a preview and do not repeatedly mutate the document.
- Final insertion occurs at the saved caret/selection as one undoable transaction.
- Pause/resume/stop controls are keyboard-accessible and announced by screen readers.
- Listening state is visible without relying on colour or sound alone.
- Dictation text is language-tagged and proofing follows the selected document language.
- Voice commands are a separate, explicit allow-list and never execute arbitrary shell or system actions.

## Recommendation and next gate

1. Proceed with a no-production-dependency POC using `sherpa-onnx-node@2.0.3` and the candidate int8 streaming model, while preserving the option to replace it through the provider interface.
2. Compare the WASM binding and `whisper.cpp` only as measured alternatives—not by feature-list claims.
3. Treat Australian English as unverified until en-AU WER/CER and latency meet a published acceptance threshold on Windows, macOS and Linux.
4. Do not package or distribute model weights until the exact model revision, licence chain, dataset attribution and checksums are approved.
5. Do not alter Node, Electron, electron-builder or existing release workflows for this POC.

## Sources reviewed — 4 December 2026

### sherpa-onnx
- [sherpa-onnx repository](https://github.com/k2-fsa/sherpa-onnx)
- [sherpa-onnx v2.0.3 release](https://github.com/k2-fsa/sherpa-onnx/releases/tag/v2.0.3)
- [sherpa-onnx-node npm package](https://www.npmjs.com/package/sherpa-onnx-node)
- [Node addon examples and library-path requirements](https://github.com/k2-fsa/sherpa-onnx/blob/master/nodejs-addon-examples/README.md)
- [Streaming ASR example](https://k2-fsa.github.io/sherpa/onnx/javascript-api/examples/streaming_asr.html)
- [Streaming Zipformer English model documentation](https://k2-fsa.github.io/sherpa/onnx/pretrained_models/online-transducer/zipformer-transducer-models.html)
- [Exported Zipformer model card and files](https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26)
- [Upstream checkpoint at the Apache-2.0-tagged revision](https://huggingface.co/Zengwei/icefall-asr-librispeech-streaming-zipformer-2023-05-17/tree/aa50e571b8597503745b675716d6fba3a182809e)
- [Icefall model-weight licensing discussion #2102](https://github.com/k2-fsa/icefall/issues/2102)
- [LibriSpeech corpus licence (CC BY 4.0)](https://openslr.org/12/)

### Alternatives and evaluation data
- [whisper.cpp v1.9.6](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.9.6)
- [whisper.cpp model size and quantisation list](https://github.com/ggml-org/whisper.cpp/blob/master/models/README.md)
- [Vosk model catalogue and licences](https://alphacephei.com/vosk/models)
- [Coqui STT maintenance notice and historical model releases](https://github.com/coqui-ai/STT)
- [Mozilla Common Voice dataset terms and current distribution](https://common-voice.github.io/common-voice-docs/en/datasets/)
- [Mozilla Common Voice en-AU subset for Everything Open 2026 (CC0; no re-hosting)](https://mozilladatacollective.com/datasets/cmko7havo02f5nw07rbwwhowe)

### Electron integration
- [Electron native Node modules](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules)
- [Electron session permissions](https://www.electronjs.org/docs/latest/api/session)
- [Electron 45 media/display-capture permission changes](https://www.electronjs.org/blog/electron-45-0)

Research and architecture reference only. It is not proof that dictation or transcription has been implemented.