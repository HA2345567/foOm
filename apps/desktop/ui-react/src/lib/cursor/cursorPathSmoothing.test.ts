import { expect, it } from "vitest";
import type { CursorRecordingData } from "@/native/contracts";
import { getSmoothedCursorPath } from "./cursorPathSmoothing";

it("lands exactly on consecutive clicks between simulation steps when seeking", () => {
  const recording = {
    version: 1,
    provider: "native",
    assets: [],
    samples: [
      { timeMs: 0, cx: 0.1, cy: 0.2, interactionType: "move" },
      { timeMs: 121, cx: 0.45, cy: 0.6, interactionType: "click" },
      { timeMs: 223, cx: 0.75, cy: 0.8, interactionType: "right-click" },
      { timeMs: 500, cx: 0.9, cy: 0.8, interactionType: "move" },
    ],
  } satisfies CursorRecordingData;
  const path = getSmoothedCursorPath(recording, 0.8)!;
  expect(path.sampleAt(223)).toEqual({ cx: 0.75, cy: 0.8 });
  expect(path.sampleAt(121)).toEqual({ cx: 0.45, cy: 0.6 });
  expect(path.sampleAt(120)?.cx).toBeCloseTo(0.45, 2);
  expect(path.sampleAt(122)?.cy).toBeCloseTo(0.6, 2);
});
