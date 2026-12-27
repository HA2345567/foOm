import { BlurFilter, Container } from "pixi.js";
import { MotionBlurFilter } from "pixi-filters/motion-blur";
import type { ZoomEasingCurve, ZoomRegion } from "../types";
import { samplePlannedCamera } from "@/lib/motion/camera";

export function resolveCursorFollowFocus({
	baseFocus,
	cursorNormalized,
	zoomProgress,
	followStrength = 0.35,
}: {
	baseFocus: { cx: number; cy: number };
	cursorNormalized?: { cx: number; cy: number } | null;
	zoomProgress: number;
	followStrength?: number;
}): { cx: number; cy: number } {
	if (!cursorNormalized || zoomProgress <= 0 || followStrength <= 0) {
		return baseFocus;
	}
	const blend = Math.min(1, Math.max(0, zoomProgress * followStrength));
	const clampAxis = (v: number) => Math.min(0.9, Math.max(0.1, v));
	return {
		cx: clampAxis(baseFocus.cx + (cursorNormalized.cx - baseFocus.cx) * blend),
		cy: clampAxis(baseFocus.cy + (cursorNormalized.cy - baseFocus.cy) * blend),
	};
}

export function applyZoomEasingCurve(t: number, curve: ZoomEasingCurve = "smooth"): number {
	const c = Math.min(1, Math.max(0, t));
	switch (curve) {
		case "linear":
			return c;
		case "snappy":
			return 1 - Math.pow(1 - c, 3);
		case "ease-in-out":
			return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
		case "smooth":
		default:
			return c * c * (3 - 2 * c);
	}
}

const PEAK_VELOCITY_PPS = 1400;
const MAX_BLUR_PX = 14;
const VELOCITY_THRESHOLD_PPS = 12;
const MAX_AMOUNT_BOOST = 2.2;

function getMotionBlurAmountResponse(motionBlurAmount: number) {
	const clampedAmount = Math.min(1, Math.max(0, motionBlurAmount));
	// Keep the low end usable while giving the top of the slider more headroom.
	return clampedAmount * (1 + (MAX_AMOUNT_BOOST - 1) * clampedAmount);
}

export interface MotionBlurState {
	lastFrameTimeMs: number;
	prevCamX: number;
	prevCamY: number;
	prevCamScale: number;
	initialized: boolean;
}

export function createMotionBlurState(): MotionBlurState {
	return {
		lastFrameTimeMs: 0,
		prevCamX: 0,
		prevCamY: 0,
		prevCamScale: 1,
		initialized: false,
	};
}

interface TransformParams {
	cameraContainer: Container;
	blurFilter: BlurFilter | null;
	motionBlurFilter?: MotionBlurFilter | null;
	stageSize: { width: number; height: number };
	viewport?: { x: number; y: number; width: number; height: number };
	baseMask: { x: number; y: number; width: number; height: number };
	zoomScale: number;
	zoomProgress?: number;
	focusX: number;
	focusY: number;
	motionIntensity: number;
	motionVector?: { x: number; y: number };
	isPlaying: boolean;
	motionBlurAmount?: number;
	transformOverride?: AppliedTransform;
	motionBlurState?: MotionBlurState;
	frameTimeMs?: number;
}

interface AppliedTransform {
	scale: number;
	x: number;
	y: number;
}

interface FocusFromTransformGeometry {
	stageSize: { width: number; height: number };
	viewport?: { x: number; y: number; width: number; height: number };
	baseMask: { x: number; y: number; width: number; height: number };
	zoomScale: number;
	x: number;
	y: number;
}

interface ZoomTransformGeometry {
	stageSize: { width: number; height: number };
	viewport?: { x: number; y: number; width: number; height: number };
	baseMask: { x: number; y: number; width: number; height: number };
	zoomScale: number;
	zoomProgress?: number;
	focusX: number;
	focusY: number;
	easingCurve?: ZoomEasingCurve;
}

export function computeZoomTransform({
	stageSize,
	viewport,
	baseMask,
	zoomScale,
	zoomProgress = 1,
	focusX,
	focusY,
	easingCurve,
}: ZoomTransformGeometry): AppliedTransform {
	if (
		stageSize.width <= 0 ||
		stageSize.height <= 0 ||
		baseMask.width <= 0 ||
		baseMask.height <= 0
	) {
		return { scale: 1, x: 0, y: 0 };
	}

	const rawProgress = Math.min(1, Math.max(0, zoomProgress));
	const progress = easingCurve ? applyZoomEasingCurve(rawProgress, easingCurve) : rawProgress;
	// Focus coords are stage-normalized (0-1 of full canvas), so map directly to stage pixels, not via baseMask.
	const focusStagePxX = focusX * stageSize.width;
	const focusStagePxY = focusY * stageSize.height;
	const stageCenterX = viewport ? viewport.x + viewport.width / 2 : stageSize.width / 2;
	const stageCenterY = viewport ? viewport.y + viewport.height / 2 : stageSize.height / 2;
	const scale = 1 + (zoomScale - 1) * progress;
	const finalX = stageCenterX - focusStagePxX * zoomScale;
	const finalY = stageCenterY - focusStagePxY * zoomScale;

	return {
		scale,
		x: finalX * progress,
		y: finalY * progress,
	};
}

