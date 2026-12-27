import { describe, expect, it } from "vitest";
import type { CursorTelemetryPoint } from "../types";
import {
  buildAutoZoomSuggestions,
  detectZoomDwellCandidates,
  normalizeCursorTelemetry,
} from "./zoomSuggestionUtils";
import { findDominantRegion } from "../videoPlayback/zoomRegionUtils";

it("zooms to the recorded clicks and returns to full view during a long gap", () => {
  const clicks = [
    [8186, 1256, 24], [13604, 292, 15], [15349, 376, 61],
    [24616, 524, 489], [33007, 292, 202], [38057, 519, 406], [51903, 1311, 352],
  ].map(([timeMs, x, y]) => ({ timeMs, cx: x / 1366, cy: y / 768, interactionType: "click" as const }));
  const suggestions = buildAutoZoomSuggestions({ cursorTelemetry: clicks, totalMs: 52230, existingRegions: [], defaultDurationMs: 3600 });
  expect(suggestions).toHaveLength(clicks.length);
  const regions = suggestions.map((s, index) => ({ id: String(index), startMs: s.span.start, endMs: s.span.end,
    anchorTimeMs: s.anchorTimeMs, focus: s.focus, depth: 3 as const, source: "auto" as const }));
  for (const click of clicks) {
    expect(findDominantRegion(regions, click.timeMs, { connectZooms: true }).strength).toBeGreaterThan(0.99);
  }
  expect(findDominantRegion(regions, 30000, { connectZooms: true }).strength).toBe(0);
});

describe("detectZoomDwellCandidates", () => {
  it("creates zoom candidates from click interactions while the cursor is moving", () => {
    const samples: CursorTelemetryPoint[] = normalizeCursorTelemetry(
      [
        { timeMs: 0, cx: 0.1, cy: 0.1 },
        { timeMs: 200, cx: 0.25, cy: 0.25 },
        { timeMs: 420, cx: 0.42, cy: 0.35, interactionType: "click" },
        { timeMs: 700, cx: 0.6, cy: 0.42 },
        { timeMs: 980, cx: 0.78, cy: 0.55 },
      ],
      1_000,
    );

    expect(detectZoomDwellCandidates(samples)).toEqual([
      {
        centerTimeMs: 420,
        focus: { cx: 0.42, cy: 0.35 },
        strength: 3201,
      },
    ]);
  });

  it("deduplicates clustered click interactions", () => {
    const samples: CursorTelemetryPoint[] = normalizeCursorTelemetry(
      [
        { timeMs: 0, cx: 0.1, cy: 0.1 },
        { timeMs: 500, cx: 0.5, cy: 0.5, interactionType: "click" },
        { timeMs: 610, cx: 0.51, cy: 0.5, interactionType: "mouseup" },
        { timeMs: 700, cx: 0.515, cy: 0.51, interactionType: "double-click" },
        { timeMs: 1_200, cx: 0.8, cy: 0.8, interactionType: "right-click" },
      ],
      1_500,
    );

    const candidates = detectZoomDwellCandidates(samples);

    expect(candidates.map((candidate) => candidate.centerTimeMs)).toEqual([700, 1200]);
    expect(candidates[0].focus).toEqual({ cx: 0.515, cy: 0.51 });
  });

  it("recognizes a close second click as stronger double-click intent", () => {
    const candidates = detectZoomDwellCandidates([
      { timeMs: 1_000, cx: 0.42, cy: 0.38, interactionType: "click" },
      { timeMs: 1_240, cx: 0.425, cy: 0.382, interactionType: "click" },
    ]);

    expect(candidates).toEqual([
      {
        centerTimeMs: 1_240,
        focus: { cx: 0.425, cy: 0.382 },
        strength: 3203,
      },
    ]);
  });

  it("keeps rapid clicks on separate controls as separate focus candidates", () => {
    const candidates = detectZoomDwellCandidates([
      { timeMs: 1_000, cx: 0.25, cy: 0.3, interactionType: "click" },
      { timeMs: 1_240, cx: 0.72, cy: 0.68, interactionType: "click" },
    ]);

    expect(candidates).toHaveLength(2);
    expect(candidates.map((candidate) => candidate.focus)).toEqual([
      { cx: 0.25, cy: 0.3 },
      { cx: 0.72, cy: 0.68 },
    ]);
  });

  it("preserves valid controls at the bottom of window and region captures", () => {
    expect(
      detectZoomDwellCandidates([
        { timeMs: 1_000, cx: 0.64, cy: 0.973, interactionType: "click" },
        { timeMs: 2_000, cx: 0.5, cy: 0.5, interactionType: "click" },
      ]).map((candidate) => candidate.centerTimeMs),
    ).toEqual([1_000, 2_000]);
  });

  it("does not create a second zoom for a repeated click on the same target", () => {
    expect(
      detectZoomDwellCandidates([
        { timeMs: 1_000, cx: 0.42, cy: 0.38, interactionType: "click" },
        { timeMs: 1_772, cx: 0.42, cy: 0.38, interactionType: "click" },
      ]).map((candidate) => candidate.centerTimeMs),
    ).toEqual([1_000]);
  });

  it("does not create surprise zooms from still cursor pauses", () => {
    const samples: CursorTelemetryPoint[] = normalizeCursorTelemetry(
      [
        { timeMs: 0, cx: 0.25, cy: 0.4 },
        { timeMs: 500, cx: 0.255, cy: 0.405 },
        { timeMs: 900, cx: 0.26, cy: 0.41 },
      ],
      1_000,
    );

    const candidates = detectZoomDwellCandidates(samples);

    expect(candidates).toEqual([]);
  });

  it("ignores brief stationary hovers that commonly happen over window chrome", () => {
    const candidates = detectZoomDwellCandidates([
      { timeMs: 14_500, cx: 0.925, cy: 0.02 },
      { timeMs: 14_978, cx: 0.925, cy: 0.02 },
    ]);

    expect(candidates).toEqual([]);
  });

  it("does not turn a long telemetry gap into an invented dwell", () => {
    expect(
      detectZoomDwellCandidates([
        { timeMs: 0, cx: 0.25, cy: 0.4 },
        { timeMs: 2_000, cx: 0.25, cy: 0.4 },
      ]),
    ).toEqual([]);
  });

  it("does not mistake a slow deliberate pointer traverse for a stationary dwell", () => {
    const samples: CursorTelemetryPoint[] = Array.from({ length: 6 }, (_, index) => ({
      timeMs: index * 200,
      cx: 0.2 + index * 0.01,
      cy: 0.4,
    }));

    expect(detectZoomDwellCandidates(samples)).toEqual([]);
  });

  it("ignores hidden cursor samples when detecting dwell", () => {
    expect(
      normalizeCursorTelemetry(
        [
          { timeMs: 0, cx: 0.2, cy: 0.3 },
          { timeMs: 100, cx: 0.3, cy: 0.4, visible: false },
        ],
        1_000,
      ).map(({ timeMs, cx, cy }) => ({ timeMs, cx, cy })),
    ).toEqual([{ timeMs: 0, cx: 0.2, cy: 0.3 }]);
  });
});

