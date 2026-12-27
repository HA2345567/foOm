import { describe, expect, it } from "vitest";
import { computeCompositeLayout, reactiveWebcamScale, resolveCameraLayoutAtTime } from "./compositeLayout";

describe("reactiveWebcamScale", () => {
  it("keeps the webcam pinned and legible while auto-zoom increases", () => {
    expect(reactiveWebcamScale(1)).toBe(1);
    expect(reactiveWebcamScale(1.5)).toBeCloseTo(1 / Math.sqrt(1.5));
    expect(reactiveWebcamScale(3)).toBe(0.72);
    expect(reactiveWebcamScale(6)).toBe(0.72);
  });
});

describe("computeCompositeLayout", () => {
  it("anchors the overlay in the lower-right corner", () => {
    const layout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize: { width: 1280, height: 720 },
    });

    expect(layout).not.toBeNull();
    expect(layout!.webcamRect).not.toBeNull();
    expect(layout!.webcamRect!.x + layout!.webcamRect!.width).toBeLessThanOrEqual(1920);
    expect(layout!.webcamRect!.y + layout!.webcamRect!.height).toBeLessThanOrEqual(1080);
    expect(layout!.webcamRect!.x).toBeGreaterThan(1920 / 2);
    expect(layout!.webcamRect!.y).toBeGreaterThan(1080 / 2);
  });

  it("scales small screen content up to the export canvas when no padding is applied", () => {
    const layout = computeCompositeLayout({
      canvasSize: { width: 1280, height: 720 },
      screenSize: { width: 854, height: 480 },
    });

    expect(layout).not.toBeNull();
    expect(layout!.screenRect).toEqual({
      x: 0,
      y: 0,
      width: 1280,
      height: 720,
    });
  });

  it("keeps the overlay within the configured stage fraction while preserving aspect ratio", () => {
    const layout = computeCompositeLayout({
      canvasSize: { width: 1280, height: 720 },
      screenSize: { width: 1280, height: 720 },
      webcamSize: { width: 1920, height: 1080 },
    });

    const refDim = Math.sqrt(1280 * 720);
    const defaultFraction = 17 / 100; // DEFAULT_WEBCAM_SIZE_PRESET = 17
    expect(layout).not.toBeNull();
    expect(layout!.webcamRect).not.toBeNull();
    expect(layout!.webcamRect!.width).toBeLessThanOrEqual(Math.round(refDim * defaultFraction) + 1);
    expect(layout!.webcamRect!.height).toBeLessThanOrEqual(
      Math.round(refDim * defaultFraction) + 1,
    );
    expect(
      Math.abs(layout!.webcamRect!.width * 1080 - layout!.webcamRect!.height * 1920),
    ).toBeLessThanOrEqual(1920);
  });

  it("produces consistent webcam size across landscape and portrait aspect ratios", () => {
    const webcamSize = { width: 1280, height: 720 };
    const landscape = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize,
      webcamSizePreset: 50,
    });
    const portrait = computeCompositeLayout({
      canvasSize: { width: 1080, height: 1920 },
      screenSize: { width: 1080, height: 1920 },
      webcamSize,
      webcamSizePreset: 50,
    });

    expect(landscape).not.toBeNull();
    expect(portrait).not.toBeNull();
    // Same total pixel count — webcam area should be comparable
    const landscapeArea = landscape!.webcamRect!.width * landscape!.webcamRect!.height;
    const portraitArea = portrait!.webcamRect!.width * portrait!.webcamRect!.height;
    expect(landscapeArea).toBe(portraitArea);
  });

  it("scales the webcam proportionally as webcamSizePreset increases", () => {
    const canvasSize = { width: 1920, height: 1080 };
    const screenSize = { width: 1920, height: 1080 };
    const webcamSize = { width: 1280, height: 720 };

    const small = computeCompositeLayout({
      canvasSize,
      screenSize,
      webcamSize,
      webcamSizePreset: 10,
    });
    const medium = computeCompositeLayout({
      canvasSize,
      screenSize,
      webcamSize,
      webcamSizePreset: 25,
    });
    const large = computeCompositeLayout({
      canvasSize,
      screenSize,
      webcamSize,
      webcamSizePreset: 50,
    });

    expect(small!.webcamRect!.width).toBeLessThan(medium!.webcamRect!.width);
    expect(medium!.webcamRect!.width).toBeLessThan(large!.webcamRect!.width);
    expect(small!.webcamRect!.height).toBeLessThan(medium!.webcamRect!.height);
    expect(medium!.webcamRect!.height).toBeLessThan(large!.webcamRect!.height);
  });

  it("clamps webcamSizePreset to the valid range (10–50)", () => {
    const canvasSize = { width: 1920, height: 1080 };
    const screenSize = { width: 1920, height: 1080 };
    const webcamSize = { width: 1280, height: 720 };

    const atMin = computeCompositeLayout({
      canvasSize,
      screenSize,
      webcamSize,
      webcamSizePreset: 10,
    });
    const belowMin = computeCompositeLayout({
      canvasSize,
      screenSize,
      webcamSize,
      webcamSizePreset: 1,
    });
    const atMax = computeCompositeLayout({
      canvasSize,
      screenSize,
      webcamSize,
      webcamSizePreset: 50,
    });
    const aboveMax = computeCompositeLayout({
      canvasSize,
      screenSize,
      webcamSize,
      webcamSizePreset: 100,
    });

    // Values below 10 should clamp to 10
    expect(belowMin!.webcamRect!.width).toBe(atMin!.webcamRect!.width);
    expect(belowMin!.webcamRect!.height).toBe(atMin!.webcamRect!.height);
    // Values above 50 should clamp to 50
    expect(aboveMax!.webcamRect!.width).toBe(atMax!.webcamRect!.width);
    expect(aboveMax!.webcamRect!.height).toBe(atMax!.webcamRect!.height);
  });

  it("snaps rounding-only source aspect gaps to the full canvas", () => {
    const layout = computeCompositeLayout({
      canvasSize: { width: 319, height: 199 },
      maxContentSize: { width: 319, height: 199 },
      screenSize: { width: 1680, height: 1050 },
    });

    expect(layout?.screenRect).toEqual({
      x: 0,
      y: 0,
      width: 319,
      height: 199,
    });
  });

  it("centers the combined screen and webcam stack in vertical stack mode", () => {
    const layout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      maxContentSize: { width: 1536, height: 864 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize: { width: 1280, height: 720 },
      layoutPreset: "vertical-stack",
    });

    expect(layout).not.toBeNull();
    // Webcam is content-width at the bottom
    expect(layout!.webcamRect).not.toBeNull();
    expect(layout!.webcamRect!.x).toBe(192);
    expect(layout!.webcamRect!.y).toBe(756);
    expect(layout!.webcamRect!.width).toBe(1536);
    expect(layout!.webcamRect!.borderRadius).toBe(0);
    // Screen fills remaining space at the top (cover mode)
    expect(layout!.screenRect.x).toBe(192);
    expect(layout!.screenRect.y).toBe(108);
    expect(layout!.screenRect.width).toBe(1536);
    expect(layout!.screenCover).toBe(false);
  });

  it("supports the four side-by-side and stacked webcam layouts", () => {
    const base = {
      canvasSize: { width: 1920, height: 1080 },
      maxContentSize: { width: 1536, height: 864 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize: { width: 1280, height: 720 },
    };

    const right = computeCompositeLayout({ ...base, layoutPreset: "screen-left-webcam-right" });
    const left = computeCompositeLayout({ ...base, layoutPreset: "webcam-left-screen-right" });
    const top = computeCompositeLayout({ ...base, layoutPreset: "webcam-top-screen-bottom" });
    const bottom = computeCompositeLayout({ ...base, layoutPreset: "screen-top-webcam-bottom" });

    expect(right?.webcamRect?.x).toBeGreaterThan(right?.screenRect.x ?? 0);
    expect(left?.webcamRect?.x).toBeLessThan(left?.screenRect.x ?? 0);
    expect(top?.webcamRect?.y).toBeLessThan(top?.screenRect.y ?? 0);
    expect(bottom?.webcamRect?.y).toBeGreaterThan(bottom?.screenRect.y ?? 0);
    expect(right?.screenCover).toBe(false);
    expect(left?.screenCover).toBe(false);
    expect(top?.screenCover).toBe(false);
    expect(bottom?.screenCover).toBe(false);
  });

  it("keeps the screen full-canvas and omits the webcam when dimensions are unavailable in stack mode", () => {
    const layout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      maxContentSize: { width: 1536, height: 864 },
      screenSize: { width: 1920, height: 1080 },
      layoutPreset: "vertical-stack",
    });

    expect(layout).not.toBeNull();
    expect(layout?.screenRect).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
    });
    expect(layout?.webcamRect).toBeNull();
    expect(layout?.screenCover).toBe(false);
  });

  it("centers and scales the screen using maxContentSize in other stack modes when webcam is absent", () => {
    const layout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      maxContentSize: { width: 1536, height: 864 },
      screenSize: { width: 1920, height: 1080 },
      layoutPreset: "webcam-top-screen-bottom",
    });

    expect(layout).not.toBeNull();
    expect(layout?.screenRect).toEqual({
      x: 192,
      y: 108,
      width: 1536,
      height: 864,
    });
    expect(layout?.webcamRect).toBeNull();
  });

  it("uses a 2:1 split layout in dual frame mode", () => {
    const layout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      maxContentSize: { width: 1536, height: 864 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize: { width: 1280, height: 720 },
      layoutPreset: "dual-frame",
    });

    expect(layout).not.toBeNull();
    expect(layout?.webcamRect).not.toBeNull();
    expect(layout?.screenRect.y).toBe(108);
    expect(layout?.screenRect.height).toBe(864);
    expect(layout?.screenBorderRadius).toBe(layout?.webcamRect?.borderRadius);
    expect(layout?.webcamRect?.y).toBe(108);
    expect(layout?.webcamRect?.height).toBe(864);
    expect(layout?.webcamRect?.x).toBeGreaterThan(layout?.screenRect.x ?? 0);
    expect(
      Math.abs((layout?.screenRect.width ?? 0) - 2 * (layout?.webcamRect?.width ?? 0)),
    ).toBeLessThanOrEqual(1);
    expect(layout?.screenCover).toBe(false);
  });

  it("forces circular and square masks to use square dimensions", () => {
    const circularLayout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize: { width: 1280, height: 720 },
      webcamMaskShape: "circle",
    });
    const squareLayout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize: { width: 1280, height: 720 },
      webcamMaskShape: "square",
    });

    expect(circularLayout?.webcamRect).not.toBeNull();
    expect(squareLayout?.webcamRect).not.toBeNull();
    expect(circularLayout?.webcamRect?.width).toBe(circularLayout?.webcamRect?.height);
    expect(squareLayout?.webcamRect?.width).toBe(squareLayout?.webcamRect?.height);
    expect(circularLayout?.webcamRect?.maskShape).toBe("circle");
    expect(squareLayout?.webcamRect?.maskShape).toBe("square");
  });

  it("applies larger rounding for the rounded webcam mask", () => {
    const roundedLayout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize: { width: 1280, height: 720 },
      webcamMaskShape: "rounded",
    });
    const rectangleLayout = computeCompositeLayout({
      canvasSize: { width: 1920, height: 1080 },
      screenSize: { width: 1920, height: 1080 },
      webcamSize: { width: 1280, height: 720 },
      webcamMaskShape: "rectangle",
    });

    expect(roundedLayout?.webcamRect).not.toBeNull();
    expect(rectangleLayout?.webcamRect).not.toBeNull();
    expect(roundedLayout?.webcamRect?.borderRadius).toBeGreaterThan(
      rectangleLayout?.webcamRect?.borderRadius ?? 0,
    );
    expect(roundedLayout?.webcamRect?.maskShape).toBe("rounded");
  });
});

