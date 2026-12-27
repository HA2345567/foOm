# Layout workspace update

Requested changes: repair the four framed presets, replace Camera cutout with Split screen,
and use the supplied dark-grey editor reference.

## Implementation

- Eight available choices: screen/camera left-right in either order; camera/screen top-bottom
  in either order; Camera overlay; Split screen; Screen only; Full camera.
- Larger thumbnails, complete labels, keyboard selection and a visible selected state.
- Dark-grey editor surfaces, a larger preset rail, and Camera / Screen controls below preview.
- Controls update the same editor history and project settings used by export; reset is scoped
  to the selected Camera or Screen controls.
- Framed screen panels fit both dimensions without stretching or accidental cropping.
- Split screen starts at a seamless 70/30 division, with zero external padding. The camera
  panel proportion is adjustable. Screen fill intentionally crops its source to the panel.
- Stacked camera frames preserve their source aspect ratio instead of cropping faces or stretching a black banner across the canvas.
- Screen zoom is centered and clipped within its own panel; camera panels and gaps remain fixed.
- Full camera uses the whole canvas, including when the project has asymmetric screen padding.
- Legacy cutout projects migrate to Split screen. New cutout selection is removed.

## Verification artifacts

`target/layout-verification/` contains editor screenshots, normal/zoom compositor frames,
`split-screen-export.mp4`, and the browser interaction report. They are ignored local artifacts.
The source recording was not overwritten. Temporary verification media uses the
`__autozoom-layout-` prefix and is excluded by the production bundle guard.

## Reproduce

1. Run `scripts/prepare-layout-verification.ps1 -RecordingPath C:/path/take.mp4 -StartSeconds 0`.
   Supply `-WebcamPath` if the adjacent recording JSON does not contain it.
2. Start the desktop UI development server with `bun run dev:desktop`.
3. Run `node scripts/verify-layout-workspace.mjs`. Set `FOOM_TEST_BASE_URL` for a different server.
4. From the desktop UI directory, set `VITE_TEST_LAYOUT_EXPORT=1` and run
   `bun x vitest run --config vitest.browser.config.ts src/lib/exporter/cameraLayouts.browser.test.ts --browser.headless`.
5. Remove the two temporary public media fixtures when finished.

This checks actual editor interactions and production rendering. The loaded source's resolution,
lighting and frame pacing remain properties of the captured media; the layout change does not
reconstruct missing frames or recover cropped source pixels.

## Results

- Full desktop unit suite: 348 passed across 42 files.
- Camera composition browser suite: six checks passed, including a real encoded split-screen clip.
- Running-editor interactions verified in Chromium at 1440x960 and 1100x768.
- All eight built-in choices are reachable; Camera cutout is not offered.
- Preset selection, camera size, shape, mirroring, reset, screen spacing and backdrop controls verified.
- Snapshot artifacts were visually reviewed. A further editor check includes the screen-corner control.
- Separate camera-panel shape and position are fixed by their layout; unavailable controls are disabled.
  Screen corners are disabled for the seamless split, and screen controls are unavailable for Full camera.

The parallel validation attempt hit machine-load timeouts. Isolated runs are used for the reported
results. Installer packaging follows final verification; the earlier pre-layout build was cancelled
so it could not be mistaken for this update.
