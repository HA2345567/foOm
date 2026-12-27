/** Privacy-safe planner input. Coordinates are normalized to the captured source. */
export type MotionEvent =
  | { type: "move" | "click" | "release"; timeMs: number; x: number; y: number; button?: "left" | "right" | "middle" }
  | { type: "scroll"; timeMs: number; x: number; y: number; delta: number }
  | { type: "typing" | "window-switch"; timeMs: number };

export interface CaptureGeometry {
  /** Physical-pixel origin and dimensions of the recorded source, including negative monitor origins. */
  x: number;
  y: number;
  width: number;
  height: number;
  durationMs: number;
}

/** Converts native events without carrying key codes or arbitrary metadata into motion processing. */
export function normalizeCaptureEvents(rawEvents: readonly unknown[], geometry: CaptureGeometry): MotionEvent[] {
  const { x, y, width, height, durationMs } = geometry;
  if (![x, y, width, height, durationMs].every(Number.isFinite) || width <= 0 || height <= 0 || durationMs < 0) return [];
  const output: MotionEvent[] = [];
  for (const raw of rawEvents) {
    if (!raw || typeof raw !== "object") continue;
    const event = raw as Record<string, unknown>;
    if (typeof event.t !== "number" || !Number.isFinite(event.t) || event.t < 0 || event.t > durationMs) continue;
    if (event.type === "window_switch") {
      output.push({ type: "window-switch", timeMs: event.t });
      continue;
    }
    if (event.type === "typing" || event.type === "key_down") {
      output.push({ type: "typing", timeMs: event.t });
      continue;
    }
    if (!["move", "click_down", "click_up", "scroll"].includes(String(event.type))) continue;
    if (typeof event.x !== "number" || typeof event.y !== "number" || !Number.isFinite(event.x) || !Number.isFinite(event.y)) continue;
    // Ignore actions outside the capture; clamping would invent clicks on its edge.
    if (event.x < x || event.x >= x + width || event.y < y || event.y >= y + height) continue;
    const position = { timeMs: event.t, x: (event.x - x) / width, y: (event.y - y) / height };
    if (event.type === "scroll") {
      if (typeof event.delta === "number" && Number.isFinite(event.delta)) output.push({ type: "scroll", ...position, delta: event.delta });
    } else if (event.type === "move") {
      output.push({ type: "move", ...position });
    } else {
      const button = event.btn === "right" || event.btn === "middle" ? event.btn : "left";
      output.push({ type: event.type === "click_down" ? "click" : "release", ...position, button });
    }
  }
  return output.sort((a, b) => a.timeMs - b.timeMs);
}
