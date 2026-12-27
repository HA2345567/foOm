import type { ZoomDepth, ZoomRegion } from "@/components/vedio-editor/types";
import type { PlannedZoom } from "./planner";

/** Keeps edited shots and deletion decisions authoritative when suggestions change. */
export function buildMotionZoomRegions(
  segments: readonly PlannedZoom[], existing: readonly ZoomRegion[], deletedAnchors: readonly number[],
  options: { nextId: () => string; depth: ZoomDepth; followCursor: boolean },
): ZoomRegion[] {
  return segments
    .filter(segment => !deletedAnchors.includes(segment.actionMs))
    .filter(segment => !existing.some(region => segment.actionMs === region.generatedActionMs ||
      (segment.startMs < region.endMs && segment.endMs > region.startMs)))
    .map(segment => ({
      id: options.nextId(), startMs: segment.startMs, endMs: segment.endMs,
      anchorTimeMs: segment.actionMs, generatedActionMs: segment.actionMs,
      depth: options.depth, customScale: segment.scale,
      focus: { cx: segment.focus.x, cy: segment.focus.y }, source: "auto",
      focusMode: options.followCursor ? "auto" : "manual", followCursor: options.followCursor,
      motionReason: segment.reason, motionPans: segment.pans,
    }));
}

/** Moving carries the pan choreography; trimming keeps surviving pans at their source times. */
export function retimeZoomRegion(region: ZoomRegion, span: { start: number; end: number }): ZoomRegion {
  if (!Number.isFinite(span.start) || !Number.isFinite(span.end)) return region;
  const startMs = Math.max(0, Math.round(span.start));
  const endMs = Math.max(startMs + 1, Math.round(span.end));
  const move = startMs - region.startMs === endMs - region.endMs;
  let focus = region.focus;
  let motionPans = region.motionPans;
  if (!move && motionPans) {
    const adjusted = [...motionPans].sort((a, b) => a.offsetMs - b.offsetMs)
      .map(pan => ({ ...pan, offsetMs: region.startMs + pan.offsetMs - startMs }));
    for (const pan of adjusted) {
      if (pan.offsetMs <= 0) focus = { cx: pan.cx, cy: pan.cy };
    }
    motionPans = adjusted.filter(pan => pan.offsetMs > 0 && pan.offsetMs < endMs - startMs);
  }
  const anchorTimeMs = region.anchorTimeMs === undefined ? undefined :
    Math.max(startMs, Math.min(endMs, region.anchorTimeMs + (move ? startMs - region.startMs : 0)));
  return { ...region, startMs, endMs, focus, motionPans, anchorTimeMs, source: "manual" };
}
