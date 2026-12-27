import { describe, expect, it } from "vitest";
import { applyRippleShift } from "./rippleUtils";
import { DEFAULT_ANNOTATION_POSITION, DEFAULT_ANNOTATION_STYLE } from "../types";

const baseAnnotation = (id: string, startMs: number, endMs: number) => ({
  id,
  startMs,
  endMs,
  type: "text" as const,
  content: id,
  position: DEFAULT_ANNOTATION_POSITION,
  size: { width: 20, height: 10 },
  style: DEFAULT_ANNOTATION_STYLE,
  zIndex: 1,
});

describe("applyRippleShift", () => {
  it("shifts downstream regions earlier when a trim is deleted", () => {
    const result = applyRippleShift(
      {
        trimRegions: [
          { id: "t1", startMs: 1000, endMs: 2000 },
          { id: "t2", startMs: 4000, endMs: 5000 },
        ],
        zoomRegions: [
          { id: "z1", startMs: 500, endMs: 900, depth: 2, focus: { cx: 0.5, cy: 0.5 } },
          { id: "z2", startMs: 3000, endMs: 4000, depth: 2, focus: { cx: 0.5, cy: 0.5 } },
        ],
        speedRegions: [{ id: "s1", startMs: 6000, endMs: 7000, speed: 1.5 }],
        annotationRegions: [baseAnnotation("a1", 2500, 3500)],
        blurRegions: [],
      },
      2000,
      -1000,
      10000,
      "t1",
    );

    expect(result.zoomRegions[0].startMs).toBe(500);
    expect(result.zoomRegions[1]).toMatchObject({ startMs: 2000, endMs: 3000 });
    expect(result.trimRegions[1]).toMatchObject({ startMs: 3000, endMs: 4000 });
    expect(result.speedRegions[0]).toMatchObject({ startMs: 5000, endMs: 6000 });
    expect(result.annotationRegions[0]).toMatchObject({ startMs: 1500, endMs: 2500 });
  });
});