export function plannedZoomTransform(
	regions: readonly ZoomRegion[], timeMs: number, activeRegion: ZoomRegion | null,
	geometry: Pick<ZoomTransformGeometry, "stageSize" | "baseMask">,
	crop: { x: number; y: number; width: number; height: number },
) {
	const pose = samplePlannedCamera(regions, timeMs, activeRegion);
	if (!pose) return null;
	const { x, y, width, height } = geometry.baseMask;
	const half = 0.5 / pose.scale;
	const cx = Math.max(half, Math.min(1 - half, (pose.cx - crop.x) / crop.width));
	const cy = Math.max(half, Math.min(1 - half, (pose.cy - crop.y) / crop.height));
	return computeZoomTransform({
		...geometry,
		zoomScale: pose.scale,
		focusX: (x + cx * width) / Math.max(1, geometry.stageSize.width),
		focusY: (y + cy * height) / Math.max(1, geometry.stageSize.height),
		viewport: geometry.baseMask,
	});
}

export function computeFocusFromTransform({
	stageSize,
	viewport,
	baseMask,
	zoomScale,
	x,
	y,
}: FocusFromTransformGeometry) {
	if (
		stageSize.width <= 0 ||
		stageSize.height <= 0 ||
		baseMask.width <= 0 ||
		baseMask.height <= 0 ||
		zoomScale <= 0
	) {
		return { cx: 0.5, cy: 0.5 };
	}

	const stageCenterX = viewport ? viewport.x + viewport.width / 2 : stageSize.width / 2;
	const stageCenterY = viewport ? viewport.y + viewport.height / 2 : stageSize.height / 2;
	const focusStagePxX = (stageCenterX - x) / zoomScale;
	const focusStagePxY = (stageCenterY - y) / zoomScale;

	return {
		cx: focusStagePxX / stageSize.width,
		cy: focusStagePxY / stageSize.height,
	};
}

export function applyZoomTransform({
	cameraContainer,
	blurFilter,
	motionBlurFilter,
	stageSize,
	viewport,
	baseMask,
	zoomScale,
	zoomProgress = 1,
	focusX,
	focusY,
	motionIntensity: _motionIntensity,
	motionVector: _motionVector,
	isPlaying,
	motionBlurAmount = 0,
	transformOverride,
	motionBlurState,
	frameTimeMs,
}: TransformParams): AppliedTransform {
	if (
		stageSize.width <= 0 ||
		stageSize.height <= 0 ||
		baseMask.width <= 0 ||
		baseMask.height <= 0
	) {
		return { scale: 1, x: 0, y: 0 };
	}

	const transform =
		transformOverride ??
		computeZoomTransform({
			stageSize,
			viewport,
			baseMask,
			zoomScale,
			zoomProgress,
			focusX,
			focusY,
		});

	cameraContainer.scale.set(transform.scale);
	cameraContainer.position.set(transform.x, transform.y);

	if (motionBlurState && motionBlurFilter && motionBlurAmount > 0 && isPlaying) {
		const now = frameTimeMs ?? performance.now();

		if (!motionBlurState.initialized) {
			motionBlurState.prevCamX = transform.x;
			motionBlurState.prevCamY = transform.y;
			motionBlurState.prevCamScale = transform.scale;
			motionBlurState.lastFrameTimeMs = now;
			motionBlurState.initialized = true;
			motionBlurFilter.velocity = { x: 0, y: 0 };
			motionBlurFilter.kernelSize = 5;
			motionBlurFilter.offset = 0;
			if (blurFilter) blurFilter.blur = 0;
		} else {
			const dtMs = Math.min(80, Math.max(1, now - motionBlurState.lastFrameTimeMs));
			const dtSeconds = dtMs / 1000;
			motionBlurState.lastFrameTimeMs = now;
			const amountResponse = getMotionBlurAmountResponse(motionBlurAmount);

			// Camera displacement this frame (stage-px)
			const dx = transform.x - motionBlurState.prevCamX;
			const dy = transform.y - motionBlurState.prevCamY;
			const dScale = transform.scale - motionBlurState.prevCamScale;

			motionBlurState.prevCamX = transform.x;
			motionBlurState.prevCamY = transform.y;
			motionBlurState.prevCamScale = transform.scale;

			// Velocity in px/s (translation + scale-change contribution)
			const velocityX = dx / dtSeconds;
			const velocityY = dy / dtSeconds;
			const scaleVelocity =
				Math.abs(dScale / dtSeconds) * Math.max(stageSize.width, stageSize.height) * 0.5;
			const speed = Math.sqrt(velocityX * velocityX + velocityY * velocityY) + scaleVelocity;

			const normalised = Math.min(1, speed / PEAK_VELOCITY_PPS);
			const targetBlur =
				speed < VELOCITY_THRESHOLD_PPS ? 0 : normalised * normalised * MAX_BLUR_PX * amountResponse;

			const dirMag = Math.sqrt(velocityX * velocityX + velocityY * velocityY) || 1;
			const velocityScale = targetBlur * 2.4;
			motionBlurFilter.velocity =
				targetBlur > 0
					? { x: (velocityX / dirMag) * velocityScale, y: (velocityY / dirMag) * velocityScale }
					: { x: 0, y: 0 };
			motionBlurFilter.kernelSize = targetBlur > 8 ? 15 : targetBlur > 4 ? 11 : 7;
			motionBlurFilter.offset = targetBlur > 0.5 ? -0.2 : 0;

			if (blurFilter) {
				blurFilter.blur = 0;
			}
		}
	} else {
		if (motionBlurFilter) {
			motionBlurFilter.velocity = { x: 0, y: 0 };
			motionBlurFilter.kernelSize = 5;
			motionBlurFilter.offset = 0;
		}
		if (blurFilter) {
			blurFilter.blur = 0;
		}
		if (motionBlurState) {
			motionBlurState.initialized = false;
		}
	}

	return {
		scale: transform.scale,
		x: transform.x,
		y: transform.y,
	};
}
