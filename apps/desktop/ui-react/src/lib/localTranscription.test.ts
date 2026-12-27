import { afterEach, describe, expect, it, vi } from "vitest";
import { detectWordTimestampFillers, normalizeTranscriptionChunks, runLocalTranscription } from "./localTranscription";

afterEach(() => vi.unstubAllGlobals());

describe("local transcription worker transport", () => {
  it("normalizes real-engine chunk boundaries and removes fully cut cues", () => {
    expect(normalizeTranscriptionChunks([
      { text: " Hello ", timestamp: [0.2, 1] },
      { text: "cut", timestamp: [1.2, 1.8] },
      { text: "last", timestamp: [2, null] },
    ], 3, [{ id: "cut", startMs: 1000, endMs: 2000 }])).toEqual([
      { text: "Hello", startSec: 0.2, endSec: 1 },
      { text: "last", startSec: 2, endSec: 3 },
    ]);
  });

  it("terminates a running worker when the user cancels", async () => {
    const terminate = vi.fn();
    const postMessage = vi.fn();
    vi.stubGlobal("Worker", class { terminate = terminate; postMessage = postMessage; });
    const controller = new AbortController();
    const promise = runLocalTranscription(new Float32Array(16000), { signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
    expect(terminate).toHaveBeenCalledOnce();
  });

  it("preserves the caller audio and forwards engine status and timed output", async () => {
    const audio = new Float32Array(16000).fill(0.2);
    const onStatus = vi.fn();
    const terminate = vi.fn();
    vi.stubGlobal("Worker", class {
      onmessage?: (event: { data: unknown }) => void;
      terminate = terminate;
      postMessage(message: { samples: Float32Array }) {
        expect(message.samples).not.toBe(audio);
        expect(message.samples[0]).toBe(0);
        queueMicrotask(() => {
          this.onmessage?.({ data: { type: "status", phase: "transcribe" } });
          this.onmessage?.({ data: { type: "result", chunks: [{ text: "test", timestamp: [0.5, 1] }] } });
        });
      }
    });
    const result = await runLocalTranscription(audio, { onStatus, trimRegions: [{ id: "cut", startMs: 0, endMs: 400 }] });
    expect(result).toEqual({ segments: [{ text: "test", startSec: 0.5, endSec: 1 }], fillerWords: [], granularity: "segment" });
    expect(audio[0]).toBeCloseTo(0.2);
    expect(onStatus).toHaveBeenCalledWith("transcribe");
    expect(terminate).toHaveBeenCalledOnce();
  });

  it("detects word-timestamp filler words in both word and segment chunks", () => {
    const fillers = detectWordTimestampFillers(
      [
        { text: "Um,", timestamp: [0.5, 0.9] },
        { text: "hello uh world", timestamp: [1.0, 2.5] },
      ],
      3,
    );
    expect(fillers).toHaveLength(2);
    expect(fillers[0]).toMatchObject({ word: "Um", startSec: 0.5, endSec: 0.9, segmentIndex: 0 });
    expect(fillers[1]).toMatchObject({ word: "uh", segmentIndex: 1 });
    expect(fillers[1].startSec).toBeGreaterThan(1.0);
    expect(fillers[1].endSec).toBeLessThan(2.5);
  });
});
