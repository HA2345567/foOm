import { getCursorSpringConfig } from "@/components/video-editor/videoPlayback/motionSmoothing";
import type { CursorRecordingData, CursorRecordingSample } from "@/native/contracts";
import { CURSOR_ANCHOR_WINDOW_MS } from "@/lib/motion/config";

/**
 * Offline cursor-path smoothing for native recordings.
 *
 * We have the whole path up front, so instead of a per-frame causal filter we precompute once:
 * resample to a fixed high rate, then run a spring-damper over it. The spring gives the motion
 * inertia (it trails the real cursor) and is deterministic, so preview and export match exactly.
 */

export interface SmoothedCursorPosition {
	cx: number;
	cy: number;
}

export interface SmoothedCursorPath {
	/** Smoothed normalized position at a time, or null when the cursor is hidden there. */
	sampleAt(timeMs: number): SmoothedCursorPosition | null;
}

/** 240 steps/sec keeps the spring stable and crisp at any playback fps. */
const STEP_MS = 1000 / 240;
const STEP_S = STEP_MS / 1000;

interface SmoothedRun {
	start: number;
	end: number;
	times: Float32Array;
	xs: Float32Array;
	ys: Float32Array;
}

function clamp(value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value));
}

function binarySearchAtOrBefore(
	times: Float32Array | number[],
	timeMs: number,
	hi: number,
): number {
	let low = 0;
	let high = hi;
	let result = -1;
	while (low <= high) {
		const mid = low + ((high - low) >> 1);
		if (times[mid] <= timeMs) {
			result = mid;
			low = mid + 1;
		} else {
			high = mid - 1;
		}
	}
	return result;
}

/** Linear interpolation of a sample run's position at an arbitrary time. */
function interpolateRun(samples: CursorRecordingSample[], timeMs: number, times = samples.map(sample => sample.timeMs)): SmoothedCursorPosition {
	const last = samples.length - 1;
	if (timeMs <= samples[0].timeMs) return { cx: samples[0].cx, cy: samples[0].cy };
	if (timeMs >= samples[last].timeMs) return { cx: samples[last].cx, cy: samples[last].cy };
	const i = binarySearchAtOrBefore(
		times,
		timeMs,
		last,
	);
	const a = samples[i];
	const b = samples[i + 1] ?? a;
	const span = b.timeMs - a.timeMs;
	if (span <= 0) return { cx: a.cx, cy: a.cy };
	const t = (timeMs - a.timeMs) / span;
	return { cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t };
}

/**
 * Drive a spring across `targets`, returning the smoothed series. Semi-implicit
 * (symplectic) Euler, stable for these stiffness values at the 240Hz grid.
 */
function springSmooth(
	targets: Float32Array,
	stiffness: number,
	damping: number,
	mass: number,
): Float32Array {
	const out = new Float32Array(targets.length);
	if (targets.length === 0) return out;
	let x = targets[0];
	let v = 0;
	out[0] = x;
	for (let i = 1; i < targets.length; i++) {
		const accel = (-stiffness * (x - targets[i]) - damping * v) / mass;
		v += accel * STEP_S;
		x += v * STEP_S;
		out[i] = x;
	}
	return out;
}

/** Maximal runs of visible samples, so we never smooth across a hidden gap. */
function splitVisibleRuns(samples: CursorRecordingSample[]): CursorRecordingSample[][] {
	const runs: CursorRecordingSample[][] = [];
	let current: CursorRecordingSample[] = [];
	for (const sample of samples) {
		if (sample.visible === false) {
			if (current.length) runs.push(current);
			current = [];
			continue;
		}
		current.push(sample);
	}
	if (current.length) runs.push(current);
	return runs;
}

function buildSmoothedRun(
	samples: CursorRecordingSample[],
	stiffness: number,
	damping: number,
	mass: number,
): SmoothedRun {
	const start = samples[0].timeMs;
	const end = samples[samples.length - 1].timeMs;
	const stepCount = Math.max(1, Math.round((end - start) / STEP_MS));
	const n = stepCount + 1;
	const times = new Float32Array(n);
	const rawX = new Float32Array(n);
	const rawY = new Float32Array(n);
	const sampleTimes = samples.map(sample => sample.timeMs);
	for (let i = 0; i < n; i++) {
		const t = i === n - 1 ? end : start + i * STEP_MS;
		times[i] = t;
		const p = interpolateRun(samples, t, sampleTimes);
		rawX[i] = p.cx;
		rawY[i] = p.cy;
	}
	// The spring is itself a strong low-pass (~3Hz cutoff), so it removes capture tremor without a
	// separate denoise pass. Chasing the raw target keeps the cursor accurate near sharp stops (no
	// acausal pull toward neighbouring samples that would offset clicks/dwells).
	return {
		start,
		end,
		times,
		xs: springSmooth(rawX, stiffness, damping, mass),
		ys: springSmooth(rawY, stiffness, damping, mass),
	};
}

