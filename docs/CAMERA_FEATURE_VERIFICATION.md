# Camera editing verification

The reference reviewed was Screen Studio's official camera section at
https://screen.studio/. It describes fullscreen camera, split screen, camera
overlay, screen only, cutout, automatic layout transitions, silence hiding, and
face tracking. This document records implementation evidence for foOm and does
not certify visual parity with Screen Studio.

## Editor changes

- Named sidebar tools replace an icon-only navigation rail.
- Camera composition has visual preset cards. The five primary compositions
  appear first, and an existing legacy composition remains selectable when loaded.
- Reusable section, range, and toggle components group framing and appearance.
- Shape and corner-position controls use visual examples with accessible labels.
- Layout switches remain editable timeline regions. Preview and export already
  share the composition resolver and transition geometry.
- Brightness, contrast, and saturation now participate in undo, save, recovery,
  reopen, preview, MP4, and GIF configuration.
- Silence hiding analyzes recorded audio and creates screen-only camera regions.
  It preserves existing layout regions, and turning it off removes only generated
  regions. Recordings with mixed system sound use that mixed audio for detection.
  This is not speaker-specific voice activity detection.
- Face analysis runs locally in a classic worker using bundled MediaPipe runtime,
  WASM, and BlazeFace short-range model files. No camera frames are uploaded.
- Face centers are sampled at four frames per second with a dead zone and limited
  movement. Saved samples drive deterministic interpolation when seeking and
  cropping in preview, MP4, and GIF. The face analysis can be cancelled.
- Face framing adjusts the crop of cover-mode camera layouts. A contain-mode
  camera already shows the full source, so it has no crop to move.
- Camera layout segments expose editable start/end times in the sidebar. Manual
  timing edits preserve segment IDs and promote generated silence changes to
  manual changes. New segments at the end of a recording are clamped to its length.
- Manual Save now includes camera layout regions, which were previously missing
  from that save payload even though recovery snapshots contained them.

## Evidence collected

- Five focused test files passed 51 tests covering camera controls, layout picker,
  composition math, deterministic face path/crop behavior, and existing project
  persistence. Additional control/persistence regression cases were added afterward.
- A real two-second local webcam excerpt passed browser analysis with the bundled
  face model. The first module-worker attempt failed with `ModuleFactory not set`.
  Moving the MediaPipe runtime into a classic worker fixed this failure.
- A browser renderer test passed with a two-color camera source. Samples at
  opposite edges selected the expected exported pixels, including backward seeking.
- Earlier desktop typecheck passed after the feature wiring.
- Final controls/persistence regression run passed 31 tests, including appearance
  and face-path round trips, automatic feature callbacks, and layout timing edits.
- Real webcam analysis passed both the MP4 excerpt and a streamed Matroska/WebM
  excerpt with missing duration metadata. The latter uses the recording clock.
- Final desktop typecheck passed. Design QA source scan of the reusable controls
  and camera panel reported no findings.
- Final production UI build passed and included the classic camera worker, vision
  runtime, local WASM, and face model. Existing large-chunk and mixed static/dynamic
  import warnings remain.

## Remaining acceptance scope

Native macOS recording and UI runtime acceptance requires a Mac. This workspace
has no connected Mac. Windows native visual acceptance of the latest sidebar,
long webcam recordings, multiple faces, low light, and camera cutout edge quality
still require broader real footage coverage. A full matched Screen Studio/foOm
export comparison has not been performed.

The face-model asset source is
https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite.
The runtime is copied from the installed `@mediapipe/tasks-vision` package, which
declares Apache-2.0 licensing. Runtime and model files are bundled under desktop
UI public assets so analysis does not require a first-use download.
