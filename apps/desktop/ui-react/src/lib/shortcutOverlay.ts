import {
  DEFAULT_ANNOTATION_STYLE,
  type AnnotationRegion,
} from "@/components/vedio-editor/types";

export interface ShortcutTelemetryEvent {
  timeMs: number;
  shortcut: string;
}

const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta"]);
const FUNCTION_KEY_RE = /^F(?:[1-9]|1[0-2])$/;

/**
 * Format a KeyboardEvent into a keycap combo string ONLY when a non-Shift modifier
 * (Ctrl, Meta/Cmd, Alt) or a function key (F1-F12) is pressed.
 * Plain text typing and Shift+letter are intentionally ignored to avoid capturing prose or passwords.
 */
export function formatShortcutEvent(event: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
}): string | null {
  if (event.repeat) return null;
  if (!event.key || MODIFIER_KEYS.has(event.key)) return null;

  const hasPrimaryModifier = Boolean(event.ctrlKey || event.metaKey || event.altKey);
  const isFunctionKey = FUNCTION_KEY_RE.test(event.key);
  if (!hasPrimaryModifier && !isFunctionKey) return null;

  const parts: string[] = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.metaKey) parts.push("Cmd");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");

  const keyLabel =
    event.key === " "
      ? "Space"
      : event.key.length === 1
        ? event.key.toUpperCase()
        : event.key;
  parts.push(keyLabel);
  return parts.join(" + ");
}

export function createShortcutOverlayRecorder(startTimeMs: number) {
  const events: ShortcutTelemetryEvent[] = [];
  let lastShortcut = "";
  let lastTimeMs = -Infinity;

  const onKeyDown = (event: KeyboardEvent) => {
    const shortcut = formatShortcutEvent(event);
    if (!shortcut) return;
    const timeMs = Math.max(0, Math.round(performance.now() - startTimeMs));
    if (shortcut === lastShortcut && timeMs - lastTimeMs < 250) return;
    lastShortcut = shortcut;
    lastTimeMs = timeMs;
    events.push({ timeMs, shortcut });
  };

  window.addEventListener("keydown", onKeyDown, true);

  return {
    stop(): ShortcutTelemetryEvent[] {
      window.removeEventListener("keydown", onKeyDown, true);
      return [...events];
    },
  };
}

export function shortcutEventsToAnnotations(
  events: ShortcutTelemetryEvent[],
  durationMs: number,
  displayDurationMs = 1400,
): AnnotationRegion[] {
  if (!Array.isArray(events) || events.length === 0 || durationMs <= 0) return [];
  return events
    .filter((e) => typeof e.shortcut === "string" && e.shortcut.trim() && Number.isFinite(e.timeMs))
    .map((e, index) => {
      const startMs = Math.max(0, Math.min(durationMs - 200, Math.round(e.timeMs)));
      const endMs = Math.min(durationMs, startMs + displayDurationMs);
      return {
        id: `shortcut-${index + 1}-${startMs}`,
        startMs,
        endMs: Math.max(startMs + 200, endMs),
        type: "text",
        content: e.shortcut,
        textContent: e.shortcut,
        position: { x: 50, y: 88 },
        size: { width: 22, height: 8 },
        style: {
          ...DEFAULT_ANNOTATION_STYLE,
          color: "#f5f5f5",
          backgroundColor: "rgba(21, 21, 21, 0.9)",
          fontSize: 18,
          fontWeight: "bold",
          textAlign: "center",
          textAnimation: "fade-in",
        },
        zIndex: 4,
      };
    });
}
