import { describe, expect, it } from "vitest";
import { formatShortcutEvent, shortcutEventsToAnnotations } from "./shortcutOverlay";

describe("shortcutOverlay", () => {
  it("ignores plain typing and Shift+letter to protect prose and passwords", () => {
    expect(formatShortcutEvent({ key: "a" })).toBeNull();
    expect(formatShortcutEvent({ key: "A", shiftKey: true })).toBeNull();
    expect(formatShortcutEvent({ key: "Control", ctrlKey: true })).toBeNull();
    expect(formatShortcutEvent({ key: "c", ctrlKey: true, repeat: true })).toBeNull();
  });

  it("formats modifier+key combos and function keys", () => {
    expect(formatShortcutEvent({ key: "c", ctrlKey: true })).toBe("Ctrl + C");
    expect(formatShortcutEvent({ key: "p", metaKey: true, shiftKey: true })).toBe("Cmd + Shift + P");
    expect(formatShortcutEvent({ key: " ", altKey: true })).toBe("Alt + Space");
    expect(formatShortcutEvent({ key: "F5" })).toBe("F5");
  });

  it("converts captured shortcut events into bottom-center badge annotations", () => {
    const regions = shortcutEventsToAnnotations(
      [{ timeMs: 1200, shortcut: "Ctrl + C" }],
      10000,
    );
    expect(regions).toHaveLength(1);
    expect(regions[0]).toMatchObject({
      type: "text",
      textContent: "Ctrl + C",
      startMs: 1200,
      endMs: 2600,
      position: { x: 50, y: 88 },
    });
  });
});
