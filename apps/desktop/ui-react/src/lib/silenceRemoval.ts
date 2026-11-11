import type { SpeedRegion, TrimRegion } from "@/components/vedio-editor/types";

export interface SilenceOptions {
  /** Decibel threshold below which audio is considered silence. Default: -38 dB. */
  thresholdDb?: number;
  /** Minimum duration in seconds of continuous silence to trigger a cut. Default: 0.6s. */
  minSilenceDurationSec?: number;
  /** Safety padding in seconds left before and after speech to avoid clipping words. Default: 0.12s. */
  paddingSec?: number;
  /** Total media duration in seconds for bounds clamping. */
  totalDurationSec?: number;
}

export interface DetectedSilence {
  startSec: number;
  endSec: number;
  durationSec: number;
  trimStartMs: number;
  trimEndMs: number;
}

/**
 * Detects silent intervals in mono audio PCM samples with natural speech padding.
 */
export function detectSilenceSegments(
  samples: Float32Array,
  sampleRate: number,
  options: SilenceOptions = {},
): DetectedSilence[] {
  if (!samples || samples.length === 0 || sampleRate <= 0) {
    return [];
  }

  const {
    thresholdDb = -38,
    minSilenceDurationSec = 0.6,
    paddingSec = 0.12,
    totalDurationSec = samples.length / sampleRate,
  } = options;

  const amplitudeThreshold = Math.pow(10, thresholdDb / 20);
  const windowSize = Math.max(1, Math.floor(sampleRate * 0.05)); // 50ms window
  const minSilenceSamples = Math.floor(sampleRate * minSilenceDurationSec);

  const rawSegments: { startSample: number; endSample: number }[] = [];
  let silenceStartSample: number | null = null;

  for (let i = 0; i < samples.length; i += windowSize) {
    let sumSquares = 0;
    const count = Math.min(windowSize, samples.length - i);

    for (let j = 0; j < count; j++) {
      const val = samples[i + j];
      sumSquares += val * val;
    }

    const rms = Math.sqrt(sumSquares / count);
    const isSilent = rms < amplitudeThreshold;

    if (isSilent) {
      if (silenceStartSample === null) {
        silenceStartSample = i;
      }
    } else if (silenceStartSample !== null) {
      const silenceDurationSamples = i - silenceStartSample;
      if (silenceDurationSamples >= minSilenceSamples) {
        rawSegments.push({
          startSample: silenceStartSample,
          endSample: i,
        });
      }
      silenceStartSample = null;
    }
  }

  // Handle trailing silence
  if (silenceStartSample !== null) {
    const silenceDurationSamples = samples.length - silenceStartSample;
    if (silenceDurationSamples >= minSilenceSamples) {
      rawSegments.push({
        startSample: silenceStartSample,
        endSample: samples.length,
      });
    }
  }

  const detected: DetectedSilence[] = [];

  for (const seg of rawSegments) {
    const rawStartSec = seg.startSample / sampleRate;
    const rawEndSec = seg.endSample / sampleRate;
    const rawDuration = rawEndSec - rawStartSec;

    // Apply speech safety padding:
    // If silence is at the very beginning (0s), keep from 0 up to (end - padding).
    // If silence is at the very end (totalDuration), trim from (start + padding) to end.
    // In between speech, apply padding on both sides.
    const isAtStart = rawStartSec <= 0.05;
    const isAtEnd = rawEndSec >= totalDurationSec - 0.05;

    const trimmedStartSec = isAtStart ? 0 : rawStartSec + paddingSec;
    const trimmedEndSec = isAtEnd ? rawEndSec : Math.max(trimmedStartSec, rawEndSec - paddingSec);

    // Minimum meaningful cut threshold after padding (at least 150ms)
    if (trimmedEndSec - trimmedStartSec >= 0.15) {
      const trimStartMs = Math.round(trimmedStartSec * 1000);
      const trimEndMs = Math.round(trimmedEndSec * 1000);

      if (trimEndMs > trimStartMs) {
        detected.push({
          startSec: rawStartSec,
          endSec: rawEndSec,
          durationSec: rawDuration,
          trimStartMs,
          trimEndMs,
        });
      }
    }
  }

  return detected;
}

/**
 * Converts detected silence segments into non-overlapping TrimRegions, avoiding
 * collisions with any existing trims already on the timeline.
 */
export function createTrimRegionsFromSilence(
  silenceSegments: DetectedSilence[],
  existingTrims: TrimRegion[] = [],
  startIdCounter = 1,
): { newTrims: TrimRegion[]; nextIdCounter: number } {
  let counter = startIdCounter;
  const newTrims: TrimRegion[] = [];

  for (const seg of silenceSegments) {
    const hasOverlap = existingTrims.some(
      (existing) => seg.trimEndMs > existing.startMs && seg.trimStartMs < existing.endMs,
    );
    if (!hasOverlap) {
      newTrims.push({
        id: `trim-${counter++}`,
        startMs: seg.trimStartMs,
        endMs: seg.trimEndMs,
      });
    }
  }

  return { newTrims, nextIdCounter: counter };
}

/**
 * Converts detected silence segments into SpeedRegions (e.g. 3x speedup on silence).
 */
export function createSpeedRegionsFromSilence(
  silenceSegments: DetectedSilence[],
  speed = 3,
  existingSpeeds: SpeedRegion[] = [],
  startIdCounter = 1,
): { newSpeeds: SpeedRegion[]; nextIdCounter: number } {
  let counter = startIdCounter;
  const newSpeeds: SpeedRegion[] = [];

  for (const seg of silenceSegments) {
    const hasOverlap = existingSpeeds.some(
      (existing) => seg.trimEndMs > existing.startMs && seg.trimStartMs < existing.endMs,
    );
    if (!hasOverlap) {
      newSpeeds.push({
        id: `speed-${counter++}`,
        startMs: seg.trimStartMs,
        endMs: seg.trimEndMs,
        speed,
      });
    }
  }

  return { newSpeeds, nextIdCounter: counter };
}
