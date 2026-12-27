import { DEFAULT_ANNOTATION_STYLE, type AnnotationRegion, type TrimRegion } from "@/components/vedio-editor/types";
import { ALL_FORMATS, AudioBufferSink, Input, UrlSource } from "mediabunny";
import { runLocalTranscription } from "./localTranscription";

export const MAX_CAPTION_AUDIO_SEC = 600; // 10 minutes

export interface CaptionSegment {
  startSec: number;
  endSec: number;
  text: string;
}

export async function extractMono16kFromVideoUrl(videoUrl: string, signal?: AbortSignal): Promise<{
  samples: Float32Array;
  truncated: boolean;
  durationSec: number;
}> {
  const input = new Input({ source: new UrlSource(videoUrl), formats: ALL_FORMATS });
  try {
    if (signal?.aborted) throw new DOMException("Caption generation cancelled.", "AbortError");
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("This recording has no audio track to caption.");
    const durationSec = await track.computeDuration();
    if (!Number.isFinite(durationSec) || durationSec <= 0) throw new Error("The recording audio has no valid duration.");
    const limitSec = Math.min(durationSec, MAX_CAPTION_AUDIO_SEC);
    const samples = new Float32Array(Math.ceil(limitSec * 16000));
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(0, limitSec)) {
      if (signal?.aborted) throw new DOMException("Caption generation cancelled.", "AbortError");
      const start = Math.max(0, Math.ceil(timestamp * 16000));
      const end = Math.min(samples.length, Math.floor((timestamp + buffer.duration) * 16000));
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
      for (let i = start; i < end; i += 1) {
        const position = Math.max(0, (i / 16000 - timestamp) * buffer.sampleRate);
        const left = Math.min(buffer.length - 1, Math.floor(position));
        const right = Math.min(buffer.length - 1, left + 1);
        const fraction = position - left;
        let sum = 0;
        for (const channel of channels) sum += channel[left] * (1 - fraction) + channel[right] * fraction;
        samples[i] = sum / channels.length;
      }
    }
    return { samples, truncated: durationSec > MAX_CAPTION_AUDIO_SEC, durationSec };
  } finally {
    input.dispose();
  }
}

export function trimLeadingSilenceMono16k(samples: Float32Array): {
  samples: Float32Array;
  trimSec: number;
} {
  // Require a 20ms window above -40dB, preserving 100ms of context before speech.
  const windowSize = 320;
  for (let start = 0; start < samples.length; start += windowSize) {
    const end = Math.min(samples.length, start + windowSize);
    let energy = 0;
    for (let i = start; i < end; i += 1) energy += samples[i] * samples[i];
    if (Math.sqrt(energy / (end - start)) >= 0.01) {
      const offset = Math.max(0, start - 1600);
      return { samples: samples.slice(offset), trimSec: offset / 16000 };
    }
  }
  return { samples: new Float32Array(), trimSec: samples.length / 16000 };
}

export function shiftTrimRegionsMsForCaptionBuffer(
  trimRegions: TrimRegion[],
  trimMs: number,
): TrimRegion[] {
  return trimRegions.map((region) => ({
    ...region,
    startMs: Math.max(0, region.startMs - trimMs),
    endMs: Math.max(0, region.endMs - trimMs),
  }));
}

export async function transcribeMono16kToSegments(
  samples: Float32Array,
  options?: {
    trimRegions?: TrimRegion[];
    onStatus?: (phase: "model" | "transcribe") => void;
    signal?: AbortSignal;
    onDownloadProgress?: (progress: unknown) => void;
  },
): Promise<{
  segments: CaptionSegment[];
  granularity: "word" | "segment";
}> {
  return runLocalTranscription(samples, options);
}

export function captionSegmentsToAnnotationRegions(
  segments: CaptionSegment[],
  nextId: number,
  nextZIndex: number,
  options?: {
    minWordsPerCaption?: number;
    maxWordsPerCaption?: number;
    timestampGranularity?: "word" | "segment";
  },
): {
  regions: AnnotationRegion[];
  nextNumericId: number;
  nextZIndex: number;
} {
  const maxWords = Math.max(1, Math.floor(Number.isFinite(options?.maxWordsPerCaption) ? options!.maxWordsPerCaption! : 7));
  const minWords = Math.min(maxWords, Math.max(1, Math.floor(Number.isFinite(options?.minWordsPerCaption) ? options!.minWordsPerCaption! : 2)));
  const valid = segments.filter(s => Number.isFinite(s.startSec) && Number.isFinite(s.endSec) && s.endSec > s.startSec && s.text.trim()).sort((a, b) => a.startSec - b.startSec);
  const chunks: CaptionSegment[] = [];
  for (const segment of valid) {
    const words = segment.text.trim().split(/\s+/);
    for (let offset = 0; offset < words.length; offset += maxWords) {
      const count = Math.min(maxWords, words.length - offset);
      chunks.push({ startSec: segment.startSec + (segment.endSec - segment.startSec) * offset / words.length, endSec: segment.startSec + (segment.endSec - segment.startSec) * (offset + count) / words.length, text: words.slice(offset, offset + count).join(" ") });
    }
  }
  const groups: CaptionSegment[] = [];
  for (const chunk of chunks) {
    const previous = groups.at(-1);
    const previousCount = previous?.text.split(/\s+/).length ?? 0;
    if (previous && previousCount < minWords && chunk.startSec - previous.endSec < 0.5 && previousCount + chunk.text.split(/\s+/).length <= maxWords) {
      previous.text += ` ${chunk.text}`;
      previous.endSec = chunk.endSec;
    } else groups.push({ ...chunk });
  }
  const regions: AnnotationRegion[] = groups.map(segment => ({
    id: `annotation-${nextId++}`, startMs: Math.max(0, Math.round(segment.startSec * 1000)), endMs: Math.max(Math.max(0, Math.round(segment.startSec * 1000)) + 1, Math.round(segment.endSec * 1000)),
    type: "text", content: segment.text, textContent: segment.text, position: { x: 50, y: 85 }, size: { width: 80, height: 12 },
    style: { ...DEFAULT_ANNOTATION_STYLE, backgroundColor: "#000000", fontSize: 32 }, zIndex: nextZIndex++, annotationSource: "auto-caption",
  }));
  return { regions: reconcileAutoCaptionTimelineGaps(regions), nextNumericId: nextId, nextZIndex };
}

export function reconcileAutoCaptionTimelineGaps(regions: AnnotationRegion[]): AnnotationRegion[] {
  const sorted = [...regions].sort((a, b) => a.startMs - b.startMs);
  return sorted.map((region, i) => {
    if (region.annotationSource !== "auto-caption") return region;
    const next = sorted.slice(i + 1).find(r => r.annotationSource === "auto-caption");
    if (!next || region.endMs <= next.startMs) return region;
    return { ...region, endMs: Math.max(region.startMs + 1, next.startMs) };
  });
}
