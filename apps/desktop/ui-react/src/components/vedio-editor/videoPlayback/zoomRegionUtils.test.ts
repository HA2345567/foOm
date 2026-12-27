import { describe, expect, it } from "vitest";
import { TRANSITION_WINDOW_MS, ZOOM_IN_TRANSITION_WINDOW_MS } from "./constants";
import { computeRegionStrength, findDominantRegion } from "./zoomRegionUtils";

describe("autozoom exit motion", () => {
	it("preserves the click anchor and fixed focus after editing zoom settings", () => {
		const region = { id: "edited", startMs: 1500, endMs: 4000, anchorTimeMs: 2300,
			depth: 3 as const, focus: { cx: 0.4, cy: 0.4 }, focusMode: "auto" as const,
			followCursor: false, source: "manual" as const };
		expect(computeRegionStrength(region, 2300)).toBe(1);
		expect(computeRegionStrength(region, 2000)).toBeLessThan(1);
		const result = findDominantRegion([region], 2500, { cursorTelemetry: [{ timeMs: 2500, cx: 0.8, cy: 0.8 }] });
		expect(result.region?.focus.cx).toBeCloseTo(0.4);
	});
	it("eases out of a zoom without a first-frame scale jump", () => {
		const region = {
			id: "auto-1",
			startMs: 1000,
			endMs: 2500,
			depth: 3 as const,
			focus: { cx: 0.5, cy: 0.5 },
		};
		expect(computeRegionStrength(region, region.endMs)).toBe(1);
		expect(computeRegionStrength(region, region.endMs + 1000 / 60)).toBeGreaterThan(0.998);
		expect(computeRegionStrength(region, region.endMs + TRANSITION_WINDOW_MS)).toBe(0);
	});

	it("eases into a zoom without a first-frame scale jump", () => {
		const region = {
			id: "auto-2",
			startMs: 1500,
			endMs: 3000,
			depth: 3 as const,
			focus: { cx: 0.5, cy: 0.5 },
		};
		const leadInStart = region.startMs + 500 - ZOOM_IN_TRANSITION_WINDOW_MS;
		expect(computeRegionStrength(region, leadInStart)).toBe(0);
		expect(computeRegionStrength(region, leadInStart + 1000 / 60)).toBeLessThan(0.002);
		expect(computeRegionStrength(region, region.startMs + 500)).toBe(1);
	});

	it("lands an auto zoom at its click time", () => {
		const region = {
			id: "auto-click",
			startMs: 4_500,
			endMs: 7_700,
			depth: 3 as const,
			focus: { cx: 0.64, cy: 0.38 },
			source: "auto" as const,
		};
		expect(computeRegionStrength(region, 4_500)).toBeGreaterThan(0.3);
		expect(computeRegionStrength(region, 4_500)).toBeLessThan(0.5);
		expect(computeRegionStrength(region, 5_000)).toBe(1);
	});

	it("keeps auto-generated zoom focus anchored to its click while the cursor moves", () => {
		const region = {
			id: "auto-anchor",
			startMs: 1_000,
			endMs: 3_000,
			depth: 3 as const,
			focus: { cx: 0.5, cy: 0.5 },
			focusMode: "auto" as const,
			source: "auto" as const,
		};
		const result = findDominantRegion([region], 2_000, {
			cursorTelemetry: [
				{ timeMs: 1_000, cx: 0.5, cy: 0.5 },
				{ timeMs: 2_000, cx: 0.8, cy: 0.7 },
			],
		});
		expect(result.region?.focus.cx).toBeCloseTo(0.5);
		expect(result.region?.focus.cy).toBeCloseTo(0.5);
	});
});

it("has a continuous envelope even when a region ends before the usual landing", () => {
  const region = { id: "short", startMs: 500, endMs: 800, depth: 3 as const, focus: { cx: 0.5, cy: 0.5 } };
  for (let t = 0; t < 2500; t += 1) {
    expect(Math.abs(computeRegionStrength(region, t + 1) - computeRegionStrength(region, t))).toBeLessThan(0.002);
  }
});

it("connects a rapid click burst between its anchors without skipping either target", () => {
  const regions = [
    { id: "a", startMs: 500, endMs: 1000, anchorTimeMs: 1000, depth: 3 as const, focus: { cx: 0.3, cy: 0.4 }, source: "auto" as const },
    { id: "b", startMs: 740, endMs: 3940, anchorTimeMs: 1240, depth: 3 as const, focus: { cx: 0.7, cy: 0.5 }, source: "auto" as const },
  ];
  expect(findDominantRegion(regions, 1000, { connectZooms: true }).region?.focus.cx).toBeCloseTo(0.3);
  expect(findDominantRegion(regions, 1240, { connectZooms: true }).region?.focus.cx).toBeCloseTo(0.7);
});

it("holds the current target until its final repeated click before panning", () => {
  const regions = [
    { id: "a", startMs: 500, endMs: 3500, anchorTimeMs: 1000, depth: 3 as const, focus: { cx: 0.3, cy: 0.4 }, source: "auto" as const },
    { id: "b", startMs: 3500, endMs: 6900, anchorTimeMs: 3700, depth: 3 as const, focus: { cx: 0.7, cy: 0.5 }, source: "auto" as const },
  ];
  expect(findDominantRegion(regions, 3500, { connectZooms: true }).region?.focus.cx).toBeCloseTo(0.3);
  expect(findDominantRegion(regions, 3700, { connectZooms: true }).region?.focus.cx).toBeCloseTo(0.7);
});
