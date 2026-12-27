import { describe, expect, it } from "vitest";
import { normalizeCaptureEvents } from "./captureEvents";

describe("privacy-safe capture events", () => {
  const geometry = { x: -1920, y: 100, width: 1920, height: 1080, durationMs: 5000 };
  it("normalizes physical coordinates on a negative-origin monitor and ignores outside actions", () => {
    expect(normalizeCaptureEvents([
      { type: "click_down", x: -960, y: 640, t: 1200 },
      { type: "click_down", x: 1, y: 640, t: 1300 },
      { type: "scroll", x: -1920, y: 100, t: 1400, delta: -120 },
    ], geometry)).toEqual([
      { type: "click", timeMs: 1200, x: 0.5, y: 0.5, button: "left" },
      { type: "scroll", timeMs: 1400, x: 0, y: 0, delta: -120 },
    ]);
  });
  it("retains only typing timing from legacy key events", () => {
    const result = normalizeCaptureEvents([{ type: "key_down", t: 100, key: 65, text: "secret" }], geometry);
    expect(result).toEqual([{ type: "typing", timeMs: 100 }]);
    expect(JSON.stringify(result)).not.toContain("secret");
  });
});
