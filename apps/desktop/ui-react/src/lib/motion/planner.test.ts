import { expect, it } from "vitest";
import { CAMERA_TUNING, MOTION_PRESETS } from "./config";
import { planZooms } from "./planner";

it("ignores cursor shaking, merges nearby clicks, and leaves after a large scroll", () => {
  const segments = planZooms([
    { type: "move", timeMs: 0, x: 0.1, y: 0.1 },
    { type: "move", timeMs: 200, x: 0.8, y: 0.8 },
    { type: "click", timeMs: 1000, x: 0.4, y: 0.4 },
    { type: "click", timeMs: 1800, x: 0.41, y: 0.4 },
    { type: "scroll", timeMs: 3200, x: 0.41, y: 0.4, delta: -480 },
  ], 5000, MOTION_PRESETS.balanced);
  expect(segments).toEqual([{ startMs: Math.max(0, 1000 - MOTION_PRESETS.balanced.leadMs - CAMERA_TUNING.springRunwayMs), endMs: 3200 - CAMERA_TUNING.revealRunwayMs, actionMs: 1000, scale: MOTION_PRESETS.balanced.scale, focus: { x: 0.4, y: 0.4 }, reason: "click" }]);
});

it("does not invent a typing target before a position is known", () => {
  expect(planZooms([{ type: "typing", timeMs: 1000 }], 3000, MOTION_PRESETS.calm)).toEqual([]);
});

it("frames a typing burst at the last observed pointer target when focus predates recording", () => {
  const segments = planZooms([
    { type: "move", timeMs: 500, x: 0.62, y: 0.44 },
    { type: "typing", timeMs: 1000 },
    { type: "typing", timeMs: 1800 },
  ], 6000, MOTION_PRESETS.calm);
  expect(segments).toHaveLength(1);
  expect(segments[0]).toMatchObject({
    startMs: Math.max(0, 1000 - MOTION_PRESETS.calm.leadMs - CAMERA_TUNING.springRunwayMs),
    endMs: 3800,
    actionMs: 1000,
    scale: MOTION_PRESETS.calm.scale,
    focus: { x: 0.62, y: 0.44 },
    reason: "typing",
  });
});

it("stays wide for distant clicks too close together to fit an intentional hold", () => {
  const segments = planZooms([
    { type: "click", timeMs: 1000, x: 0.9, y: 0.8 },
    { type: "click", timeMs: 1900, x: 0.1, y: 0.8 },
  ], 5000, MOTION_PRESETS.balanced);
  expect(segments).toHaveLength(0);
});

it("keeps the last interaction framed during typing when the pointer moves aside", () => {
  const segments = planZooms([
    { type: "click", timeMs: 1000, x: 0.4, y: 0.45 },
    { type: "move", timeMs: 1600, x: 0.9, y: 0.9 },
    { type: "typing", timeMs: 2200 },
    { type: "typing", timeMs: 3200 },
  ], 6000, MOTION_PRESETS.balanced);
  expect(segments).toHaveLength(1);
  expect(segments[0]).toMatchObject({ endMs: 4700, reason: "typing", focus: { x: 0.4, y: 0.45 } });
});

it("pans toward a nearby deliberate action without reacting to small movement", () => {
  const segments = planZooms([
    { type: "click", timeMs: 1000, x: 0.4, y: 0.45 },
    { type: "move", timeMs: 1300, x: 0.43, y: 0.45 },
    { type: "click", timeMs: 1900, x: 0.56, y: 0.45 },
  ], 5000, MOTION_PRESETS.balanced);
  expect(segments).toHaveLength(1);
  expect(segments[0].pans).toEqual([{ offsetMs: 1000 - segments[0].startMs, cx: 0.56, cy: 0.45 }]);
});

it("widens a drag shot and prevents a window switch from inheriting its zoom", () => {
  const segments = planZooms([
    { type: "click", timeMs: 1700, x: 0.18, y: 0.3, button: "left" },
    { type: "move", timeMs: 1900, x: 0.4, y: 0.31 },
    { type: "release", timeMs: 2200, x: 0.84, y: 0.32, button: "left" },
    { type: "window-switch", timeMs: 4300 },
    { type: "click", timeMs: 4400, x: 0.5, y: 0.5 },
  ], 6000, MOTION_PRESETS.balanced);
  expect(segments).toHaveLength(1);
  expect(segments[0]).toMatchObject({ reason: "drag", endMs: 3650 });
  expect(segments[0].scale).toBeLessThan(MOTION_PRESETS.balanced.scale);
});

it.each(["window-switch", "scroll"] as const)("stays wide when a %s immediately follows a click", type => {
  expect(planZooms([
    { type: "click", timeMs: 2000, x: .3, y: .4 },
    ...(type === "scroll" ? [{ type, timeMs: 2300, x: .3, y: .4, delta: 480 }] : [{ type, timeMs: 2300 }]),
  ], 8000, MOTION_PRESETS.balanced)).toEqual([]);
});

it("keeps the ending wide when a late action cannot fit a hold and pull-back", () => {
  const durationMs = 50800;
  const segments = planZooms([
    { type: "click", timeMs: 43602, x: 0.29, y: 0 },
    { type: "click", timeMs: 50504, x: 0.49, y: 0.93 },
    { type: "window-switch", timeMs: 50648 },
  ], durationMs, MOTION_PRESETS.balanced);
  expect(segments).toHaveLength(1);
  expect(segments[0].actionMs).toBe(43602);
  expect(segments[0].endMs).toBeLessThanOrEqual(durationMs - CAMERA_TUNING.endingRevealMs);
});

it("reserves a final reveal after a long typing burst without extending the clip", () => {
  const segments = planZooms([
    { type: "click", timeMs: 2000, x: 0.5, y: 0.4 },
    ...[3000, 4000, 5000, 6000, 7000, 8000, 9000].map(timeMs => ({ type: "typing" as const, timeMs })),
  ], 10000, MOTION_PRESETS.balanced);
  expect(segments).toHaveLength(1);
  expect(segments[0].endMs).toBe(10000 - CAMERA_TUNING.endingRevealMs);
});
