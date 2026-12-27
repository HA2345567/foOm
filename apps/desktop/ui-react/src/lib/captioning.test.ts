import { describe, expect, it, vi } from "vitest";
import { captionSegmentsToAnnotationRegions, trimLeadingSilenceMono16k, transcribeMono16kToSegments } from "./captioning";
import { captionsToSrt, retimeCaptions } from "./captionExport";

describe("captioning availability", () => {
  it("trims silence while retaining speech context and timeline offset", () => {
    const audio = new Float32Array(32000);
    audio.fill(0.2, 16000);
    const result = trimLeadingSilenceMono16k(audio);
    expect(result.trimSec).toBe(0.9);
    expect(result.samples.length).toBe(17600);
  });

  it("returns no speech samples for silent audio", () => {
    expect(trimLeadingSilenceMono16k(new Float32Array(16000)).samples.length).toBe(0);
  });

  it("converts timed words into editable bounded captions", () => {
    const result = captionSegmentsToAnnotationRegions([
      { startSec: 1, endSec: 1.3, text: "Hello" },
      { startSec: 1.3, endSec: 1.6, text: "world" },
      { startSec: 2, endSec: 3, text: "This is another sentence" },
    ], 4, 2, { minWordsPerCaption: 2, maxWordsPerCaption: 3 });
    expect(result.regions.map(r => r.content)).toEqual(["Hello world", "This is another", "sentence"]);
    expect(result.regions[0]).toMatchObject({ id: "annotation-4", startMs: 1000, endMs: 1600, annotationSource: "auto-caption" });
    expect(result.nextNumericId).toBe(7);
  });

  it("retimes SRT across overlapping cuts and speed ranges", () => {
    const cues = retimeCaptions([
      { startSec: 0, endSec: 1, text: "Before" },
      { startSec: 2, endSec: 3, text: "Removed" },
      { startSec: 4, endSec: 6, text: "After" },
    ], 6000, [{ id: "cut", startMs: 1000, endMs: 4000 }], [{ id: "speed", startMs: 4000, endMs: 6000, speed: 2 }]);
    expect(cues).toEqual([{ startSec: 0, endSec: 1, text: "Before" }, { startSec: 1, endSec: 2, text: "After" }]);
    expect(captionsToSrt(cues)).toContain("2\n00:00:01,000 --> 00:00:02,000\nAfter");
  });

  it("reports unsupported worker execution without claiming transcription success", async () => {
    const onStatus = vi.fn();
    vi.stubGlobal("Worker", undefined);
    await expect(
      transcribeMono16kToSegments(new Float32Array(16000), { onStatus }),
    ).rejects.toThrow("Web Workers");
    expect(onStatus).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
