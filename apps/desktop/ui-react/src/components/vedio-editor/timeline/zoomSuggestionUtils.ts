import type { CursorTelemetryPoint, ZoomFocus } from "../types";

export const DOUBLE_CLICK_WINDOW_MS = 350;
export const DOUBLE_CLICK_DISTANCE = 0.02;
const CLICK_ZOOM_DURATION_MS = 3200;
const DOUBLE_CLICK_ZOOM_DURATION_MS = 3800;
const CONTEXT_ZOOM_DURATION_MS = 3400;
const CLICK_STRENGTH_BASE = 3200;
const AUTO_ZOOM_PAN_DURATION_MS = 750;

export interface ZoomDwellCandidate {
	centerTimeMs: number;
	lastClickTimeMs?: number;
	focus: ZoomFocus;
	strength: number;
}

function normalizeTelemetrySample(
	sample: CursorTelemetryPoint,
	totalMs: number,
): CursorTelemetryPoint {
	return {
		timeMs: Math.max(0, Math.min(sample.timeMs, totalMs)),
		cx: Math.max(0, Math.min(sample.cx, 1)),
		cy: Math.max(0, Math.min(sample.cy, 1)),
		visible: sample.visible,
		interactionType: sample.interactionType,
		cursorType: sample.cursorType,
	};
}

export function normalizeCursorTelemetry(
	telemetry: CursorTelemetryPoint[],
	totalMs: number,
): CursorTelemetryPoint[] {
	return [...telemetry]
		.filter(
			(sample) =>
				sample.visible !== false &&
				Number.isFinite(sample.timeMs) &&
				Number.isFinite(sample.cx) &&
				Number.isFinite(sample.cy),
		)
		.sort((a, b) => a.timeMs - b.timeMs)
		.map((sample) => normalizeTelemetrySample(sample, totalMs));
}

export function detectZoomDwellCandidates(samples: CursorTelemetryPoint[]): ZoomDwellCandidate[] {
	// Automatic zoom is tied to deliberate interaction. Cursor dwell is noisy in
	// desktop captures (reading, idle time and hidden UI) and creates surprise zooms.
	const clickCandidates: ZoomDwellCandidate[] = [];
	let previousClick: CursorTelemetryPoint | null = null;
	for (const sample of samples) {
		const isClick =
			sample.interactionType === "click" ||
			sample.interactionType === "right-click" ||
			sample.interactionType === "middle-click";
		const isDoubleClick =
			sample.interactionType === "double-click" ||
			(isClick &&
			previousClick !== null &&
			sample.timeMs - previousClick.timeMs <= DOUBLE_CLICK_WINDOW_MS &&
			Math.hypot(sample.cx - previousClick.cx, sample.cy - previousClick.cy) <=
				DOUBLE_CLICK_DISTANCE);
		const interactionType = isDoubleClick ? "double-click" : sample.interactionType;
		if (
			interactionType === "click" ||
			interactionType === "double-click" ||
			interactionType === "right-click" ||
			interactionType === "middle-click"
		) {
			const clickPriority =
				interactionType === "double-click"
					? 3
					: interactionType === "right-click" || interactionType === "middle-click"
						? 2
						: 1;
			clickCandidates.push({
				centerTimeMs: sample.timeMs,
				focus: { cx: sample.cx, cy: sample.cy },
				strength: CLICK_STRENGTH_BASE + clickPriority,
			});
		}
		if (isClick) previousClick = sample;
	}

	const coalesced: ZoomDwellCandidate[] = [];
	for (const candidate of clickCandidates) {
		const previous = coalesced.at(-1);
		const sameTargetRepeat =
			previous &&
			candidate.centerTimeMs - (previous.lastClickTimeMs ?? previous.centerTimeMs) <= CLICK_ZOOM_DURATION_MS &&
			Math.hypot(candidate.focus.cx - previous.focus.cx, candidate.focus.cy - previous.focus.cy) <=
				DOUBLE_CLICK_DISTANCE;
		if (sameTargetRepeat && candidate.centerTimeMs - previous.centerTimeMs <= DOUBLE_CLICK_WINDOW_MS) {
			coalesced[coalesced.length - 1] = candidate;
		} else if (sameTargetRepeat) {
			coalesced[coalesced.length - 1] = {
				...previous,
				lastClickTimeMs: candidate.centerTimeMs,
				strength: Math.max(previous.strength, candidate.strength),
			};
		}
		else coalesced.push(candidate);
	}
	return coalesced;
}

