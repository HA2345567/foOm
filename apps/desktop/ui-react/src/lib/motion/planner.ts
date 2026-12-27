import type { MotionEvent } from "./captureEvents";
import { CAMERA_TUNING, DRAG_DISTANCE, type MotionSettings } from "./config";

export interface PlannedZoom {
  startMs: number; endMs: number; scale: number; focus: { x: number; y: number };
  reason: "click" | "typing" | "drag";
  actionMs: number;
  pans?: { offsetMs: number; cx: number; cy: number }[];
}

/** Builds conservative suggestions from the complete recording without mutating inputs. */
export function planZooms(events: readonly MotionEvent[], durationMs: number, settings: MotionSettings): PlannedZoom[] {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return [];
  const ordered = [...events].filter(e => Number.isFinite(e.timeMs) && e.timeMs >= 0 && e.timeMs <= durationMs).sort((a, b) => a.timeMs - b.timeMs);
  const segments: PlannedZoom[] = [];
  let position: { x: number; y: number } | undefined;
  let lastAction = -Infinity;
  let blockedUntil = -Infinity;
  let press: { x: number; y: number; timeMs: number; button?: string } | undefined;
  let scrollDelta = 0;
  let lastScroll = -Infinity;
  const revealBefore = (timeMs: number) => {
    const previous = segments.at(-1);
    if (!previous) return;
    const endMs = Math.min(previous.endMs, timeMs - CAMERA_TUNING.revealRunwayMs);
    // The complete take is available: suppress a shot that cannot hold before
    // a context change instead of briefly zooming in and immediately reversing.
    if (endMs < previous.actionMs + settings.holdMs) segments.pop();
    else previous.endMs = endMs;
  };
  for (const event of ordered) {
    if ("x" in event) position = { x: event.x, y: event.y };
    if (event.type === "window-switch") {
      revealBefore(event.timeMs);
      blockedUntil = event.timeMs + settings.cooldownMs;
      lastAction = -Infinity;
      position = undefined;
      press = undefined;
      scrollDelta = 0;
      lastScroll = -Infinity;
      continue;
    }
    if (event.type === "scroll") {
      scrollDelta = event.timeMs - lastScroll <= settings.leadMs ? scrollDelta + event.delta : event.delta;
      lastScroll = event.timeMs;
      if (Math.abs(scrollDelta) >= settings.scrollThreshold) {
        revealBefore(event.timeMs);
        blockedUntil = event.timeMs + settings.cooldownMs;
        lastAction = -Infinity;
        press = undefined;
      }
      continue;
    }
    if (event.type === "click") press = event;
    if (event.type === "release" && press?.button === event.button) {
      const last = segments.at(-1);
      if (press && last && press.timeMs === last.actionMs &&
          Math.hypot(event.x - press.x, event.y - press.y) >= DRAG_DISTANCE) {
        last.reason = "drag";
        last.focus = { x: (event.x + press.x) / 2, y: (event.y + press.y) / 2 };
        last.scale = Math.min(last.scale, 1 / (Math.max(Math.abs(event.x - press.x), Math.abs(event.y - press.y)) + settings.mergeDistance));
        last.endMs = Math.min(durationMs, event.timeMs + settings.holdMs);
        lastAction = event.timeMs;
      }
      press = undefined;
      continue;
    }
    if (event.type !== "click" && event.type !== "typing") continue;
    const previous = segments.at(-1);
    const lastPan = previous?.pans?.at(-1);
    if (event.type === "typing") {
      if (previous && event.timeMs <= previous.endMs && event.timeMs - lastAction <= settings.mergeGapMs) {
        previous.endMs = Math.min(durationMs, event.timeMs + settings.holdMs);
        if (previous.reason === "click") previous.reason = "typing";
        lastAction = event.timeMs;
      } else if (position && event.timeMs >= blockedUntil &&
          (!previous || event.timeMs >= previous.endMs + settings.cooldownMs)) {
        // Typing is deliberate intent even when the user focused a field before
        // recording began. Use the last observed pointer location as the only
        // privacy-safe focus hint; never infer text or query accessibility data.
        segments.push({
          startMs: Math.max(0, previous ? previous.endMs + settings.cooldownMs : 0,
            blockedUntil, event.timeMs - settings.leadMs - CAMERA_TUNING.springRunwayMs),
          endMs: Math.min(durationMs, event.timeMs + settings.holdMs),
          scale: settings.scale,
          focus: { ...position },
          reason: "typing",
          actionMs: event.timeMs,
        });
        lastAction = event.timeMs;
      }
      continue;
    }
    if (!position) continue;
    const distance = previous ? Math.hypot((lastPan?.cx ?? previous.focus.x) - position.x, (lastPan?.cy ?? previous.focus.y) - position.y) : Infinity;
    const near = distance <= settings.mergeDistance;
    if (previous && near && event.timeMs <= previous.endMs && event.timeMs - lastAction <= settings.mergeGapMs && event.timeMs >= blockedUntil) {
      previous.endMs = Math.min(durationMs, event.timeMs + settings.holdMs);
      if (distance > CAMERA_TUNING.deadZone) {
        (previous.pans ??= []).push({
          offsetMs: Math.max(lastAction, event.timeMs - settings.leadMs - CAMERA_TUNING.springRunwayMs) - previous.startMs,
          cx: position.x, cy: position.y,
        });
      }
      lastAction = event.timeMs;
      continue;
    }
    if (previous && event.timeMs - CAMERA_TUNING.revealRunwayMs < previous.endMs) {
      const half = 0.5 / Math.max(1, previous.scale);
      const cx = Math.max(half, Math.min(1 - half, lastPan?.cx ?? previous.focus.x));
      const cy = Math.max(half, Math.min(1 - half, lastPan?.cy ?? previous.focus.y));
      const outsideShot = Math.abs(cx - position.x) > half || Math.abs(cy - position.y) > half;
      if (outsideShot) {
        // Reveal a different part of the screen before the next action. Give the
        // existing shot as much time as possible without hiding that action.
        revealBefore(event.timeMs);
        blockedUntil = Math.max(blockedUntil, event.timeMs + settings.cooldownMs);
        continue;
      }
    }
    if (event.timeMs < blockedUntil || (previous && event.timeMs < previous.endMs + settings.cooldownMs)) continue;
    segments.push({ startMs: Math.max(0, previous ? previous.endMs + settings.cooldownMs : 0, blockedUntil,
        event.timeMs - settings.leadMs - CAMERA_TUNING.springRunwayMs), endMs: Math.min(durationMs, event.timeMs + settings.holdMs),
      scale: settings.scale, focus: { ...position }, reason: event.type, actionMs: event.timeMs });
    lastAction = event.timeMs;
  }
  const endingHoldLimit = Math.max(0, durationMs - CAMERA_TUNING.endingRevealMs);
  return segments.flatMap(segment => {
    if (segment.endMs <= endingHoldLimit) return segment.endMs > segment.startMs ? [segment] : [];
    // Automatic shots need room for both their intentional hold and the final
    // reveal. A late action stays visible in the wide shot instead of causing
    // a zoom that is cut off by the recording boundary. Manual regions bypass
    // the planner and keep their explicitly chosen timing.
    if (segment.actionMs + settings.holdMs > endingHoldLimit) return [];
    return [{ ...segment, endMs: endingHoldLimit }];
  });
}
