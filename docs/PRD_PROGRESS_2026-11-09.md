# PRD implementation progress — November 9, 2026

This is an implementation checkpoint, not a release certification.

## Implemented in this pass

- Preserve automatic zoom origin, cursor-follow choice and custom scale through project normalization and reopen.
- Loop imported music against the source clock so seeks, trims and speed changes remain aligned in preview and export.
- Decode local recording audio to mono 16 kHz, trim leading silence, group timed caption segments into editable annotation regions and reconcile caption overlaps.
- Export SRT from the Captions panel with cuts and speed changes reflected in cue times.
- Use one set of supported MP4 preset labels and frame rates; remove unsupported low/ultra choices that silently resolved to source settings.
- Strengthen the browser MP4 test to load, decode and play exported output and check dimensions/duration.
- Add Windows capture storage preflight and preserve recoverable source audio/staged media during startup cleanup.
- Restore valid orphan recording documents/media to Recent Projects.

## Evidence

- Project persistence and soundtrack checks: 25 passed.
- Caption primitives and SRT checks: 5 passed.
- Browser MP4 decode/play test: passed, including 320×180 output and duration tolerance of two output frames.
- Shared export preset checks: 6 passed. Final integrated desktop TypeScript check passed; whitespace diff checks passed.
- Previous complete baseline: 305 desktop tests passed; Rust workspace 37 passed, 2 hardware tests ignored; desktop typecheck and production UI build passed.
- Isolated Windows installer exists at `target-release-validation/release/bundle/nsis/foOom_0.2.0_x64-setup.exe`. It predates this pass and must be rebuilt before distributing these changes.

## Still required before claiming full PRD completion

- Local transcription is now implemented with Whisper Tiny, a first-use model download and a cached model. Actual browser inference passed on a speech fixture, including a second run blocking remote fetches. Broader language/accent/long-recording quality acceptance remains.
- Reversible voice cleanup is implemented with shared preview/export rumble/hiss filters. Signal-processing browser checks passed 2 tests. This does not isolate speech from other voices or system audio.
- Experimental native macOS AVFoundation display and Linux X11 display/region capture adapters are implemented and wired to the shared recorder handoff. Native target-OS runtime validation remains; Wayland, per-window capture, device/audio tracks, editable cursor telemetry and pause are unsupported in these adapters.
- Clean-install, offline recording-to-editor-to-export validation; monitor/device/DPI/hardware matrix; accessibility runtime checks.
- Full preview/export image comparisons across composition effects, realistic autozoom and cursor interactions.
- During-capture low-storage handling and verified recovery from forced termination.
- Successful current hosted CI runs and rebuilt release artifact verification.

## Latest implementation and verification

- Real Whisper Tiny inference: synthesized speech recognized the expected words. A second worker run with remote network fetches blocked reused the cached model successfully. The WASM runtime is bundled in production output; model files remain an explicit first-use download.
- Production UI build passed with the transcription worker and WASM assets. Known chunk-size and duplicate static/dynamic import warnings remain.
- Native Rust tests passed 15 tests, 2 hardware tests ignored; Tauri shell `cargo check -p foOm --locked -j 2` passed with one unused-import warning.
- Local encoder fixture passed software libx264 and Intel Quick Sync encoding plus MP4 decode; NVIDIA/AMD encoders were unavailable on this machine. Machine-readable evidence: ignored `target/hardware-validation/results.json`.
- Toolbar restart now asks whether to keep or discard the take, and confirmed retake starts the recording flow again. Device toggles expose pressed state, keyboard focus is visible, editor-opening errors surface, and docking uses neutral grey.
- Fresh-runner installer launch/resource/sidecar checks and media evidence upload were added to Windows CI. They have not run on the current uncommitted changes and do not prove full capture-to-export acceptance.
- Recorder regression tests passed 10/10; toolbar tests passed 8/8 after retake protection; caption/bridge tests passed 27 combined checks. Final integrated desktop typecheck passed. During overlapping builds some Vitest thread workers timed out; the isolated fork-pool reruns completed.
- Native toolbar launched and its accessible control labels/toggle semantics were observed. Computer-use window capture timed out and click geometry was unavailable, including after raising the window. Full live visual interaction testing was therefore blocked and is not certified.

The implementation of helpers and passing unit tests do not establish the remaining device/runtime acceptance criteria.

## Recording recovery evidence

- Latest native checks: `cargo test -p rust-core --locked -j 2` passed 13 tests; 2 hardware tests remain ignored. This includes the recovery registration and storage threshold tests.
- Native recording now writes fragmented H.264 MP4 with a 60-frame GOP and a durable initial JSON recovery journal before starting capture. Normal finalization replaces the journal with complete metadata.
- On restart, valid orphan documents with sibling nonempty MP4 files are registered once in Recent Projects. A zero-duration journal is probed and updated from the media. Existing saved projects are never replaced.
- Startup cleanup retains source WAV audio and staged MP4 files after interrupted postprocessing.
- Storage preflight checks the recording user's available quota and rejects starts below 512 MiB. During-capture disk monitoring remains outstanding.
- Recovery fixture: generated four one-second H.264 MP4 fragments, removed the final fragment (22,051 bytes to 16,971 bytes), then decoded the remainder with FFmpeg successfully. FFprobe reported 90 decoded frames and 3.000000 seconds. Fixture files are under ignored `target/recovery-fixture`.
- This fixture demonstrates recovery of complete fragments; forced termination of the native app, a partial final fragment, webcam/audio recovery, missing telemetry notification and a clean-install restart still require runtime acceptance checks. Frames in an unfinished fragment and uncheckpointed cursor events may be lost.
