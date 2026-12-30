import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BUILTIN_STYLE_PRESETS,
  deleteStylePreset,
  loadCustomStylePresets,
  loadStylePresets,
  renameStylePreset,
  saveCustomStylePreset,
  type StylePresetSnapshot,
} from "./stylePresets";

const SAMPLE_STYLE: StylePresetSnapshot = {
  wallpaper: "#111827",
  padding: 36,
  borderRadius: 14,
  shadowIntensity: 0.5,
  showBlur: false,
  motionBlurAmount: 0.1,
  aspectRatio: "16:9",
  motionPreset: "balanced",
  threeDRotationPreset: null,
  threeDReflection: 0,
};

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe("stylePresets", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createMemoryStorage());
  });

  it("includes built-in presets by default", () => {
    const presets = loadStylePresets();
    expect(presets.length).toBe(BUILTIN_STYLE_PRESETS.length);
    expect(presets.every((p) => p.builtin)).toBe(true);
  });

  it("saves, loads, renames, and deletes custom presets", () => {
    const created = saveCustomStylePreset("My Product Demo", SAMPLE_STYLE);
    expect(created.builtin).toBe(false);
    expect(created.name).toBe("My Product Demo");
    expect(loadCustomStylePresets()).toHaveLength(1);

    renameStylePreset(created.id, "Launch Demo");
    expect(loadCustomStylePresets()[0].name).toBe("Launch Demo");

    deleteStylePreset(created.id);
    expect(loadCustomStylePresets()).toHaveLength(0);
  });

  it("never deletes built-in presets", () => {
    const builtinId = BUILTIN_STYLE_PRESETS[0].id;
    const after = deleteStylePreset(builtinId);
    expect(after.some((p) => p.id === builtinId)).toBe(true);
  });

  it("ignores corrupted localStorage data safely", () => {
    localStorage.setItem("foom_style_presets_v1", "{not-json");
    expect(loadCustomStylePresets()).toEqual([]);
  });
});
