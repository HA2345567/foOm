import { expect, it } from "vitest";
import { createProjectData, normalizeProjectEditor } from "@/components/vedio-editor/projectPersistence";
import type { ZoomRegion } from "@/components/vedio-editor/types";
import { buildMotionZoomRegions, retimeZoomRegion } from "./editor";
import { planZooms } from "./planner";
import { MOTION_PRESETS } from "./config";
import { samplePlannedCamera } from "./camera";

const region: ZoomRegion = {
  id: "zoom-1", startMs: 1000, endMs: 6000, anchorTimeMs: 2000, generatedActionMs: 2000,
  depth: 3, customScale: 1.8, focus: { cx: .3, cy: .4 }, focusMode: "manual",
  followCursor: false, source: "auto", motionReason: "click",
  motionPans: [{ offsetMs: 1500, cx: .45, cy: .4 }, { offsetMs: 3500, cx: .6, cy: .4 }],
};

it("carries pan and anchor timing when moving the complete shot", () => {
  const moved = retimeZoomRegion(region, { start: 2000, end: 7000 });
  expect(moved.motionPans).toEqual(region.motionPans);
  expect(moved.anchorTimeMs).toBe(3000);
  expect(moved.generatedActionMs).toBe(2000);
  expect(moved.source).toBe("manual");
  expect(region.startMs).toBe(1000);
});

it("keeps source-time pans aligned when trimming or extending either edge", () => {
  const trimmed = retimeZoomRegion(region, { start: 2000, end: 5000 });
  expect(trimmed.motionPans).toEqual([
    { offsetMs: 500, cx: .45, cy: .4 }, { offsetMs: 2500, cx: .6, cy: .4 },
  ]);
  const pastFirstPan = retimeZoomRegion(region, { start: 3000, end: 4000 });
  expect(pastFirstPan.focus).toEqual({ cx: .45, cy: .4 });
  expect(pastFirstPan.motionPans).toEqual([]);
  const extended = retimeZoomRegion(region, { start: 500, end: 6500 });
  expect(extended.motionPans?.map(pan => pan.offsetMs)).toEqual([2000, 4000]);
});

it("preserves edited motion, retargeting, scale and deletion through save/reopen/regeneration", () => {
  const edited = { ...retimeZoomRegion(region, { start: 1500, end: 6500 }),
    customScale: 1.5, focus: { cx: .55, cy: .55 }, motionPans: undefined };
  const saved = createProjectData({ screenVideoPath: "C:/recordings/audit.mp4" }, {
    zoomRegions: [edited], deletedMotionAnchors: [8000], motionPreset: "calm",
  });
  const reopened = normalizeProjectEditor(JSON.parse(JSON.stringify(saved)).editor);
  expect(reopened.zoomRegions).toEqual([edited]);
  const planned = planZooms([
    { type: "click", timeMs: 2000, x: .3, y: .4 },
    { type: "click", timeMs: 8000, x: .8, y: .4 },
    { type: "click", timeMs: 14000, x: .5, y: .4 },
  ], 20000, MOTION_PRESETS.calm);
  const regenerated = buildMotionZoomRegions(planned, reopened.zoomRegions, reopened.deletedMotionAnchors,
    { nextId: () => "zoom-new", depth: 3, followCursor: false });
  expect(regenerated.map(shot => shot.generatedActionMs)).toEqual([14000]);
  expect(samplePlannedCamera(reopened.zoomRegions, 3500)).toEqual(samplePlannedCamera([edited], 3500));
});
