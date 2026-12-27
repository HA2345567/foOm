import { expect, it } from "vitest";
import { commands } from "vitest/browser";
import { normalizeCaptureEvents } from "@/lib/motion/captureEvents";
import { MOTION_PRESETS } from "@/lib/motion/config";
import { planZooms } from "@/lib/motion/planner";
import { samplePlannedCamera } from "@/lib/motion/camera";
import type { ZoomRegion } from "@/components/vedio-editor/types";
import type { CursorRecordingSample } from "@/native/contracts";
import { VideoExporter } from "./videoExporter";

it.runIf(import.meta.env.VITE_TEST_CURRENT_AUTOZOOM === "1")("renders the latest take using the editor's event planner and shared camera", async () => {
  const response = await fetch("/__autozoom-current.json");
  expect(response.ok).toBe(true);
  const document = await response.json();
  const events = normalizeCaptureEvents(document.events, {
    x: document.captureX, y: document.captureY, width: document.width,
    height: document.height, durationMs: document.duration,
  });
  const segments = planZooms(events, document.duration, MOTION_PRESETS.balanced);
  const regions: ZoomRegion[] = segments.map((segment, index) => ({
    id: `comparison-${index}`, startMs: segment.startMs, endMs: segment.endMs,
    anchorTimeMs: segment.actionMs, generatedActionMs: segment.actionMs,
    customScale: segment.scale, depth: 3, source: "auto", focusMode: "manual",
    followCursor: false, focus: { cx: segment.focus.x, cy: segment.focus.y },
    motionReason: segment.reason, motionPans: segment.pans,
  }));
  const cursorSamples: CursorRecordingSample[] = document.events
    .filter((event: { type: string }) => ["move", "click_down", "click_up"].includes(event.type))
    .map((event: { type: string; t: number; x: number; y: number; cursorType?: CursorRecordingSample["cursorType"] }) => ({
      timeMs: event.t, cx: (event.x - document.captureX) / document.width,
      cy: (event.y - document.captureY) / document.height, cursorType: event.cursorType,
      visible: true, interactionType: event.type === "click_down" ? "click" : event.type === "click_up" ? "mouseup" : "move",
    }));
  expect(regions.length).toBeGreaterThan(0);
  const samples = Array.from({ length: Math.ceil(document.duration / (1000 / 60)) }, (_, index) => {
    const timeMs = index * 1000 / 60;
    const pose = samplePlannedCamera(regions, timeMs)!;
    expect(pose.scale).toBeGreaterThanOrEqual(1);
    expect(pose.cx).toBeGreaterThanOrEqual(0.5 / pose.scale - 1e-8);
    expect(pose.cy).toBeLessThanOrEqual(1 - 0.5 / pose.scale + 1e-8);
    return { timeMs, ...pose };
  });
  for (const segment of segments) {
    // Idle gaps must finish returning to the full frame.
    const next = segments.find(candidate => candidate.startMs >= segment.endMs);
    const checkTime = segment.endMs + 1800;
    if (checkTime < document.duration && (!next || next.startMs > checkTime)) {
      expect(samplePlannedCamera(regions, checkTime)!.scale).toBeCloseTo(1, 3);
    }
  }
  expect(samples.at(-1)!.scale).toBeCloseTo(1, 2);
  expect(samples.at(-1)!.cx).toBeCloseTo(0.5, 2);
  expect(samples.at(-1)!.cy).toBeCloseTo(0.5, 2);
  const result = await new VideoExporter({
    videoUrl: "/__autozoom-current.mp4", width: 854, height: 480,
    frameRate: 30, bitrate: 4_000_000, wallpaper: "#202020",
    zoomRegions: regions, padding: 24, borderRadius: 12, showShadow: false,
    shadowIntensity: 0, showBlur: false, cropRegion: { x: 0, y: 0, width: 1, height: 1 },
    cursorTelemetry: cursorSamples.map(sample => ({ ...sample, cursorType: sample.cursorType ?? undefined })),
    cursorRecordingData: { version: 1, provider: "none", samples: cursorSamples, assets: [] },
    cursorScale: 1,
  }).export();
  expect(result.success, result.error).toBe(true);
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(result.blob!);
  });
  const root = "../../../target/current-autozoom-audit";
  await commands.writeFile(`${root}/balanced.mp4`, data, "base64");
  await commands.writeFile(`${root}/report.json`, JSON.stringify({
    project: document.id, durationMs: document.duration, savedEditor: document.editor,
    eventCount: events.length, segments, samples,
  }, null, 2));
}, 300_000);
