import { describe, expect, it } from "vitest";
import { computeLoupeGeometry, getActiveLoupeRegions } from "./loupeRenderer";

describe("loupeRenderer", () => {
  it("filters active loupes by timeMs", () => {
    const loupes = [
      { id: "l1", startMs: 1000, endMs: 3000, cx: 0.5, cy: 0.5, sizePercent: 20, magnification: 2 },
      { id: "l2", startMs: 4000, endMs: 6000, cx: 0.2, cy: 0.2, sizePercent: 25, magnification: 2.5 },
    ];
    expect(getActiveLoupeRegions(loupes, 1500).map((l) => l.id)).toEqual(["l1"]);
    expect(getActiveLoupeRegions(loupes, 3000)).toEqual([]);
  });

  it("computes clamped source crop and lens geometry", () => {
    const geom = computeLoupeGeometry(
      { id: "l1", startMs: 0, endMs: 1000, cx: 0.5, cy: 0.5, sizePercent: 20, magnification: 2 },
      1000,
      500,
    );
    expect(geom.diameter).toBe(100);
    expect(geom.radius).toBe(50);
    expect(geom.sourceSize).toBe(50);
    expect(geom.sourceX).toBe(475);
    expect(geom.sourceY).toBe(225);
  });
});
