import { describe, expect, it } from 'vitest';
import { cameraFaceCrop, cameraFaceFocus } from './cameraFaceTrack';

describe('saved camera face path', () => {
  const samples = [{ timeMs: 0, cx: .2, cy: .4 }, { timeMs: 1000, cx: .8, cy: .6 }];
  it('samples by media time identically when seeking in either direction', () => {
    const first = cameraFaceFocus(samples, 250);
    cameraFaceFocus(samples, 900);
    expect(cameraFaceFocus(samples, 250)).toEqual(first);
    expect(first.cx).toBeCloseTo(.35);
    expect(cameraFaceFocus(samples, -100).cx).toBe(.2);
    expect(cameraFaceFocus(samples, 5000).cx).toBe(.8);
  });
  it('keeps face-directed crops inside the source at either edge', () => {
    for (const cx of [0, .1, .5, .9, 1]) {
      const crop = cameraFaceCrop(1920, 1080, 400, 400, [{ timeMs: 0, cx, cy: .5 }], 0);
      expect(crop.width).toBe(1080);
      expect(crop.x).toBeGreaterThanOrEqual(0);
      expect(crop.x + crop.width).toBeLessThanOrEqual(1920);
      expect(crop.y + crop.height).toBeLessThanOrEqual(1080);
    }
  });
  it('falls back to the centered source crop without analysis', () => {
    expect(cameraFaceCrop(1920, 1080, 400, 400, [], 500)).toEqual({ x: 420, y: 0, width: 1080, height: 1080 });
  });
});