function sampleRun(run: SmoothedRun, timeMs: number): SmoothedCursorPosition {
	const last = run.times.length - 1;
	if (timeMs <= run.times[0]) return { cx: run.xs[0], cy: run.ys[0] };
	if (timeMs >= run.times[last]) return { cx: run.xs[last], cy: run.ys[last] };
	const i = binarySearchAtOrBefore(run.times, timeMs, last);
	const span = run.times[i + 1] - run.times[i];
	if (span <= 0) return { cx: run.xs[i], cy: run.ys[i] };
	const t = (timeMs - run.times[i]) / span;
	return {
		cx: run.xs[i] + (run.xs[i + 1] - run.xs[i]) * t,
		cy: run.ys[i] + (run.ys[i + 1] - run.ys[i]) * t,
	};
}

/** Passthrough path (smoothing 0): raw linear interpolation, still respecting visibility gaps. */
function buildRawPath(runs: CursorRecordingSample[][]): SmoothedCursorPath {
	return {
		sampleAt(timeMs) {
			for (const run of runs) {
				if (timeMs >= run[0].timeMs && timeMs <= run[run.length - 1].timeMs) {
					return interpolateRun(run, timeMs);
				}
			}
			return null;
		},
	};
}

function buildSmoothedPath(
	recordingData: CursorRecordingData,
	smoothing01: number,
): SmoothedCursorPath {
	const runs = splitVisibleRuns(recordingData.samples).filter((run) => run.length > 0);
	if (runs.length === 0) {
		return { sampleAt: () => null };
	}
	if (smoothing01 <= 0) {
		return buildRawPath(runs);
	}

	// Use the slider value directly to match the live overlay's spring strength so both cursor
	// systems lag identically (an extra multiplier here over-smoothed, causing a visible offset).
	const config = getCursorSpringConfig(clamp(smoothing01, 0, 1));

	const smoothedRuns = runs.map((run) =>
		run.length < 2
			? {
					start: run[0].timeMs,
					end: run[0].timeMs,
					times: new Float32Array([run[0].timeMs]),
					xs: new Float32Array([run[0].cx]),
					ys: new Float32Array([run[0].cy]),
				}
			: buildSmoothedRun(run, config.stiffness, config.damping, config.mass),
	);
	const anchors = runs.flatMap(run => run.filter(sample =>
		sample.interactionType === "click" || sample.interactionType === "double-click" ||
		sample.interactionType === "right-click" || sample.interactionType === "middle-click",
	));
	const anchorTimes = anchors.map(anchor => anchor.timeMs);

	return {
		sampleAt(timeMs) {
			for (const run of smoothedRuns) {
				if (timeMs < run.start || timeMs > run.end) continue;
				const position = sampleRun(run, timeMs);
				const index = binarySearchAtOrBefore(anchorTimes, timeMs, anchors.length - 1);
				const before = anchors[index];
				const after = anchors[index + 1];
				const anchor = !before || (after && after.timeMs - timeMs < timeMs - before.timeMs) ? after : before;
				if (!anchor || anchor.timeMs < run.start || anchor.timeMs > run.end) return position;
				const distance = Math.abs(timeMs - anchor.timeMs);
				if (distance === 0) return { cx: anchor.cx, cy: anchor.cy };
				const neighbor = timeMs < anchor.timeMs ? before : after;
				const radius = Math.min(CURSOR_ANCHOR_WINDOW_MS, neighbor ? Math.abs(anchor.timeMs - neighbor.timeMs) / 2 : Infinity);
				if (distance >= radius) return position;
				const reference = sampleRun(run, anchor.timeMs);
				const remaining = 1 - distance / radius;
				const weight = remaining * remaining * (3 - 2 * remaining);
				return {
					cx: clamp(position.cx + (anchor.cx - reference.cx) * weight, 0, 1),
					cy: clamp(position.cy + (anchor.cy - reference.cy) * weight, 0, 1),
				};
			}
			return null;
		},
	};
}

const pathCache = new WeakMap<CursorRecordingData, Map<string, SmoothedCursorPath>>();

/**
 * Returns the smoothed cursor path for a recording at a given strength, memoized per
 * (recordingData, strength) so it's built once and shared by preview and export.
 */
export function getSmoothedCursorPath(
	recordingData: CursorRecordingData | null | undefined,
	smoothing01: number,
): SmoothedCursorPath | null {
	if (!recordingData || recordingData.samples.length === 0) return null;
	const key = (Number.isFinite(smoothing01) ? clamp(smoothing01, 0, 1) : 0).toFixed(2);
	let byStrength = pathCache.get(recordingData);
	if (!byStrength) {
		byStrength = new Map();
		pathCache.set(recordingData, byStrength);
	}
	let path = byStrength.get(key);
	if (!path) {
		path = buildSmoothedPath(recordingData, Number.parseFloat(key));
		byStrength.set(key, path);
	}
	return path;
}
