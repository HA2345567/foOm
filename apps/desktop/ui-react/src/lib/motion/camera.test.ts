import { expect, it } from "vitest";
import { cameraAt, samplePlannedCamera } from "./camera";

it("samples the same planned shot after a backward seek as on first access", () => {
  const regions = [{ startMs: 100, endMs: 2500, focus: { cx: 0, cy: 1 }, motionReason: "click", customScale: 1.65 }];
  const pose = samplePlannedCamera(regions, 1200)!;
  expect(samplePlannedCamera(regions, 75)).toEqual({ cx: 0.5, cy: 0.5, scale: 1 });
  let previousScale = 1;
  for (let frame = 0; frame < 150; frame++) {
    const scale = samplePlannedCamera(regions, frame * 1000 / 30)!.scale;
    expect(Math.abs(scale - previousScale)).toBeLessThan(0.12);
    previousScale = scale;
  }
  expect(pose.scale).toBeGreaterThan(1.6);
  expect(pose.cx).toBeGreaterThanOrEqual(0.5 / pose.scale);
  expect(pose.cy).toBeLessThanOrEqual(1 - 0.5 / pose.scale);
  expect(samplePlannedCamera(regions, 4400)!.scale).toBeCloseTo(1, 2);
  expect(samplePlannedCamera(regions, 1200)).toEqual(pose);
  expect(samplePlannedCamera([...regions], 1200)).toEqual(pose);
  expect(Math.max(...Array.from({ length: 140 }, (_, frame) => samplePlannedCamera(regions, frame * 10)!.scale)))
    .toBeLessThanOrEqual(1.651);
});

it("settles zoom-out without overshoot and restores the full frame", () => {
  const regions = [{ startMs: 100, endMs: 2500, focus: { cx: 0.1, cy: 0.1 }, motionReason: "click", customScale: 1.65 }];
  const samples = [2500, 2750, 3000, 3250, 3500].map(timeMs => samplePlannedCamera(regions, timeMs)!);
  const [atExit, quarterSecond, halfSecond, threeQuarterSecond, oneSecond] = samples;

  expect(quarterSecond.scale).toBeLessThan(atExit.scale);
  expect(quarterSecond.scale).toBeGreaterThan(1.1);
  expect(halfSecond.scale).toBeLessThan(quarterSecond.scale);
  expect(halfSecond.scale).toBeGreaterThan(1);
  expect(threeQuarterSecond.scale).toBeLessThan(halfSecond.scale);
  expect(oneSecond.scale).toBeCloseTo(1, 2);
  expect(oneSecond.cx).toBeCloseTo(0.5, 2);
  expect(oneSecond.cy).toBeCloseTo(0.5, 2);
  // Before the finite camera-cache runway ends, the spring itself must settle.
  expect(samplePlannedCamera(regions, 4900)!.scale).toBeCloseTo(1, 6);
});

it("tracks the measured reference pull-back in log scale", () => {
  const regions = [{ startMs: 0, endMs: 3000, focus: { cx: 0.5, cy: 0.5 }, motionReason: "click", customScale: 1.8 }];
  // SIFT/RANSAC measurements from export-1781429536897.mp4, normalized
  // against its wide frame. Relative times begin at the 7.45s release.
  const reference = [[50, 1.7253], [100, 1.5193], [150, 1.3657], [200, 1.2564],
    [250, 1.1804], [300, 1.1272], [400, 1.0627], [500, 1.0295], [600, 1.0124], [800, 1]];
  const errors = reference.map(([offsetMs, scale]) => {
    const pose = samplePlannedCamera(regions, 3000 + offsetMs)!;
    expect(pose.scale).toBeGreaterThanOrEqual(1);
    return (Math.log(pose.scale) - Math.log(scale)) ** 2;
  });
  expect(Math.sqrt(errors.reduce((sum, error) => sum + error, 0) / errors.length)).toBeLessThan(0.02);
});

it("tracks the measured reference approach in log scale", () => {
  const regions = [{ startMs: 1000, endMs: 4000, focus: { cx: .5, cy: .5 }, motionReason: "click", customScale: 1.8 }];
  // Relative to the wide frame: approach begins at approximately 5.025s.
  const reference = [[75, 1.0369], [125, 1.1858], [175, 1.3111], [225, 1.4128],
    [325, 1.5575], [475, 1.6790], [675, 1.7523], [875, 1.7826], [1175, 1.7976]];
  const errors = reference.map(([offsetMs, scale]) => {
    const pose = samplePlannedCamera(regions, 1000 + offsetMs)!;
    expect(pose.scale).toBeLessThanOrEqual(1.8);
    return (Math.log(pose.scale) - Math.log(scale)) ** 2;
  });
  expect(Math.sqrt(errors.reduce((sum, error) => sum + error, 0) / errors.length)).toBeLessThan(.025);
});

it("reconstructs the same bounded camera at any requested time", () => {
  const config = { timestepMs: 1000 / 120, frequencyHz: 1.5, maxScale: 2.2 };
  const targets = [{ timeMs: 100, cx: 0, cy: 0, scale: 2 }, { timeMs: 2000, cx: 0.5, cy: 0.5, scale: 1 }];
  const direct = cameraAt(targets, 1500, config);
  for (let t = 0; t < 1500; t += 1000 / 30) cameraAt(targets, t, config);
  expect(cameraAt(targets, 1500, config)).toEqual(direct);
  expect(direct.cx).toBeGreaterThanOrEqual(0.5 / direct.scale);
  expect(direct.cy).toBeGreaterThanOrEqual(0.5 / direct.scale);
  expect(cameraAt(targets, 5000, config).scale).toBeCloseTo(1, 3);
});