export interface AutoZoomSuggestion {
	span: { start: number; end: number };
	focus: ZoomFocus;
	anchorTimeMs: number;
}

/**
 * Build click-anchored zoom suggestions. The click is the moment the zoom lands;
 * nearby distinct clicks shorten the hold instead of being silently discarded.
 */
export function buildAutoZoomSuggestions(options: {
	cursorTelemetry: CursorTelemetryPoint[];
	totalMs: number;
	existingRegions: { startMs: number; endMs: number }[];
	defaultDurationMs: number;
}): AutoZoomSuggestion[] {
	const { cursorTelemetry, totalMs, existingRegions, defaultDurationMs } = options;
	if (totalMs <= 0 || cursorTelemetry.length === 0) {
		return [];
	}

	const defaultDuration = Math.min(defaultDurationMs, totalMs);
	if (defaultDuration <= 0) {
		return [];
	}

	const normalizedSamples = normalizeCursorTelemetry(cursorTelemetry, totalMs);
	if (normalizedSamples.length === 0) {
		return [];
	}

	const clickCandidates = detectZoomDwellCandidates(normalizedSamples);
	if (clickCandidates.length === 0) {
		return [];
	}

	const reservedSpans = existingRegions
		.filter(
			(region) =>
				Number.isFinite(region.startMs) &&
				Number.isFinite(region.endMs) &&
				region.endMs > region.startMs,
		)
		.map((region) => ({
			start: Math.max(0, Math.min(region.startMs, totalMs)),
			end: Math.max(0, Math.min(region.endMs, totalMs)),
		}))
		.filter((region) => region.end > region.start)
		.sort((a, b) => a.start - b.start);

	const sortedCandidates = [...clickCandidates].sort((a, b) => a.centerTimeMs - b.centerTimeMs);
	const suggestions: AutoZoomSuggestion[] = [];

	for (let index = 0; index < sortedCandidates.length; index += 1) {
		const candidate = sortedCandidates[index];
		const durationByIntent =
			candidate.strength >= 3203
				? DOUBLE_CLICK_ZOOM_DURATION_MS
				: candidate.strength >= 3202
					? CONTEXT_ZOOM_DURATION_MS
					: CLICK_ZOOM_DURATION_MS;
		const duration = Math.min(defaultDuration, durationByIntent, totalMs);
		const clickTime = candidate.centerTimeMs;
		const requestedStart = clickTime - 500;
		// Shorten the hold at the clip end; never move the triggering click earlier.
		const candidateStart = Math.max(0, requestedStart, suggestions.at(-1)?.span.end ?? 0);
		let candidateEnd = Math.min(totalMs, Math.max(candidateStart + duration, (candidate.lastClickTimeMs ?? clickTime) + duration - 500));
		const nextClick = sortedCandidates[index + 1]?.centerTimeMs;
		if (nextClick !== undefined) {
			const panEnd = Math.max(candidate.lastClickTimeMs ?? clickTime, nextClick - AUTO_ZOOM_PAN_DURATION_MS);
			candidateEnd = Math.min(
				candidateEnd,
				panEnd <= candidateStart ? Math.max(candidateStart + 350, nextClick - 350) : panEnd,
			);
		}
		if (candidateEnd <= candidateStart) continue;
		const hasOverlap = reservedSpans.some(
			(span) => candidateEnd > span.start && candidateStart < span.end,
		);
		if (hasOverlap) {
			continue;
		}

		// Keep timeline bars disjoint while preserving each click's independent
		// animation anchor. Only user-created regions reserve/exclude suggestions.
		suggestions.push({
			span: { start: candidateStart, end: candidateEnd },
			focus: candidate.focus,
			anchorTimeMs: clickTime,
		});
	}

	return suggestions.sort((a, b) => a.span.start - b.span.start);
}