describe("buildAutoZoomSuggestions", () => {
	it("keeps repeated clicks covered when a different target follows quickly", () => {
		const suggestions = buildAutoZoomSuggestions({
			cursorTelemetry: [
				{ timeMs: 1000, cx: 0.2, cy: 0.3, interactionType: "click" },
				{ timeMs: 3500, cx: 0.2, cy: 0.3, interactionType: "click" },
				{ timeMs: 3700, cx: 0.8, cy: 0.7, interactionType: "click" },
			], totalMs: 10000, existingRegions: [], defaultDurationMs: 4000,
		});
		expect(suggestions).toHaveLength(2);
		expect(suggestions[0].span.end).toBeGreaterThanOrEqual(3500);
		expect(suggestions[1].anchorTimeMs).toBe(3700);
	});
	it("holds the zoom through repeated clicks on the same target", () => {
		const suggestions = buildAutoZoomSuggestions({
			cursorTelemetry: [1000, 3500, 6000].map(timeMs => ({ timeMs, cx: 0.4, cy: 0.4, interactionType: "click" as const })),
			totalMs: 12000, existingRegions: [], defaultDurationMs: 4000,
		});
		expect(suggestions).toHaveLength(1);
		expect(suggestions[0].span.end).toBeGreaterThan(6000);
	});
	it("holds a click zoom long enough to feel deliberate", () => {
		const suggestions = buildAutoZoomSuggestions({
			cursorTelemetry: [
				{ timeMs: 5_000, cx: 0.64, cy: 0.38, interactionType: "click" },
				{ timeMs: 5_100, cx: 0.65, cy: 0.39 },
			],
			totalMs: 12_000,
			existingRegions: [],
			defaultDurationMs: 6_000,
		});

		expect(suggestions).toHaveLength(1);
		expect(suggestions[0].span).toEqual({ start: 4_500, end: 7_700 });
	});

  it("does not add auto zooms to long reading dwells without clicks", () => {
    const suggestions = buildAutoZoomSuggestions({
      cursorTelemetry: [
        { timeMs: 1_000, cx: 0.64, cy: 0.38 },
        { timeMs: 1_300, cx: 0.641, cy: 0.381 },
        { timeMs: 1_600, cx: 0.642, cy: 0.382 },
        { timeMs: 1_900, cx: 0.643, cy: 0.383 },
        { timeMs: 2_200, cx: 0.644, cy: 0.384 },
        { timeMs: 2_500, cx: 0.645, cy: 0.385 },
        { timeMs: 2_800, cx: 0.644, cy: 0.384 },
        { timeMs: 3_100, cx: 0.643, cy: 0.383 },
        { timeMs: 3_400, cx: 0.642, cy: 0.382 },
        { timeMs: 3_700, cx: 0.641, cy: 0.381 },
        { timeMs: 4_000, cx: 0.64, cy: 0.38 },
        { timeMs: 4_300, cx: 0.641, cy: 0.381 },
        { timeMs: 4_600, cx: 0.642, cy: 0.382 },
        { timeMs: 4_900, cx: 0.643, cy: 0.383 },
        { timeMs: 5_200, cx: 0.644, cy: 0.384 },
        { timeMs: 5_500, cx: 0.645, cy: 0.385 },
        { timeMs: 5_800, cx: 0.644, cy: 0.384 },
        { timeMs: 6_000, cx: 0.645, cy: 0.385 },
      ],
      totalMs: 8_000,
      existingRegions: [],
      defaultDurationMs: 2_000,
    });

    expect(suggestions).toEqual([]);
  });

  it("preserves rapid clicks on separate targets as connected suggestions", () => {
    const suggestions = buildAutoZoomSuggestions({
      cursorTelemetry: [
        { timeMs: 2_000, cx: 0.2, cy: 0.3, interactionType: "click" },
        { timeMs: 3_500, cx: 0.7, cy: 0.6, interactionType: "double-click" },
      ],
      totalMs: 8_000,
      existingRegions: [],
      defaultDurationMs: 2_000,
    });

    expect(suggestions).toEqual([
      { span: { start: 1_500, end: 2_750 }, focus: { cx: 0.2, cy: 0.3 }, anchorTimeMs: 2_000 },
      { span: { start: 3_000, end: 5_000 }, focus: { cx: 0.7, cy: 0.6 }, anchorTimeMs: 3_500 },
    ]);
  });

  it("ends the outgoing zoom early enough to pan before the next click lands", () => {
    const suggestions = buildAutoZoomSuggestions({
      cursorTelemetry: [
        { timeMs: 10_000, cx: 0.2, cy: 0.3, interactionType: "click" },
        { timeMs: 12_101, cx: 0.7, cy: 0.6, interactionType: "click" },
      ],
      totalMs: 20_000,
      existingRegions: [],
      defaultDurationMs: 3_600,
    });

    expect(suggestions.map(({ span }) => span)).toEqual([
      { start: 9_500, end: 11_351 },
      { start: 11_601, end: 14_801 },
    ]);
  });

  it("clamps suggestions to clip edges and skips existing-region overlaps", () => {
    const suggestions = buildAutoZoomSuggestions({
      cursorTelemetry: [
        { timeMs: 0, cx: 0.2, cy: 0.3, interactionType: "click" },
        { timeMs: 4_000, cx: 0.5, cy: 0.5, interactionType: "click" },
        { timeMs: 10_000, cx: 0.8, cy: 0.7, interactionType: "click" },
      ],
      totalMs: 10_000,
      existingRegions: [{ startMs: 3_500, endMs: 4_500 }],
      defaultDurationMs: 2_000,
    });

    expect(suggestions).toEqual([
      { span: { start: 0, end: 2_000 }, focus: { cx: 0.2, cy: 0.3 }, anchorTimeMs: 0 },
      { span: { start: 9_500, end: 10_000 }, focus: { cx: 0.8, cy: 0.7 }, anchorTimeMs: 10_000 },
    ]);
  });

  it("returns accepted suggestions in chronological order after intent ranking", () => {
    const suggestions = buildAutoZoomSuggestions({
      cursorTelemetry: [
        { timeMs: 1_000, cx: 0.2, cy: 0.3, interactionType: "click" },
        { timeMs: 8_000, cx: 0.8, cy: 0.7, interactionType: "double-click" },
      ],
      totalMs: 10_000,
      existingRegions: [],
      defaultDurationMs: 2_000,
    });

    expect(suggestions.map((suggestion) => suggestion.span.start)).toEqual([500, 7_500]);
  });
});

it("retains separate rapid clicks and exact end-of-clip anchors", () => {
  const rapid = buildAutoZoomSuggestions({ cursorTelemetry: [
    { timeMs: 1000, cx: 0.3, cy: 0.4, interactionType: "click" },
    { timeMs: 1240, cx: 0.7, cy: 0.5, interactionType: "click" },
  ], totalMs: 20000, existingRegions: [], defaultDurationMs: 4000 });
  expect(rapid.map(region => region.anchorTimeMs)).toEqual([1000, 1240]);
  expect(rapid[1].span.start).toBeGreaterThanOrEqual(rapid[0].span.end);
  const tail = buildAutoZoomSuggestions({ cursorTelemetry: [
    { timeMs: 19800, cx: 0.7, cy: 0.96, interactionType: "click" },
  ], totalMs: 20000, existingRegions: [], defaultDurationMs: 4000 });
  expect(tail[0]).toMatchObject({ span: { start: 19300, end: 20000 }, anchorTimeMs: 19800 });
});
