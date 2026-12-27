import { describe, expect, it } from "vitest";
import { captionsToSrt, captionsToVtt, detectFillerCaptions, retimeCaptions, transcriptSelectionToCuts } from "./captionExport";

describe("captionExport", () => {
  it("formats SRT and WebVTT cues with accurate timestamps", () => {
    const cues = [
      { startSec: 1.25, endSec: 3.5, text: "Hello world" },
      { startSec: 4, endSec: 6.125, text: "Second line" },
    ];
    expect(captionsToSrt(cues)).toContain("00:00:01,250 --> 00:00:03,500\nHello world");
    const vtt = captionsToVtt(cues);
    expect(vtt.startsWith("WEBVTT\n\n")).toBe(true);
    expect(vtt).toContain("00:00:01.250 --> 00:00:03.500\nHello world");
    expect(captionsToVtt([])).toBe("");
  });

  it("retimes captions across trims and speed changes", () => {
    const retimed = retimeCaptions(
      [{ startSec: 4, endSec: 6, text: "Kept" }],
      10000,
      [{ id: "t1", startMs: 0, endMs: 2000 }],
      [{ id: "s1", startMs: 2000, endMs: 6000, speed: 2 }],
    );
    expect(retimed).toHaveLength(1);
    expect(retimed[0].startSec).toBeCloseTo(1, 3);
    expect(retimed[0].endSec).toBeCloseTo(2, 3);
  });

  it("detects standalone filler cues without flagging real sentences", () => {
    const cues = [
      { startSec: 0, endSec: 0.6, text: "um..." },
      { startSec: 1, endSec: 2, text: "uh hmm" },
      { startSec: 2.5, endSec: 4, text: "um let us open the editor" },
    ];
    const fillers = detectFillerCaptions(cues);
    expect(fillers).toHaveLength(2);
    const cuts = transcriptSelectionToCuts(fillers, 5000);
    expect(cuts).toHaveLength(2);
    expect(cuts[0]).toMatchObject({ startMs: 0, endMs: 600 });
  });
});
