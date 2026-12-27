import { expect, it } from "vitest";
import { computeFocusFromTransform, computeZoomTransform } from "./zoomTransform";
it("centers zoom inside a fixed screen panel rather than the full canvas", () => {
  const geometry = { stageSize: { width: 640, height: 360 }, baseMask: { x: 200, y: 20, width: 420, height: 320 },
    viewport: { x: 200, y: 20, width: 420, height: 320 }, zoomScale: 1.8 };
  const focus = { focusX: 410 / 640, focusY: .5 };
  const transform = computeZoomTransform({ ...geometry, ...focus });
  expect(410 * transform.scale + transform.x).toBeCloseTo(410);
  expect(180 * transform.scale + transform.y).toBeCloseTo(180);
  expect(computeFocusFromTransform({ ...geometry, ...transform })).toEqual({ cx: focus.focusX, cy: focus.focusY });
  const idle = computeZoomTransform({ ...geometry, ...focus, zoomProgress: 0 });
  expect(idle.scale).toBe(1); expect(idle.x).toBeCloseTo(0); expect(idle.y).toBeCloseTo(0);
});
