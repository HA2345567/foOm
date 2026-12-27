export interface MotionSettings {
  scale: number; leadMs: number; holdMs: number; mergeGapMs: number;
  mergeDistance: number; cooldownMs: number; scrollThreshold: number;
}
export const CAMERA_TUNING = {
  timestepMs: 1000 / 120,
  // Entry calibrated against the supplied export's 5.025–6.4s approach.
  frequencyHz: 1.35,
  // Calibrated against the supplied export's measured 7.45–8.25s pull-back.
  zoomOutFrequencyHz: 1.55,
  maxScale: 5,
  springRunwayMs: 650,
  revealRunwayMs: 650,
  endingRevealMs: 1200,
  maxCenterSpeed: 2.2,
  maxCenterAcceleration: 12,
  maxLogSpeed: 2.2,
  maxLogAcceleration: 24,
  maxZoomOutLogSpeed: 2.2,
  maxZoomOutLogAcceleration: 64,
  deadZone: 0.04,
};
export const DRAG_DISTANCE = 0.035;
export const CURSOR_ANCHOR_WINDOW_MS = 120;
export const MOTION_PRESETS: Record<"calm" | "balanced" | "energetic", MotionSettings> = {
  calm: { scale: 1.45, leadMs: 400, holdMs: 2000, mergeGapMs: 2200, mergeDistance: 0.18, cooldownMs: 1200, scrollThreshold: 240 },
  balanced: { scale: 1.8, leadMs: 400, holdMs: 1500, mergeGapMs: 1800, mergeDistance: 0.2, cooldownMs: 900, scrollThreshold: 240 },
  energetic: { scale: 2.0, leadMs: 400, holdMs: 1500, mergeGapMs: 1500, mergeDistance: 0.22, cooldownMs: 600, scrollThreshold: 240 },
};
