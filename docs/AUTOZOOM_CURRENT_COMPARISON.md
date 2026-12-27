# Current recording versus supplied zoom reference

## Inputs and scope

- Reference: `C:/Users/Harsh/Videos/export-1781429536897.mp4`, 27.483 seconds, 1920×1080, 60 fps, silent.
- Latest local take: `proj_1798382674154701`, 50.797 seconds, 1366×768, reported average frame rate about 26.8 fps, silent.
- Its document contains nine clicks, four typing events, one window switch, and no scroll events. Page scrolling is visible in the video, but this take cannot demonstrate scroll-triggered zoom-out.
- The saved editor object is empty. The comparison therefore renders the take using fresh Balanced automatic settings; it does not reproduce unknown, unsaved desktop editor changes.
- The workflows and source resolutions differ. This is a motion comparison, not proof of complete Screen Studio parity or a matched-workflow benchmark.

## Observations and fixes

The reference holds a shot before a deliberate pull-back at approximately 7.45 seconds. SIFT feature matching with RANSAC measured 21 frames from 7.25–8.25 seconds, with at least 125 inliers in the sampled transition. Relative to its final wide frame, the shot is approximately 1.797× before release, 1.180× at 250 ms, 1.030× at 500 ms, and 1.000× at 800 ms.

The shared fixed-step camera now has a separately tuned 1.55 Hz exit spring, a 2.2 log-scale speed limit, and a 64 log-scale acceleration limit. Entry keeps its existing tuning. Center and scale use the same exit spring frequency. A camera regression checks the measured reference curve with a log-scale RMS error limit of 0.02.

The new settling check exposed a braking dead band: subtracting a timestep's acceleration from the stopping-speed bound could strand the camera approximately 0.22% zoomed in. The bound now solves `distance = velocity * timestep + velocity² / (2 * acceleration)` using a numerically stable expression. The spring can converge to the actual full frame before the cached simulation ends.

The original planner created a seventh shot for the click at 50.504 seconds. The 50.8-second clip ended at approximately 1.611×, partway through its return. The planner now reserves 1.2 seconds for its final reveal and omits automatic tail shots that cannot fit their intentional hold. Long ongoing shots can release into this ending allowance. Explicit manual regions bypass the planner.

## Verification actually run

- 36 tests across motion normalization, planning, camera, zoom transforms, and the existing preview/export parity checks passed.
- Full 50.8-second production export through `VideoExporter`, `FrameRenderer`, cursor rendering, WebCodecs, and MP4 muxing passed. Six automatic regions were generated, including the merged copy-button shot with a pan.
- Idle-gap settling and the final camera pose were checked. Final pose: center `(0.5, 0.5)`, scale `1`.
- Largest sampled scale change at 30 fps on this take: approximately `0.11190`.
- The separate production export regression passed all three fixtures: rapid/edge clicks, an isolated late click, and an excerpt from this latest take. It compares decoded MP4 samples against captured compositor frames and checks renderer transforms against the shared camera.
- FFmpeg decoded the entire latest rendered MP4 without errors. The side-by-side transition and ending still were inspected.
- TypeScript check passed after the engine and audit changes.

Local evidence, excluded from release bundles:

- `target/current-autozoom-audit/balanced.mp4`: full latest-take audit export.
- `target/current-autozoom-audit/zoom-out-comparison.mp4`: aligned release, reference on the left and foOm on the right. Different content and backgrounds remain visible.
- `target/current-autozoom-audit/report.json`: generated segments and 60 Hz camera samples.
- `target/current-autozoom-audit/reference-motion.json`: measured reference scales and inlier counts.
- `target/current-autozoom-audit/ending.png`: full-frame ending.
- `target/autozoom-verification/report.json`: decoded-frame export checks.

## Still behind / needs eyes

The pull-back is closer to the supplied reference, but this is not a complete quality match. Several shots emphasize browser chrome or copy buttons and crop useful surrounding text. Region-of-interest context remains limited to the captured telemetry. The source take's frame pacing cannot be upgraded by camera interpolation. Scroll telemetry needs a fresh controlled recording to distinguish wheel, touchpad, keyboard, and scrollbar interactions. No Mac hardware capture test, matched Screen Studio workflow, or live preview recording was performed in this pass. Judge the linked comparison at normal playback speed, especially framing and the entry/exit balance.
