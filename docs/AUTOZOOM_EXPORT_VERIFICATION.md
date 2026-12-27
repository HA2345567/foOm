# Autozoom bug fixes and export verification

## Changes

- Preserve click timestamps as `anchorTimeMs` through generation and project save/reopen. Shorten holds at the clip end rather than shifting the click earlier.
- Retain distinct rapid clicks. Connect the camera between click anchors and keep generated timeline bars disjoint.
- Remove the bottom-5.5% heuristic: normalized position cannot identify a taskbar in a window/region recording.
- Limit the landing point to the actual region end so short zoom regions have a continuous strength envelope.

## Actual export evidence

The opt-in browser check uses the production `VideoExporter`, `FrameRenderer`, WebCodecs encoder and MP4 muxer. It exports three 8-second, 640×360, 30-FPS videos:

1. Deterministic moving/color fixture with separate clicks 240 ms apart, a click at 96% height and a click 200 ms before the end.
2. An isolated late-click fixture to verify the frame stays unzoomed before the intended lead-in.
3. An eight-second segment of a real desktop recording, using click coordinates/timestamps extracted from its original metadata.

The resulting MP4s are loaded and played in Chromium. Eighteen decoded frames are compared with captured rendered composition frames, synchronized through `requestVideoFrameCallback` to avoid reading stale frames after seeks. The mean RGB absolute difference was 0.40–1.78 on a 0–255 scale (threshold 5). Each clicked target remains inside the exported frame at its click. Largest observed adjacent-frame scale change was approximately 0.0371 at 30 FPS (threshold 0.06). Saved decoded images were also visually inspected.

FFprobe independently reported H.264, 640×360, 240 frames and 8.000 seconds for the edge fixture. FFmpeg decoded the real-recording and late-click MP4s without errors.

Artifacts are local, ignored files under `target/autozoom-verification/`: `edge-cases.mp4`, `late-click.mp4`, `real-recording.mp4`, decoded/reference PNGs and `report.json`.

## Reproduce

From the repository root, provide a recording with adjacent JSON mouse metadata and choose an eight-second range containing clicks:

```powershell
./scripts/prepare-autozoom-verification.ps1 -RecordingPath 'C:/path/recording.mp4' -StartSeconds 38
cd apps/desktop/ui-react
$env:VITE_TEST_AUTOZOOM_EXPORT='1'
bun run test:browser -- src/lib/exporter/autozoomVerification.browser.test.ts
```

Fixtures and their metadata are excluded from release bundles. The recorded range used here had two distinct clicks. Unit regressions additionally cover a single telemetry point, the 19.8-second click in a 20-second clip, save/reopen, rapid target resolution and one-millisecond envelope continuity.

## Limits

This verifies source media/telemetry → generated zooms → production compositor → encoded MP4 → decoded frames. It does not certify the native toolbar handoff, all aspect ratios/devices, or an independent live React preview pixel comparison. The spring intentionally eases the camera toward its target; preserving a click anchor does not mean the physical spring is exactly settled on that frame. Existing saved autozooms need regeneration with the autozoom toggle to apply the new scheduling; edited manual regions are retained.
