# Foom Studio — Platform Capability Matrix

Tracks real implemented support across operating systems and web fallback based on `nativeMacRecording.ts`, `nativeWindowsRecording.ts`, `apps/desktop/tauri-shell`, and `apps/desktop/ui-react/src/lib/exporter`.

| Capability | macOS (Tauri) | Windows (Tauri) | Linux (Tauri) | Web Browser |
|---|---|---|---|---|
| **Screen / Display Capture** | Supported (native adapter) | Supported (native adapter) | Partial (display media / portal) | Supported (`getDisplayMedia`) |
| **Window Capture** | Supported | Supported | Partial | Supported (`getDisplayMedia`) |
| **Region Capture** | Supported (`RegionPicker.tsx`) | Supported (`RegionPicker.tsx`) | Supported (`RegionPicker.tsx`) | Cropped display fallback |
| **System Audio Capture** | Supported (native/ScreenCaptureKit) | Supported (WASAPI loopback) | Partial (Pulse/PipeWire) | Tab/system audio when browser permits |
| **Microphone & Camera Capture** | Supported (`getUserMedia` + native perms) | Supported (`getUserMedia`) | Supported (`getUserMedia`) | Supported (`getUserMedia`) |
| **Cursor Telemetry Metadata** | Supported (`nativeMacRecording.ts`) | Supported (`nativeWindowsRecording.ts`) | Unavailable (baked-in cursor) | Unavailable |
| **Toolbar Capture Exclusion** | Supported (window flag) | Supported (window affinity) | Unsupported | Unsupported |
| **MP4 Hardware/WebCodecs Export** | Supported (`videoExporter.ts`) | Supported (`videoExporter.ts`) | Supported (`videoExporter.ts`) | Supported (WebCodecs browsers) |
| **GIF Export** | Supported (`gifExporter.ts`) | Supported (`gifExporter.ts`) | Supported (`gifExporter.ts`) | Supported (`gifExporter.ts`) |
| **Local Speech Transcription** | Supported (`transcription.worker.ts`) | Supported (`transcription.worker.ts`) | Supported (`transcription.worker.ts`) | Supported (WASM/WebGPU) |
| **Camera Background Segmentation** | Supported (`webcamCutout.ts`) | Supported (`webcamCutout.ts`) | Supported (`webcamCutout.ts`) | Supported (`@mediapipe/tasks-vision`) |
| **Global Recording Hotkeys** | Supported (`recording_shortcuts.rs`) | Supported (`recording_shortcuts.rs`) | Supported (`recording_shortcuts.rs`) | Local window shortcuts only |
