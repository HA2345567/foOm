import { createElement, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import VideoPlayback, { type VideoPlaybackRef } from "@/components/vedio-editor/VideoPlayback";
import type { ZoomRegion } from "@/components/vedio-editor/types";
import { FrameRenderer } from "./frameRenderer";
import "@/styles.css";

async function waitFor(condition: () => boolean, label: string) {
  const deadline = performance.now() + 15000;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error(`Timed out: ${label}`);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}

it.runIf(import.meta.env.VITE_TEST_CURRENT_AUTOZOOM === "1")("matches actual preview and export camera after forward and backward seeks", async () => {
  const host = document.createElement("div");
  host.style.cssText = "width:854px;height:480px;position:relative";
  document.body.append(host);
  const root = createRoot(host);
  const ref = createRef<VideoPlaybackRef>();
  const errors: string[] = [];
  const regions: ZoomRegion[] = [{ id: "shot", startMs: 1000, endMs: 4500, depth: 3,
    customScale: 1.8, focus: { cx: .3, cy: .4 }, source: "auto", focusMode: "manual",
    followCursor: false, motionReason: "click", motionPans: [{ offsetMs: 1800, cx: .5, cy: .5 }],
  }];
  root.render(createElement(VideoPlayback, {
    ref, videoPath: "/__autozoom-current.mp4", webcamLayoutPreset: "picture-in-picture",
    onDurationChange: () => {}, onTimeUpdate: () => {}, onPlayStateChange: () => {},
    onError: (error: string) => errors.push(error), currentTime: 0, isPlaying: false,
    wallpaper: "#202020", zoomRegions: regions, selectedZoomId: null,
    onSelectZoom: () => {}, onZoomFocusChange: () => {}, aspectRatio: "16:9",
    padding: 24, borderRadius: 0, showBlur: false, showShadow: false,
    showCursor: false, cropRegion: { x: 0, y: 0, width: 1, height: 1 },
  }));
  let renderer: FrameRenderer | undefined;
  try {
    await waitFor(() => Boolean(ref.current?.app && ref.current.app.screen.width > 100 && ref.current.app.screen.height > 100 && ref.current.videoContainer && ref.current.video && ref.current.video.readyState >= 2), "preview video initialization");
    const preview = ref.current!;
    const video = preview.video!;
    const app = preview.app!;
    const camera = preview.videoContainer!.parent!;
    renderer = new FrameRenderer({ width: app.screen.width, height: app.screen.height,
      videoWidth: video.videoWidth, videoHeight: video.videoHeight, wallpaper: "#202020",
      zoomRegions: regions, padding: 24, borderRadius: 0, showBlur: false,
      showShadow: false, shadowIntensity: 0, cropRegion: { x: 0, y: 0, width: 1, height: 1 },
      cursorScale: 0, platform: "win32",
    });
    await renderer.initialize();
    const samples: Record<number, { scale: number; x: number; y: number }> = {};
    for (const timeMs of [500, 1150, 1800, 2800, 3200, 4500, 4750, 6000, 1800]) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Preview seek timeout")), 10000);
        video.addEventListener("seeked", () => { clearTimeout(timer); resolve(); }, { once: true });
        video.currentTime = timeMs / 1000;
      });
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const frame = new VideoFrame(video, { timestamp: timeMs * 1000 });
      try { await renderer.renderFrame(frame, timeMs * 1000); } finally { frame.close(); }
      const exported = (renderer as unknown as { cameraContainer: { scale: { x: number }; x: number; y: number } }).cameraContainer;
      expect(camera.scale.x, `scale at ${timeMs}`).toBeCloseTo(exported.scale.x, 5);
      expect(camera.x, `x at ${timeMs}`).toBeCloseTo(exported.x, 3);
      expect(camera.y, `y at ${timeMs}`).toBeCloseTo(exported.y, 3);
      const sample = { scale: camera.scale.x, x: camera.x, y: camera.y };
      if (samples[timeMs]) expect(sample).toEqual(samples[timeMs]);
      samples[timeMs] = sample;
    }
    expect(errors).toEqual([]);
  } finally {
    renderer?.destroy();
    root.unmount();
    host.remove();
  }
}, 120000);
