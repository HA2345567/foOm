# Latest recording review - 2026-11-10

Recording: `proj_1794292701056811` (screen, webcam, and adjacent JSON metadata).
Original media was inspected without overwriting it. Local visual evidence and the edited
excerpt are under `target/latest-recording-audit/`, which is ignored by Git.

## Verdict

The recording-to-editor handoff works, and the sampled autozoom/webcam export renders and
plays correctly. This take does not meet a Screen Studio quality bar yet. Correct rendering
is not proof of good automatic framing, smooth capture, synchronized tracks, or good lighting.

## Observed issues

| Area | Evidence | Assessment |
| --- | --- | --- |
| Stop synchronization | Screen: 125.559533 seconds. Webcam packets and final webcam chunk: approximately 83.13 / 83.245 seconds. | High: native screen capture continues while browser sidecars finish writing. The existing take has a roughly 42-second screen-only tail. |
| Webcam smoothness | 614 packets over 83.13 seconds; largest timestamp gap 3.489 seconds. | High: visible freezes/irregular motion under the load present during this recording. Retiming cannot invent missing frames. |
| Screen smoothness | 3007 H.264 frames, about 23.95 FPS after native slow-capture retiming. | Does not demonstrate the requested 60-FPS capture quality. |
| Automatic subject selection | Eleven clicks; several target browser tabs, window chrome, or the taskbar. The 64.341-second click is at normalized y=0.0104. | Mechanical click following works, but the rendered zoom emphasizes navigation and crops much of the diagram. This needs contextual focus decisions or manual adjustment, not an unconditional edge-coordinate filter. |
| Screen detail | Source: 1366 by 768. | A 1.8x zoom uses roughly a 759 by 427 source crop. Higher export resolutions cannot restore missing detail. |
| Webcam appearance | Source: 640 by 480; strong side/back lighting and very tight head framing. | Capture setup contributes to uneven exposure and cropped headroom. These are not compositor defects. |
| Audio | No audio streams in either captured file. | Voice quality, noise reduction and lip sync cannot be certified from this silent take. Audio may have been disabled; absence alone does not prove a microphone defect. |

## Production export proof

An actual eight-second excerpt from screen time 60-68 seconds was exported through the
production VideoExporter, FrameRenderer, webcam compositor, WebCodecs encoder and MP4 muxer.
It uses the real click at 64.341 seconds, a 1.8x automatic zoom, picture-in-picture webcam,
24px padding and a neutral background. This controlled configuration is not a capture of
all current unsaved editor settings. It leaves the editable cursor overlay off, so this
check does not certify cursor-overlay alignment or absence of a baked-in cursor.

- Exported MP4 plays and has approximately eight seconds of duration.
- Webcam frames were composited throughout the excerpt (241 rendered frames).
- Maximum adjacent-frame zoom-scale step: 0.03710 at 30 FPS (test limit 0.06).
- Four decoded MP4 frames differ from their rendered reference by mean RGB errors
  between 0.91 and 1.52 on a 0-255 scale (test limit 5).
- Decoded samples were visually inspected before, during and after zoom.
- The camera shrinks during the zoom; the sampled overlay remains on screen.
- The original H.264-in-WebM webcam sidecar also loads and decodes through the production
  StreamingVideoDecoder without transcoding. Its missing container duration is handled by
  packet-duration scanning, which reports approximately 83 seconds. The duration mismatch
  is real capture length, not merely a missing WebM Duration header.

Artifacts: `edited-excerpt.mp4`, `edited-967.png`, `edited-4333.png`,
`edited-6467.png`, `edited-7467.png`, `capture-report.json`, `export-report.json`,
`screen-sheet.jpg`, and `webcam-sheet.jpg` under `target/latest-recording-audit/`.

## Fix implemented after this review

On Windows, native capture is frozen before stopping browser sidecars and awaiting their
queued writes. The recording clock and input telemetry are therefore frozen while Saving
runs. A failed freeze keeps the sidecars running and exposes the failure for retry instead
of silently ending only the webcam. This changes future recordings; it does not repair
missing webcam frames or overwrite the original take. All 20 recorder lifecycle regressions passed, including delayed
sidecar writes and a failed freeze. A new loaded-device recording is still needed to
measure synchronization and frame pacing after this change.

## Comparison references

Screen Studio documents automatic zoom as focusing on recorded click locations, with manual
focus needed where no click exists: https://screen.studio/guide/auto-zoom . Its webcam
recording guidance describes separate capture and editable camera presentation:
https://screen.studio/guide/webcam-microphone . These pages establish workflow expectations;
they do not provide measured numerical parity with this Windows implementation.

## Build and test evidence

- Full desktop suite before the final synchronization fix: 328 passed across 38 files.
- Recorder lifecycle after the synchronization fix: 20 passed.
- Four-edge native-surface browser geometry: 4 passed.
- Real excerpt compositor / encoder / decoded-frame test: passed.
- Original raw webcam metadata and decoding test: passed.

- Final TypeScript check after the synchronization fix: passed.
- Production UI bundle: built successfully; no private audit media present in dist.

## Remaining validation

An independent live preview-to-export comparison, full-length export, microphone/system
sound checks, cursor-overlay comparison, a repeat recording after the synchronization fix,
and capture under low versus heavy system load are not certified by this excerpt.
No claim is made that every editor feature or operating system has passed.
