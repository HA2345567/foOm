# Desktop UI rebuild

## Current design — 2026-11-11

- The desktop uses the supplied primary, secondary, accent and neutral scales, semantic intents, typography, spacing, radii and shadows in `apps/desktop/ui-react/src/design-tokens.css`.
- Roboto is bundled locally with its SIL Open Font License; desktop typography does not require Google Fonts network requests.
- The desktop welcome dashboard was removed at the user's request. The default route opens recording controls directly. The recorder's Open editor action retains access to video import and saved projects; Settings stays available from the editor.
- The design applies to the recorder, capture picker, settings, editor, inspector, layout controls, timeline and dialogs. Project backgrounds and exported video styling remain independent of application chrome.
- `apps/web` is outside this change. Installer output stays in the Cargo bundle directory instead of copying to the website downloads directory.
- `scripts/verify-desktop-design.mjs` checks the recorder-first route, desktop sizes, local fonts, imported video playback, available inspector panels, export controls, settings sections and source picker. Screenshots and its JSON result are written to `target/desktop-design`.

### Current verification

- Desktop TypeScript check: passed.
- Desktop tests: 41 files, 345 tests passed with one worker. The removed dashboard's three tests were removed with the feature. An initial parallel run hit worker startup timeouts under memory pressure; the complete single-worker rerun passed.
- Production desktop UI build: passed. Existing bundle size and mixed static/dynamic import warnings remain.
- Windows optimized release and NSIS installer: built successfully at `target/release/foOm.exe` and `target/release/bundle/nsis/foOom_0.2.0_x64-setup.exe`. The existing `STATIC_VCRUNTIME` deprecation warning remains. The installer was not run as part of this UI change.
- ESLint for App and the changed timeline components: passed.
- Production browser verification: passed, zero unhandled page errors. The default route renders recording controls and contains no welcome dashboard; Open editor → Import video → playback works. Available inspector panels, Export, General/Keyboard Shortcuts/About settings and capture picker open. Recorder layouts fit 900, 1440 and 1920px viewports. Local Roboto loads, and the HUD document stays transparent.
- Hardware capture, actual video encoding, native installer installation/upgrade/uninstall and long recording performance are not established by this UI verification.

## Historical rebuild — 2026-11-03

The supplied reference and black/dark-gray preference replace the earlier green palette.

## Implemented

- Installed app launch opens the floating recording toolbar. Reopening the Windows shortcut activates the existing toolbar. Toolbar creation failures show the main window as a fallback.
- First-use Record remains enabled and opens source selection. Recording has a distinct red Stop state. Existing stop → saved session → editor handoff is retained.
- Editor has a compact header, centered document name, left icon rail and scrollable inspector, large right preview, and full-width resizable timeline.
- Explicit percentage panel sizes fix collapsed inspector widths with react-resizable-panels v4.
- Video textures load without autoplay; optional cursor assets no longer block preview initialization.
- Source-video timeline strip reflects actual duration and visible timeline range. Existing timeline scrubbing remains available.
- Home, settings, capture picker and recorder use neutral surfaces and controls. Wallpaper/media retain their own colors.

## Verification

- Desktop TypeScript check passes.
- Focused home/source/region/picker tests: 12 pass. Recorder hook tests: 8 pass.
- Rust formatting and git diff whitespace checks pass.
- Desktop UI production build passes; existing large-chunk warnings remain.
- `scripts/preview-desktop-ui.mjs` imports a generated three-second local clip, verifies an expanded inspector and loaded video/canvas, plays and pauses the clip, opens Export, and checks first-use Record is enabled. Browser run reports zero page errors.
- Actual rendered screenshots are in `target/ui-preview/studio-editor.png`, `studio-toolbar.png`, `studio-home.png`, and `studio-settings.png`.

## Remaining verification

Native Windows recording and installer runtime were not exercised in this UI pass. Existing installer downloads do not contain this redesign until repackaged. Export menu verification does not establish that encoding/export succeeds.

Primary environment: Windows desktop local SPA; no SEO requirement. Accessibility owner for this pass: Codex; target WCAG AA. Performance targets: p75 LCP ≤2500ms, INP ≤200ms, CLS ≤0.1; initial JS ≤200KB gzip plus ≤80KB per route; Lighthouse accessibility ≥95 and performance ≥90. These are targets, not measured results. Current production chunks exceed the JS budget (initial ~246KB gzip, editor ~349KB gzip); performance and accessibility certification remain outstanding.
