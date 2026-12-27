import { expect, it } from 'vitest';
import { analyzeCameraFaces, cameraFaceCrop } from './cameraFaceTrack';

it.runIf(import.meta.env.VITE_TEST_CAMERA_FACE === '1')('analyzes a real local webcam excerpt in a worker with the bundled face model', async () => {
  const track = await analyzeCameraFaces('/@fs/D:/Documents/foOm/target/camera-analysis-fixture.mp4');
  expect(track.length).toBeGreaterThanOrEqual(4);
  expect(track.some(sample => Math.abs(sample.cy - .5) > .01)).toBe(true);
  for (const sample of track) {
    expect(sample.cx).toBeGreaterThanOrEqual(0);
    expect(sample.cx).toBeLessThanOrEqual(1);
    const crop = cameraFaceCrop(320, 180, 100, 100, track, sample.timeMs);
    expect(crop.x).toBeGreaterThanOrEqual(0);
    expect(crop.x + crop.width).toBeLessThanOrEqual(320);
  }
}, 120000);

it.runIf(import.meta.env.VITE_TEST_CAMERA_FACE === '1')('analyzes streamed WebM using the recording clock when duration metadata is absent', async () => {
  const track = await analyzeCameraFaces('/@fs/D:/Documents/foOm/target/camera-analysis-streamed.webm', undefined, 2);
  expect(track.length).toBe(8);
  expect(track.some(sample => Math.abs(sample.cy - .5) > .01)).toBe(true);
}, 120000);
