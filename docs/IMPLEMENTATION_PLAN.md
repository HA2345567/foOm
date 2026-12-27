# Foom Studio — Prioritized Implementation Plan

## Phase 0 — Audit & Baseline (Completed)
- Audited `tauri-shell`, `rust-core`, `ui-react/src/lib`, `LaunchWindow.tsx`, `VideoEditor.tsx`, `SettingsPanel.tsx`, and `TimelineEditor.tsx`.
- Created [FEATURE_AUDIT.md](file:///d:/Documents/foOm/docs/FEATURE_AUDIT.md) and [PLATFORM_SUPPORT.md](file:///d:/Documents/foOm/docs/PLATFORM_SUPPORT.md).
- Baseline verified: `foom typecheck` (exit 0), `foom-web build` (exit 0), `foom test` (42/42 files, 363/363 tests passing).

## Phase 1 — Editor & Recording Foundation (Completed / Active)
- [x] Quiet Luxury monochromatic design system (`design-tokens.css`, `editor-studio.css`).
- [x] Screen Studio layout (`Canvas Left 76% | Tool Rail 42px | Inspector Right 24%` + full-width bottom timeline).
- [x] Premium floating recorder toolbar (`CaptureModeSelector`, `RecordButton`, `RecordingSettingsPopover`, `ToolbarSeparator`).
- [x] Persistent background selection & custom uploaded images with lazy async-decoded 5-column grid.
- [x] **Done (P1)**: Debounced autosave & crash-recovery snapshot helpers in `projectPersistence.ts` + `VideoEditor.tsx`.
- [ ] **Next (P1)**: Direct `Region` trigger from `CaptureModeSelector` into `RegionPicker.tsx`.

## Phase 2 — Audio, Captions & Transcript Editing (Active)
- [ ] Wire audio fade-in / fade-out envelopes into `AudioContext` preview and `audioEncoder.ts`.
- [x] **Done (P1)**: Add WebVTT (`captionsToVtt`) export & `detectFillerCaptions` in `captionExport.ts` with unit tests.
- [ ] Add transcript range selection → non-destructive trim/cut generation UI.

## Phase 3 — Advanced Composition & Loupe (P2)
- [ ] Localized Glass Loupe region (`LoupeRegion`) in `frameRenderer.ts` and `VideoPlayback.tsx`.
- [ ] Pixelation and solid-color privacy mask variants in `blurEffects.ts`.
- [ ] WebM export option in `ExportDialog.tsx` backed by `webm-muxer`.

## Phase 4 — Applied AI & MCP Integration (P2–P3)
- [ ] Filler-word suggestion pass in `localTranscription.ts`.
- [ ] Opt-in local-only MCP server in `tauri-shell/src-tauri` reusing validated editor commands.
