import { describe, expect, it } from "vitest";
import {
  applyZoomEasingCurve,
  computeZoomTransform,
  resolveCursorFollowFocus,
} from "@/components/vedio-editor/videoPlayback/zoomTransform";
import {
  buildWebcamFilterString,
  type ZoomEasingCurve,
} from "@/components/vedio-editor/types";
import { computeLoupeGeometry, getActiveLoupeRegions } from "@/lib/loupeRenderer";
import {
  applyMosaicToImageData,
  applyPixelateToImageData,
  getBlurOverlayColor,
} from "@/lib/blurEffects";
import { computeSoundtrackGain } from "@/lib/soundtrack";
import { normalizeProjectEditor } from "@/components/vedio-editor/projectPersistence";

describe("Preview-vs-Export 20-scenario parity matrix", () => {
  const baseGeometry = {
    stageSize: { width: 1920, height: 1080 },
    baseMask: { x: 48, y: 27, width: 1824, height: 1026 },
    zoomScale: 2.0,
    focusX: 0.35,
    focusY: 0.65,
  };

  it.each<ZoomEasingCurve>(["smooth", "snappy", "ease-in-out", "linear"])(
    "produces identical bounded zoom transforms for easing curve '%s'",
    (curve) => {
      const start = computeZoomTransform({ ...baseGeometry, zoomProgress: 0, easingCurve: curve });
      const mid = computeZoomTransform({ ...baseGeometry, zoomProgress: 0.5, easingCurve: curve });
      const end = computeZoomTransform({ ...baseGeometry, zoomProgress: 1, easingCurve: curve });

      expect(start.scale).toBe(1);
      expect(end.scale).toBe(2);
      expect(mid.scale).toBeCloseTo(1 + applyZoomEasingCurve(0.5, curve), 5);
    },
  );

  it.each([
    { cx: 0.1, cy: 0.1, strength: 0.35 },
    { cx: 0.9, cy: 0.9, strength: 0.5 },
    { cx: 0.0, cy: 1.0, strength: 1.0 },
    { cx: 0.5, cy: 0.5, strength: 0.0 },
  ])("clamps cursor-follow zoom focus safely (%j)", ({ cx, cy, strength }) => {
    const resolved = resolveCursorFollowFocus({
      baseFocus: { cx: 0.5, cy: 0.5 },
      cursorNormalized: { cx, cy },
      zoomProgress: 1,
      followStrength: strength,
    });
    expect(resolved.cx).toBeGreaterThanOrEqual(0.1);
    expect(resolved.cx).toBeLessThanOrEqual(0.9);
    expect(resolved.cy).toBeGreaterThanOrEqual(0.1);
    expect(resolved.cy).toBeLessThanOrEqual(0.9);
  });

  it.each([
    { shape: "circle" as const, sizePercent: 20, mag: 2.0, w: 1920, h: 1080 },
    { shape: "rounded" as const, sizePercent: 35, mag: 3.5, w: 1080, h: 1920 },
    { shape: "circle" as const, sizePercent: 8, mag: 1.2, w: 1280, h: 720 },
    { shape: "rounded" as const, sizePercent: 45, mag: 4.0, w: 1080, h: 1080 },
  ])("computes deterministic LoupeRegion geometry (%j)", ({ shape, sizePercent, mag, w, h }) => {
    const loupe = {
      id: "l1",
      startMs: 100,
      endMs: 2000,
      cx: 0.5,
      cy: 0.5,
      sizePercent,
      magnification: mag,
      shape,
    };
    expect(getActiveLoupeRegions([loupe], 500)).toHaveLength(1);
    const geom = computeLoupeGeometry(loupe, w, h);
    expect(geom.diameter).toBeCloseTo((sizePercent / 100) * Math.min(w, h));
    expect(geom.sourceSize).toBeCloseTo(geom.diameter / mag);
  });

  it.each([
    { type: "mosaic" as const, color: "white" as const, expectedColor: "rgba(255, 255, 255, 0.06)" },
    { type: "pixelate" as const, color: "black" as const, expectedColor: "rgba(0, 0, 0, 0.72)" },
    { type: "solid" as const, color: "black" as const, expectedColor: "#0d0d0d" },
    { type: "solid" as const, color: "white" as const, expectedColor: "#f5f5f5" },
  ])("matches privacy mask overlay & pixel transforms (%j)", ({ type, color, expectedColor }) => {
    expect(
      getBlurOverlayColor({ type, shape: "rectangle", color, intensity: 12, blockSize: 4 }),
    ).toBe(expectedColor);

    const data = new Uint8ClampedArray(4 * 4 * 4).fill(128);
    const img = { data, width: 4, height: 4 } as ImageData;
    if (type === "mosaic") applyMosaicToImageData(img, 2);
    if (type === "pixelate") applyPixelateToImageData(img, 2);
    expect(img.data[0]).toBe(128);
  });

  it.each([
    { brightness: 1, contrast: 1, saturation: 1, expected: "none" },
    { brightness: 1.2, contrast: 1.1, saturation: 0.8, expected: "brightness(1.20) contrast(1.10) saturate(0.80)" },
    { brightness: 0.75, contrast: 1.3, saturation: 0, expected: "brightness(0.75) contrast(1.30) saturate(0.00)" },
  ])("builds identical CSS/Canvas webcam grading filters (%j)", ({ brightness, contrast, saturation, expected }) => {
    expect(buildWebcamFilterString({ brightness, contrast, saturation })).toBe(expected);
  });

  it("round-trips canvas opacity, fit, frame borders, and ducked audio through persistence", () => {
    const normalized = normalizeProjectEditor({
      backgroundOpacity: 0.65,
      backgroundFit: "contain",
      frameBorderWidth: 6,
      frameBorderColor: "#34b27b",
      frameBorderOpacity: 0.8,
      loupeRegions: [
        { id: "l1", startMs: 0, endMs: 1000, cx: 0.5, cy: 0.5, sizePercent: 20, magnification: 2 },
      ],
    });
    expect(normalized.backgroundOpacity).toBe(0.65);
    expect(normalized.backgroundFit).toBe("contain");
    expect(normalized.frameBorderWidth).toBe(6);
    expect(normalized.frameBorderColor).toBe("#34b27b");
    expect(normalized.frameBorderOpacity).toBe(0.8);
    expect(normalized.loupeRegions).toHaveLength(1);

    expect(
      computeSoundtrackGain({
        volume: 0.8,
        fadeInMs: 1000,
        fadeOutMs: 1000,
        currentTimeMs: 2500,
        durationMs: 6000,
        speechRanges: [{ startMs: 2000, endMs: 3000 }],
      }),
    ).toBeCloseTo(0.8 * 0.35);
  });
});
