import { expect, it, vi } from "vitest";
import { commands } from "vitest/browser";
import { buildAutoZoomSuggestions } from "@/components/vedio-editor/timeline/zoomSuggestionUtils";
import type { CursorTelemetryPoint, ZoomRegion } from "@/components/vedio-editor/types";
import { VideoExporter } from "./videoExporter";
import { FrameRenderer } from "./frameRenderer";
import { StreamingVideoDecoder } from "./streamingDecoder";

async function encoded(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(blob);
  });
}

it.runIf(import.meta.env.VITE_TEST_LATEST_RECORDING === "1")("audits a real recorded excerpt through autozoom, webcam composition and MP4 encoding", async () => {
  const response = await fetch("/__autozoom-audit-latest.json");
  expect(response.ok).toBe(true);
  const manifest = await response.json();
  const clicks: CursorTelemetryPoint[] = manifest.clicks;
  expect(clicks.length).toBeGreaterThan(0);
  const regions: ZoomRegion[] = buildAutoZoomSuggestions({
    cursorTelemetry: clicks, totalMs: 8000, existingRegions: [], defaultDurationMs: 4000,
  }).map((suggestion, index) => ({
    id: `audit-${index}`, startMs: suggestion.span.start, endMs: suggestion.span.end,
    anchorTimeMs: suggestion.anchorTimeMs, focus: suggestion.focus, depth: 3,
    customScale: 1.8, source: "auto", focusMode: "auto", followCursor: false,
  }));
  const transforms: { timeMs: number; scale: number; x: number; y: number }[] = [];
  const references: { timeMs: number; pixels: Uint8ClampedArray }[] = [];
  let webcamFrames = 0;
  const original = FrameRenderer.prototype.renderFrame;
  const spy = vi.spyOn(FrameRenderer.prototype, "renderFrame").mockImplementation(async function(this: FrameRenderer, ...args) {
    await original.apply(this, args);
    if (args[2]) webcamFrames++;
    const timeMs = args[1] / 1000;
    const camera = (this as unknown as { cameraContainer: { scale: { x: number }; x: number; y: number } }).cameraContainer;
    transforms.push({ timeMs, scale: camera.scale.x, x: camera.x, y: camera.y });
    if ([1000, 4341, 6500, 7500].some(time => Math.abs(timeMs - time) < 35) &&
        !references.some(frame => Math.abs(frame.timeMs - timeMs) < 70)) {
      const canvas = this.getCanvas();
      references.push({ timeMs, pixels: canvas.getContext("2d")!.getImageData(0, 0, 640, 360).data });
    }
  });
  let blob: Blob;
  try {
    const result = await new VideoExporter({
      videoUrl: "/__autozoom-audit-screen.mp4", webcamVideoUrl: "/__autozoom-audit-webcam.mp4",
      width: 640, height: 360, frameRate: 30, bitrate: 4000000,
      wallpaper: "#202020", zoomRegions: regions, showShadow: false, shadowIntensity: 0,
      showBlur: false, padding: 24, borderRadius: 12,
      cropRegion: { x: 0, y: 0, width: 1, height: 1 }, cursorScale: 0,
      webcamLayoutPreset: "picture-in-picture", webcamMaskShape: "rectangle",
      webcamSizePreset: 25, webcamMirrored: false, webcamReactiveZoom: true,
      cursorTelemetry: clicks,
    }).export();
    expect(result.success, result.error).toBe(true);
    blob = result.blob!;
  } finally { spy.mockRestore(); }
  const destination = "../../../target/latest-recording-audit";
  await commands.writeFile(`${destination}/edited-excerpt.mp4`, await encoded(blob!), "base64");
  expect(webcamFrames).toBeGreaterThan(0);
  expect(transforms.length).toBeGreaterThanOrEqual(239);
  const maxScaleStep = Math.max(...transforms.slice(1).map((frame, index) => Math.abs(frame.scale - transforms[index].scale)));
  expect(maxScaleStep).toBeLessThan(0.06);
  expect(Math.max(...transforms.map(frame => frame.scale))).toBeGreaterThan(1.5);
  const video = document.createElement("video"); video.muted = true;
  const url = URL.createObjectURL(blob!);
  const differences: { timeMs: number; meanAbsoluteError: number }[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve(); video.onerror = () => reject(video.error);
      video.src = url; video.load();
    });
    expect(Math.abs(video.duration - 8)).toBeLessThan(0.1);
    await video.play(); video.pause();
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 360;
    const context = canvas.getContext("2d")!;
    for (const reference of references) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Decoded audit frame timed out")), 15000);
        video.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
        video.currentTime = reference.timeMs / 1000 + 0.001;
      });
      context.drawImage(video, 0, 0);
      const pixels = context.getImageData(0, 0, 640, 360).data;
      let error = 0;
      for (let i = 0; i < pixels.length; i += 4) for (let channel = 0; channel < 3; channel++) error += Math.abs(pixels[i + channel] - reference.pixels[i + channel]);
      const meanAbsoluteError = error / (640 * 360 * 3);
      differences.push({ timeMs: reference.timeMs, meanAbsoluteError });
      await commands.writeFile(`${destination}/edited-${Math.round(reference.timeMs)}.png`, canvas.toDataURL("image/png").split(",")[1], "base64");
      expect(meanAbsoluteError).toBeLessThan(5);
    }
  } finally { video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); }
  await commands.writeFile(`${destination}/export-report.json`, JSON.stringify({ manifest, regions, webcamFrames,
    maxScaleStep, clickFrames: clicks.map(click => transforms.find(frame => frame.timeMs >= click.timeMs)), differences,
  }, null, 2));
}, 300000);

it.runIf(import.meta.env.VITE_TEST_LATEST_RECORDING === "1")("loads and decodes the raw webcam sidecar without transcoding it", async () => {
  const decoder = new StreamingVideoDecoder();
  let frames = 0;
  try {
    const metadata = await decoder.loadMetadata("/__autozoom-audit-original-webcam.webm");
    expect(metadata.width).toBe(640);
    expect(metadata.height).toBe(480);
    expect(metadata.duration).toBeGreaterThan(82.5);
    expect(metadata.duration).toBeLessThan(84);
    await decoder.decodeAll(30, undefined, undefined, async frame => {
      frame.close(); frames++;
      if (frames >= 10) decoder.cancel();
    });
    expect(frames).toBeGreaterThanOrEqual(10);
    await commands.writeFile("../../../target/latest-recording-audit/raw-webcam-decoder.json", JSON.stringify({ metadata, frames }, null, 2));
  } finally { decoder.destroy(); }
}, 180000);
