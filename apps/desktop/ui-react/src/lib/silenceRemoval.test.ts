import { describe, expect, it } from "vitest";
import {
  createSpeedRegionsFromSilence,
  createTrimRegionsFromSilence,
  detectSilenceSegments,
} from "./silenceRemoval";

describe("silenceRemoval", () => {
  const SAMPLE_RATE = 16000;

  it("returns empty array for empty audio", () => {
    expect(detectSilenceSegments(new Float32Array(0), SAMPLE_RATE)).toEqual([]);
  });

  it("detects silence in the middle of speech with natural padding", () => {
    // 5 seconds total: 0-1.5s tone, 1.5-3.5s silence (2s), 3.5-5.0s tone
    const totalSamples = SAMPLE_RATE * 5;
    const samples = new Float32Array(totalSamples);

    // Fill 0-1.5s with sine wave (amplitude 0.5)
    for (let i = 0; i < SAMPLE_RATE * 1.5; i++) {
      samples[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / SAMPLE_RATE);
    }
    // 1.5s to 3.5s is pure silence (0.0)
    // Fill 3.5-5.0s with sine wave
    for (let i = Math.floor(SAMPLE_RATE * 3.5); i < totalSamples; i++) {
      samples[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / SAMPLE_RATE);
    }

    const detected = detectSilenceSegments(samples, SAMPLE_RATE, {
      thresholdDb: -38,
      minSilenceDurationSec: 0.6,
      paddingSec: 0.12,
    });

    expect(detected.length).toBe(1);
    const seg = detected[0];
    expect(seg.startSec).toBeCloseTo(1.5, 1);
    expect(seg.endSec).toBeCloseTo(3.5, 1);
    expect(seg.durationSec).toBeCloseTo(2.0, 1);
    // Trim should apply 120ms safety margin: 1500 + 120 = 1620ms, 3500 - 120 = 3380ms
    expect(seg.trimStartMs).toBe(1620);
    expect(seg.trimEndMs).toBe(3380);
  });

  it("detects leading silence without cutting before 0", () => {
    // 3 seconds total: 0-1.5s silence, 1.5-3.0s speech
    const totalSamples = SAMPLE_RATE * 3;
    const samples = new Float32Array(totalSamples);
    for (let i = Math.floor(SAMPLE_RATE * 1.5); i < totalSamples; i++) {
      samples[i] = 0.4;
    }

    const detected = detectSilenceSegments(samples, SAMPLE_RATE, {
      thresholdDb: -38,
      minSilenceDurationSec: 0.5,
      paddingSec: 0.12,
    });

    expect(detected.length).toBe(1);
    expect(detected[0].trimStartMs).toBe(0);
    expect(detected[0].trimEndMs).toBe(1380);
  });

  it("detects trailing silence up to media end", () => {
    // 3 seconds total: 0-1.5s speech, 1.5-3.0s silence
    const totalSamples = SAMPLE_RATE * 3;
    const samples = new Float32Array(totalSamples);
    for (let i = 0; i < SAMPLE_RATE * 1.5; i++) {
      samples[i] = 0.4;
    }

    const detected = detectSilenceSegments(samples, SAMPLE_RATE, {
      thresholdDb: -38,
      minSilenceDurationSec: 0.5,
      paddingSec: 0.12,
      totalDurationSec: 3.0,
    });

    expect(detected.length).toBe(1);
    expect(detected[0].trimStartMs).toBe(1620);
    expect(detected[0].trimEndMs).toBe(3000);
  });

  it("ignores brief pauses shorter than minSilenceDurationSec", () => {
    // Brief 200ms pause
    const totalSamples = SAMPLE_RATE * 2;
    const samples = new Float32Array(totalSamples);
    samples.fill(0.3);
    // Silent for 200ms
    samples.fill(0, Math.floor(SAMPLE_RATE * 0.8), Math.floor(SAMPLE_RATE * 1.0));

    const detected = detectSilenceSegments(samples, SAMPLE_RATE, {
      minSilenceDurationSec: 0.6,
    });

    expect(detected).toEqual([]);
  });

  it("converts detected silence to TrimRegions avoiding existing trim overlaps", () => {
    const silenceSegments = [
      { startSec: 1, endSec: 3, durationSec: 2, trimStartMs: 1100, trimEndMs: 2900 },
      { startSec: 5, endSec: 7, durationSec: 2, trimStartMs: 5100, trimEndMs: 6900 },
    ];

    // Existing trim overlaps the first silence
    const existingTrims = [{ id: "trim-existing", startMs: 1000, endMs: 2000 }];

    const { newTrims, nextIdCounter } = createTrimRegionsFromSilence(
      silenceSegments,
      existingTrims,
      1,
    );

    // Only the second silence should produce a new trim
    expect(newTrims.length).toBe(1);
    expect(newTrims[0]).toEqual({
      id: "trim-1",
      startMs: 5100,
      endMs: 6900,
    });
    expect(nextIdCounter).toBe(2);
  });

  it("converts detected silence to SpeedRegions with custom speed", () => {
    const silenceSegments = [
      { startSec: 1, endSec: 3, durationSec: 2, trimStartMs: 1100, trimEndMs: 2900 },
    ];

    const { newSpeeds } = createSpeedRegionsFromSilence(silenceSegments, 4, [], 10);
    expect(newSpeeds.length).toBe(1);
    expect(newSpeeds[0]).toEqual({
      id: "speed-10",
      startMs: 1100,
      endMs: 2900,
      speed: 4,
    });
  });
});
