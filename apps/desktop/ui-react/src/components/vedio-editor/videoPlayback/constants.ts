import type { ZoomFocus } from "../types";

export const DEFAULT_FOCUS: ZoomFocus = { cx: 0.5, cy: 0.5 };
// Keep the camera settled long enough to read the target before easing away.
// Ease away slowly after the hold so the viewer can finish reading.
export const TRANSITION_WINDOW_MS = 750;
// Auto zooms land at the triggering click (region start + 500ms).
// Reference-matched ~800ms critically damped ramp feels crisp without snapping.
export const ZOOM_IN_TRANSITION_WINDOW_MS = 800;
export const MIN_DELTA = 0.0001;
export const VIEWPORT_SCALE = 0.8;
export const SMOOTHING_FACTOR = 0.12;
export const ZOOM_TRANSLATION_DEADZONE_PX = 1.25;
export const ZOOM_SCALE_DEADZONE = 0.002;
export const AUTO_FOLLOW_SMOOTHING_FACTOR = 0.07;
export const AUTO_FOLLOW_SMOOTHING_FACTOR_MAX = 0.18;
export const AUTO_FOLLOW_RAMP_DISTANCE = 0.18;
// Reference frame interval so preview and export normalize their per-frame
// smoothing identically regardless of render fps. Lower fps = floatier follow
// (tuned to the live-preview feel).
export const AUTO_FOLLOW_REFERENCE_MS = 1000 / 40;
// Shared by preview and export so the camera follows the cursor identically.
export const AUTO_FOLLOW_PARAMS = {
	minFactor: AUTO_FOLLOW_SMOOTHING_FACTOR,
	maxFactor: AUTO_FOLLOW_SMOOTHING_FACTOR_MAX,
	rampDistance: AUTO_FOLLOW_RAMP_DISTANCE,
	referenceMs: AUTO_FOLLOW_REFERENCE_MS,
} as const;
