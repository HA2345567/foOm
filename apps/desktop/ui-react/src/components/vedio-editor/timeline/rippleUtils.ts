import type { AnnotationRegion, SpeedRegion, TrimRegion, ZoomRegion } from "../types";

export interface RippleTimelineState {
  zoomRegions: ZoomRegion[];
  trimRegions: TrimRegion[];
  speedRegions: SpeedRegion[];
  annotationRegions: AnnotationRegion[];
  blurRegions: AnnotationRegion[];
}

function shiftRegion<T extends { startMs: number; endMs: number }>(
  region: T,
  anchorMs: number,
  deltaMs: number,
  maxMs: number,
): T {
  if (region.startMs < anchorMs) return region;
  const duration = Math.max(0, region.endMs - region.startMs);
  const nextStart = Math.max(0, Math.min(maxMs, region.startMs + deltaMs));
  const nextEnd = Math.max(nextStart, Math.min(maxMs, nextStart + duration));
  return {
    ...region,
    startMs: nextStart,
    endMs: nextEnd,
  };
}

/**
 * Shift downstream timeline regions by `deltaMs` when a trim region at `anchorMs`
 * is deleted (`deltaMs < 0`) or resized (`deltaMs = newDuration - oldDuration`).
 */
export function applyRippleShift(
  state: RippleTimelineState,
  anchorMs: number,
  deltaMs: number,
  totalMs: number,
  excludeTrimId?: string,
): RippleTimelineState {
  if (!Number.isFinite(deltaMs) || deltaMs === 0) return state;
  const maxMs = Number.isFinite(totalMs) && totalMs > 0 ? totalMs : Number.MAX_SAFE_INTEGER;
  return {
    zoomRegions: state.zoomRegions.map((r) => shiftRegion(r, anchorMs, deltaMs, maxMs)),
    trimRegions: state.trimRegions.map((r) =>
      r.id === excludeTrimId ? r : shiftRegion(r, anchorMs, deltaMs, maxMs),
    ),
    speedRegions: state.speedRegions.map((r) => shiftRegion(r, anchorMs, deltaMs, maxMs)),
    annotationRegions: state.annotationRegions.map((r) => shiftRegion(r, anchorMs, deltaMs, maxMs)),
    blurRegions: state.blurRegions.map((r) => shiftRegion(r, anchorMs, deltaMs, maxMs)),
  };
}
