import { expect, it } from "vitest";
import { commands } from "vitest/browser";
import { FrameRenderer } from "./frameRenderer";
import { VideoExporter } from "./videoExporter";
import { computeCompositeLayout } from "../compositeLayout";
import type { WebcamLayoutPreset } from "../compositeLayout";

const presets: WebcamLayoutPreset[] = ["screen-left-webcam-right", "webcam-left-screen-right", "webcam-top-screen-bottom", "screen-top-webcam-bottom", "split-screen"];
function solidFrame(color: string, width: number, height: number) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d")!; context.fillStyle = color; context.fillRect(0, 0, width, height);
  return new VideoFrame(canvas, { timestamp: 0 });
}
for (const preset of presets) {
  it(`keeps ${preset} camera panel and gutters fixed during screen zoom`, async () => {
    const renderer = new FrameRenderer({ width: 640, height: 360, videoWidth: 320, videoHeight: 180,
      webcamSize: { width: 640, height: 480 }, webcamLayoutPreset: preset, webcamSizePreset: 30,
      wallpaper: "#202020", zoomRegions: [{ id: "zoom", startMs: 1000, endMs: 3500,
        anchorTimeMs: 1500, depth: 3, focus: { cx: .8, cy: .8 }, focusMode: "manual" }],
      padding: 0, borderRadius: 12, showShadow: false, shadowIntensity: 0, showBlur: false,
      cropRegion: { x: 0, y: 0, width: 1, height: 1 }, cursorScale: 0, platform: "win32",
    });
    const screen = solidFrame("#d24f40", 320, 180);
    const camera = solidFrame("#2266ce", 640, 480);
    const layout = computeCompositeLayout({ canvasSize: { width: 640, height: 360 },
      screenSize: { width: 320, height: 180 }, webcamSize: { width: 640, height: 480 },
      layoutPreset: preset, webcamSizePreset: 30,
    })!;
    try {
      await renderer.initialize();
      for (const [name, time] of [["normal", 0], ["zoom", 1800000]] as const) {
        const screenCopy = new VideoFrame(screen, { timestamp: time });
        const cameraCopy = new VideoFrame(camera, { timestamp: time });
        try { await renderer.renderFrame(screenCopy, time, cameraCopy); } finally { screenCopy.close(); cameraCopy.close(); }
        const canvas = renderer.getCanvas(); const context = canvas.getContext("2d")!;
        const cameraRect = layout.webcamRect!;
        const pixel = context.getImageData(Math.round(cameraRect.x + cameraRect.width / 2), Math.round(cameraRect.y + cameraRect.height / 2), 1, 1).data;
        expect(Math.abs(pixel[0] - 34)).toBeLessThan(5); expect(Math.abs(pixel[1] - 102)).toBeLessThan(5); expect(Math.abs(pixel[2] - 206)).toBeLessThan(5);
        if (preset !== "split-screen") {
          const screenRect = layout.screenRect;
          const sideBySide = preset.includes("left");
          const x = sideBySide ? screenRect.x < cameraRect.x ? (screenRect.x + screenRect.width + cameraRect.x) / 2 : (cameraRect.x + cameraRect.width + screenRect.x) / 2 : 320;
          const y = sideBySide ? 180 : screenRect.y < cameraRect.y ? (screenRect.y + screenRect.height + cameraRect.y) / 2 : (cameraRect.y + cameraRect.height + screenRect.y) / 2;
          const gutter = context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
          expect(Math.abs(gutter[0] - 32)).toBeLessThan(5); expect(Math.abs(gutter[1] - 32)).toBeLessThan(5); expect(Math.abs(gutter[2] - 32)).toBeLessThan(5);
        }
        await commands.writeFile(`../../../target/layout-verification/render-${preset}-${name}.png`, canvas.toDataURL("image/png").split(",")[1], "base64");
      }
    } finally { screen.close(); camera.close(); renderer.destroy(); }
  });
}

it.runIf(import.meta.env.VITE_TEST_LAYOUT_EXPORT === "1")("exports a real split-screen composition with the webcam intact", async () => {
  const result = await new VideoExporter({ videoUrl: "/__autozoom-layout-screen.mp4", webcamVideoUrl: "/__autozoom-layout-webcam.mp4",
    width: 640, height: 360, frameRate: 30, bitrate: 4000000, wallpaper: "#303238",
    webcamLayoutPreset: "split-screen", webcamSizePreset: 30, zoomRegions: [{ id: "zoom", startMs: 500, endMs: 2200,
      anchorTimeMs: 1000, depth: 3, focus: { cx: .65, cy: .4 }, focusMode: "manual" }],
    padding: 0, borderRadius: 0, showShadow: false, shadowIntensity: 0, showBlur: false,
    cropRegion: { x: 0, y: 0, width: 1, height: 1 }, cursorScale: 0,
  }).export();
  expect(result.success, result.error).toBe(true);
  const encoded = await new Promise<string>((resolve, reject) => { const reader = new FileReader();
    reader.onerror = () => reject(reader.error); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.readAsDataURL(result.blob!);
  });
  await commands.writeFile("../../../target/layout-verification/split-screen-export.mp4", encoded, "base64");
}, 180000);
