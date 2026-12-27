import type { TrimRegion } from "@/components/vedio-editor/types";
import type { CaptionSegment } from "./captioning";

export const CAPTION_MODEL_ID = "Xenova/whisper-tiny";
export const CAPTION_MODEL_NOTICE = "Captions run on your device. First use downloads the multilingual Whisper Tiny model from Hugging Face (approximately 75 MB); cached model files can be reused offline. Recording audio stays on this device. Clearing app data removes the cache.";

type ModelChunk = { text: string; timestamp: [number | null, number | null] };

export interface FillerWordOccurrence {
  word: string;
  startSec: number;
  endSec: number;
  segmentIndex: number;
}

const FILLER_WORD_RE = /^(?:um+|uh+|er+|erm+|ah+|hmm+)[.,!?]*$/i;

/**
 * Detect filler words ("um", "uh", "er", "erm", "ah", "hmm") from timed transcription chunks.
 * Uses exact chunk timestamps for word-level chunks, and proportionally interpolates
 * within multi-word segment chunks.
 */
export function detectWordTimestampFillers(
  chunks: ModelChunk[],
  durationSec: number,
  trims: TrimRegion[] = [],
): FillerWordOccurrence[] {
  const segments = normalizeTranscriptionChunks(chunks, durationSec, trims);
  const occurrences: FillerWordOccurrence[] = [];

  segments.forEach((segment, segmentIndex) => {
    const words = segment.text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return;
    const totalChars = words.reduce((sum, w) => sum + w.length, 0) || words.length;
    const segDuration = segment.endSec - segment.startSec;
    let cursorSec = segment.startSec;

    for (const rawWord of words) {
      const wordDuration = words.length === 1 ? segDuration : (rawWord.length / totalChars) * segDuration;
      const wordStart = cursorSec;
      const wordEnd = Math.min(segment.endSec, wordStart + wordDuration);
      cursorSec = wordEnd;

      if (FILLER_WORD_RE.test(rawWord)) {
        occurrences.push({
          word: rawWord.replace(/[.,!?]+$/, ""),
          startSec: Number(wordStart.toFixed(3)),
          endSec: Number(wordEnd.toFixed(3)),
          segmentIndex,
        });
      }
    }
  });

  return occurrences;
}

export function normalizeTranscriptionChunks(chunks: ModelChunk[], durationSec: number, trims: TrimRegion[] = []): CaptionSegment[] {
  return chunks.flatMap((chunk, index) => {
    if (!Array.isArray(chunk.timestamp) || typeof chunk.text !== "string") return [];
    const startSec = chunk.timestamp[0];
    const endSec = chunk.timestamp[1] ?? chunks[index + 1]?.timestamp?.[0] ?? durationSec;
    if (startSec === null || !Number.isFinite(startSec) || !Number.isFinite(endSec)) return [];
    const start = Math.max(0, startSec);
    const end = Math.min(durationSec, endSec);
    if (end <= start || !chunk.text.trim()) return [];
    // A cut may be silent to Whisper; do not keep hallucinated speech entirely inside it.
    if (trims.some(trim => trim.startMs <= start * 1000 && trim.endMs >= end * 1000)) return [];
    return [{ startSec: start, endSec: end, text: chunk.text.trim() }];
  });
}

export function runLocalTranscription(samples: Float32Array, options: {
  trimRegions?: TrimRegion[];
  signal?: AbortSignal;
  onStatus?: (phase: "model" | "transcribe") => void;
  onDownloadProgress?: (progress: unknown) => void;
  offline?: boolean;
} = {}): Promise<{ segments: CaptionSegment[]; fillerWords: FillerWordOccurrence[]; granularity: "segment" }> {
  if (options.signal?.aborted) return Promise.reject(new DOMException("Caption generation cancelled.", "AbortError"));
  if (typeof Worker === "undefined") return Promise.reject(new Error("Local captions require a desktop WebView with Web Workers and WebAssembly support."));
  if (samples.length < 800) return Promise.resolve({ segments: [], fillerWords: [], granularity: "segment" });
  if (samples.length > 16000 * 600 || samples.some(value => !Number.isFinite(value))) return Promise.reject(new Error("Caption audio must contain at most 10 minutes of finite mono 16 kHz samples."));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./transcription.worker.ts", import.meta.url), { type: "module" });
    let finished = false;
    const finish = (error?: Error, chunks?: ModelChunk[]) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", cancel);
      worker.terminate();
      if (error) reject(error);
      else {
        const durationSec = samples.length / 16000;
        resolve({
          segments: normalizeTranscriptionChunks(chunks ?? [], durationSec, options.trimRegions),
          fillerWords: detectWordTimestampFillers(chunks ?? [], durationSec, options.trimRegions),
          granularity: "segment",
        });
      }
    };
    const cancel = () => finish(new DOMException("Caption generation cancelled.", "AbortError"));
    const timeout = setTimeout(() => finish(new Error("Local caption processing timed out. Check the model download connection or try a shorter recording.")), 20 * 60 * 1000);
    options.signal?.addEventListener("abort", cancel, { once: true });
    worker.onerror = event => finish(new Error(`Local caption engine failed: ${event.message}. Check WebAssembly support and model download access.`));
    worker.onmessage = event => {
      const message = event.data;
      if (message.type === "status") options.onStatus?.(message.phase);
      else if (message.type === "download") options.onDownloadProgress?.(message.progress);
      else if (message.type === "error") finish(new Error(`Local caption processing failed: ${message.message}. First use requires a model download; retry online if the model is not cached.`));
      else if (message.type === "result") finish(undefined, message.chunks);
    };
    // Transfer a copy: callers retain their audio for retry and the source recording is untouched.
    const audio = samples.slice();
    for (const trim of options.trimRegions ?? []) {
      audio.fill(0, Math.max(0, Math.floor(trim.startMs * 16)), Math.max(0, Math.ceil(trim.endMs * 16)));
    }
    worker.postMessage({ samples: audio, offline: options.offline ?? !navigator.onLine }, [audio.buffer]);
  });
}
