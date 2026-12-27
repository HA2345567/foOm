// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { layoutVideoContent } from "./layoutUtils";
import type { WebcamLayoutPreset } from "@/lib/compositeLayout";

function fixture(preset: WebcamLayoutPreset, source = { width: 1920, height: 1080 }) {
  const container = document.createElement("div");
  Object.defineProperties(container, { clientWidth: { value: 640 }, clientHeight: { value: 360 } });
  const sprite = { scale: { set: vi.fn() }, position: { set: vi.fn() } };
  const result = layoutVideoContent({ container,
    app: { renderer: { resize: vi.fn() }, canvas: { style: {} } }, videoSprite: sprite,
    maskGraphics: { clear: vi.fn(), roundRect: vi.fn(), fill: vi.fn() },
    videoElement: { videoWidth: source.width, videoHeight: source.height },
    webcamDimensions: { width: 640, height: 480 }, webcamLayoutPreset: preset, webcamSizePreset: 30,
    padding: 20,
  } as unknown as Parameters<typeof layoutVideoContent>[0]);
  return { result: result!, container, sprite };
}

describe("framed layout source fitting", () => {
  for (const preset of ["screen-left-webcam-right", "webcam-left-screen-right", "webcam-top-screen-bottom", "screen-top-webcam-bottom"] as const) {
    for (const source of [{ width: 1920, height: 1080 }, { width: 1080, height: 1920 }]) {
      it(`keeps the complete ${source.width}x${source.height} screen in ${preset}`, () => {
        const { result, container } = fixture(preset, source);
        expect(result.baseScale * source.width).toBeLessThanOrEqual(result.maskRect.width + .01);
        expect(result.baseScale * source.height).toBeLessThanOrEqual(result.maskRect.height + .01);
        expect(container.style.clipPath).toContain("inset(");
      });
    }
  }
  it("fills the new split screen panel while preserving the source aspect ratio", () => {
    const { result } = fixture("split-screen");
    expect(result.baseScale * 1920).toBeGreaterThanOrEqual(result.maskRect.width - .01);
    expect(result.baseScale * 1080).toBeGreaterThanOrEqual(result.maskRect.height - .01);
  });
  it("leaves the overlay free to zoom over the canvas", () => {
    expect(fixture("picture-in-picture").container.style.clipPath).toBe("");
  });
});
