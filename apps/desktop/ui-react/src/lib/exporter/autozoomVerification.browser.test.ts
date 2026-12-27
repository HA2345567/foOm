import { expect, it, vi } from "vitest";
import { commands } from "vitest/browser";
import type { CursorTelemetryPoint, ZoomRegion } from "@/components/vedio-editor/types";
import { MOTION_PRESETS } from "@/lib/motion/config";
import { planZooms } from "@/lib/motion/planner";
import { samplePlannedCamera } from "@/lib/motion/camera";
import { FrameRenderer } from "./frameRenderer";
import { VideoExporter } from "./videoExporter";

const root = "../../../target/autozoom-verification";

async function base64(blob: Blob) {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(blob);
  });
}

it.runIf(import.meta.env.VITE_TEST_AUTOZOOM_EXPORT === "1")("exports real recording and edge cases, then checks decoded frames against rendered composition", async () => {
  const manifest = await fetch("/__autozoom-real.json");
  expect(manifest.ok).toBe(true);
  const realClicks: CursorTelemetryPoint[] = (await manifest.json()).clicks;
  expect(realClicks.length).toBeGreaterThan(0);
  const cases: { name: string; url: string; clicks: CursorTelemetryPoint[] }[] = [
    { name: "edge-cases", url: "/__autozoom-fixture.mp4", clicks: [
      { timeMs: 2000, cx: 0.3, cy: 0.4, interactionType: "click" },
      { timeMs: 2240, cx: 0.7, cy: 0.5, interactionType: "click" },
      { timeMs: 5000, cx: 0.5, cy: 0.96, interactionType: "click" },
      { timeMs: 7800, cx: 0.7, cy: 0.5, interactionType: "click" },
    ] },
    { name: "late-click", url: "/__autozoom-fixture.mp4", clicks: [
      { timeMs: 7800, cx: 0.7, cy: 0.5, interactionType: "click" },
    ] },
    { name: "real-recording", url: "/__autozoom-real.mp4", clicks: realClicks },
  ];
  const reports: unknown[] = [];
  const selectedCases = import.meta.env.VITE_TEST_AUTOZOOM_REAL_ONLY === "1"
    ? cases.filter((fixture) => fixture.name === "real-recording")
    : cases;
  for (const fixture of selectedCases) {
    const suggestions = planZooms(fixture.clicks.map(click => ({
      type: "click", timeMs: click.timeMs, x: click.cx, y: click.cy,
    })), 8000, MOTION_PRESETS.balanced);
    if (fixture.name === "late-click") expect(suggestions).toHaveLength(0);
    else expect(suggestions.length).toBeGreaterThan(0);
    const regions: ZoomRegion[] = suggestions.map((segment, index) => ({
      id: `auto-${index}`, startMs: segment.startMs, endMs: segment.endMs,
      focus: { cx: segment.focus.x, cy: segment.focus.y }, depth: 3,
      customScale: segment.scale, source: "auto", focusMode: "manual", motionReason: segment.reason,
      motionPans: segment.pans,
    }));
    const references: { time: number; pixels: Uint8ClampedArray; png: string }[] = [];
    const transforms: { time: number; scale: number; x: number; y: number }[] = [];
    const sampleTimes = [1000, 2000, 2267, 5000, 6500, 7800];
    const render = FrameRenderer.prototype.renderFrame;
    const spy = vi.spyOn(FrameRenderer.prototype, "renderFrame").mockImplementation(async function(this: FrameRenderer, ...args) {
      await render.apply(this, args);
      const time = args[1] / 1000;
      const camera = (this as unknown as { cameraContainer: { scale: { x: number }; x: number; y: number } }).cameraContainer;
      transforms.push({ time, scale: camera.scale.x, x: camera.x, y: camera.y });
      if (sampleTimes.some(t => Math.abs(time - t) < 17) && !references.some(r => Math.abs(r.time - time) < 17)) {
        const canvas = this.getCanvas();
        references.push({ time, pixels: canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data, png: canvas.toDataURL("image/png").split(",")[1] });
      }
    });
    let blob: Blob;
    try {
      const result = await new VideoExporter({ videoUrl: fixture.url, width: 640, height: 360, frameRate: 30, bitrate: 5_000_000,
        // Keep the all-wide late-click case on the compositor path too.
        wallpaper: "#202020", zoomRegions: regions, padding: fixture.name === "late-click" ? 1 : 0, borderRadius: 0, showShadow: false, shadowIntensity: 0,
        showBlur: false, cropRegion: { x: 0, y: 0, width: 1, height: 1 }, cursorTelemetry: fixture.clicks, cursorScale: 0,
      }).export();
      expect(result.success, result.error).toBe(true);
      blob = result.blob!;
    } finally { spy.mockRestore(); }
    await commands.writeFile(`${root}/${fixture.name}.mp4`, await base64(blob!), "base64");
    expect(transforms.length).toBeGreaterThanOrEqual(239);
    for (const frame of transforms) {
      expect(frame.scale, `camera scale at ${frame.time} ms`).toBeCloseTo(samplePlannedCamera(regions, frame.time)?.scale ?? 1, 5);
    }
    const maxScaleStep = Math.max(...transforms.slice(1).map((t, i) => Math.abs(t.scale - transforms[i].scale)));
    expect(maxScaleStep).toBeLessThan(0.12);
    const clickFrames = fixture.clicks.filter(click => suggestions.some(segment => segment.actionMs === click.timeMs)).map(click => {
      const frame = transforms.find(t => t.time >= click.timeMs - 0.01)!;
      const targetX = click.cx * 640 * frame.scale + frame.x;
      const targetY = click.cy * 360 * frame.scale + frame.y;
      expect(targetX).toBeGreaterThanOrEqual(0); expect(targetX).toBeLessThanOrEqual(640);
      expect(targetY).toBeGreaterThanOrEqual(0); expect(targetY).toBeLessThanOrEqual(360);
      return { clickTimeMs: click.timeMs, frame, targetX, targetY };
    });
    if (fixture.name === "late-click") {
      expect(transforms.find(t => Math.abs(t.time - 6500) < 17)!.scale).toBeCloseTo(1, 2);
      expect(transforms.find(t => Math.abs(t.time - 7800) < 17)!.scale).toBeCloseTo(1, 5);
    }
    if (fixture.name === "real-recording" && realClicks.length === 1 && realClicks[0].timeMs < 2000) {
      expect(transforms.find(t => Math.abs(t.time - 2000) < 17)!.scale).toBeGreaterThan(1.5);
      expect(transforms.find(t => Math.abs(t.time - 7800) < 17)!.scale).toBeCloseTo(1, 2);
    }
    const video = document.createElement("video");
    const url = URL.createObjectURL(blob!);
    video.muted = true;
    try {
      await new Promise<void>((resolve, reject) => { video.onloadeddata = () => resolve(); video.onerror = () => reject(video.error); video.src = url; video.load(); });
      expect(video.videoWidth).toBe(640); expect(video.videoHeight).toBe(360);
      expect(Math.abs(video.duration - 8)).toBeLessThan(0.08);
      await video.play(); video.pause();
      const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 360;
      const ctx = canvas.getContext("2d")!;
      const differences: { timeMs: number; meanAbsoluteError: number }[] = [];
      for (const reference of references) {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("Decoded frame seek timeout")), 10000);
          const waitForTarget: VideoFrameRequestCallback = (_now, metadata) => {
            if (Math.abs(metadata.mediaTime - reference.time / 1000) < 0.04) {
              clearTimeout(timer); resolve();
            } else {
              video.requestVideoFrameCallback(waitForTarget);
            }
          };
          video.requestVideoFrameCallback(waitForTarget);
          video.currentTime = reference.time / 1000 + 0.001;
        });
        ctx.drawImage(video, 0, 0);
        const actual = ctx.getImageData(0, 0, 640, 360).data;
        let error = 0;
        for (let i = 0; i < actual.length; i += 4) for (let c = 0; c < 3; c++) error += Math.abs(actual[i+c] - reference.pixels[i+c]);
        const meanAbsoluteError = error / (640 * 360 * 3);
        differences.push({ timeMs: reference.time, meanAbsoluteError });
        await commands.writeFile(`${root}/${fixture.name}-${Math.round(reference.time)}.png`, canvas.toDataURL("image/png").split(",")[1], "base64");
        await commands.writeFile(`${root}/${fixture.name}-${Math.round(reference.time)}-reference.png`, reference.png, "base64");
        await commands.writeFile(`${root}/frame-check.json`, JSON.stringify({ fixture: fixture.name, differences }, null, 2));
        expect(meanAbsoluteError).toBeLessThan(5);
      }
      reports.push({ name: fixture.name, bytes: blob!.size, duration: video.duration, suggestions, maxScaleStep, clickFrames, differences });
    } finally { video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); }
    await commands.writeFile(`${root}/report.json`, JSON.stringify(reports, null, 2));
  }
}, 300_000);
