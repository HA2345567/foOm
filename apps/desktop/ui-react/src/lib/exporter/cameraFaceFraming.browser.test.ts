import { expect, it } from 'vitest';
import { FrameRenderer } from './frameRenderer';
import { computeCompositeLayout } from '../compositeLayout';

it('uses saved face framing in exported camera pixels at the source timestamp', async () => {
  const renderer = new FrameRenderer({ width: 640, height: 360, videoWidth: 320, videoHeight: 180,
    webcamSize: { width: 320, height: 180 }, webcamLayoutPreset: 'picture-in-picture', webcamMaskShape: 'square', webcamSizePreset: 25,
    webcamFaceTrack: [{ timeMs: 0, cx: 0, cy: .5 }, { timeMs: 1000, cx: 1, cy: .5 }],
    wallpaper: '#202020', zoomRegions: [], padding: 0, borderRadius: 0, showShadow: false, shadowIntensity: 0, showBlur: false,
    cropRegion: { x: 0, y: 0, width: 1, height: 1 }, cursorScale: 0, platform: 'win32' });
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 320; screenCanvas.height = 180;
  const cameraCanvas = document.createElement('canvas'); cameraCanvas.width = 320; cameraCanvas.height = 180;
  const cameraContext = cameraCanvas.getContext('2d')!;
  cameraContext.fillStyle = '#ff0000'; cameraContext.fillRect(0, 0, 160, 180);
  cameraContext.fillStyle = '#0000ff'; cameraContext.fillRect(160, 0, 160, 180);
  const rect = computeCompositeLayout({ canvasSize: { width: 640, height: 360 }, screenSize: { width: 320, height: 180 },
    webcamSize: { width: 320, height: 180 }, layoutPreset: 'picture-in-picture', webcamMaskShape: 'square', webcamSizePreset: 25 })!.webcamRect!;
  try {
    await renderer.initialize();
    for (const timeMs of [0, 1000, 0]) {
      const screen = new VideoFrame(screenCanvas, { timestamp: timeMs * 1000 });
      const camera = new VideoFrame(cameraCanvas, { timestamp: timeMs * 1000 });
      try { await renderer.renderFrame(screen, timeMs * 1000, camera); } finally { screen.close(); camera.close(); }
      const pixel = renderer.getCanvas().getContext('2d')!.getImageData(Math.floor(rect.x + rect.width / 2), Math.floor(rect.y + rect.height / 2), 1, 1).data;
      expect(pixel[timeMs === 0 ? 0 : 2]).toBeGreaterThan(240);
      expect(pixel[timeMs === 0 ? 2 : 0]).toBeLessThan(15);
    }
  } finally { renderer.destroy(); }
});