it("uses a seamless 70/30 split and supports real camera-cutout overlay", () => {
  const params = { canvasSize: { width: 1600, height: 900 }, screenSize: { width: 1920, height: 1080 }, webcamSize: { width: 640, height: 480 } };
  const layout = computeCompositeLayout({ ...params, layoutPreset: "split-screen", webcamSizePreset: 30 })!;
  expect(layout.screenRect.width).toBe(1120);
  expect(layout.webcamRect!.x).toBe(1120);
  expect(layout.webcamRect!.width).toBe(480);
  expect(layout.screenCover).toBe(true);
  expect(layout.webcamRect!.borderRadius).toBe(0);

  const cutout = computeCompositeLayout({ ...params, layoutPreset: "camera-cutout", webcamSizePreset: 30 })!;
  expect(cutout.webcamCutout).toBe(true);
  expect(cutout.webcamRect!.borderRadius).toBe(0);
  expect(cutout.screenRect.width).toBe(1600);
});

it("interpolates camera layout transitions smoothly across timeline regions", () => {
  const regions = [
    { id: "r1", startMs: 1000, endMs: 3000, layoutPreset: "split-screen" as const, webcamSizePreset: 30 },
  ];
  const base = {
    regions,
    fallback: { layoutPreset: "picture-in-picture" as const, webcamMaskShape: "circle" as const, webcamSizePreset: 25, webcamPosition: null },
    canvasSize: { width: 1600, height: 900 },
    screenSize: { width: 1920, height: 1080 },
    webcamSize: { width: 640, height: 480 },
  };
  const before = resolveCameraLayoutAtTime({ ...base, timeMs: 500 });
  const mid = resolveCameraLayoutAtTime({ ...base, timeMs: 1140 });
  const settled = resolveCameraLayoutAtTime({ ...base, timeMs: 1500 });
  expect(before.activeConfig.layoutPreset).toBe("picture-in-picture");
  expect(settled.activeConfig.layoutPreset).toBe("split-screen");
  expect(mid.layout!.screenRect.width).toBeGreaterThan(settled.layout!.screenRect.width);
  expect(mid.layout!.screenRect.width).toBeLessThan(before.layout!.screenRect.width);
});
it("resizes the camera panel in the four framed layouts", () => {
  for (const preset of ["screen-left-webcam-right", "webcam-left-screen-right", "webcam-top-screen-bottom", "screen-top-webcam-bottom"] as const) {
    const params = { canvasSize: { width: 1600, height: 900 }, screenSize: { width: 1920, height: 1080 }, webcamSize: { width: 640, height: 480 }, layoutPreset: preset };
    const small = computeCompositeLayout({ ...params, webcamSizePreset: 20 })!.webcamRect!;
    const big = computeCompositeLayout({ ...params, webcamSizePreset: 40 })!.webcamRect!;
    expect(big.width * big.height).toBeGreaterThan(small.width * small.height);
  }
});
