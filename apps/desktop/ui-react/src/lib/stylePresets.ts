import type { Rotation3DPreset } from "@/components/vedio-editor/types";
import type { AspectRatio } from "@/utils/aspectRatioUtils";

export interface StylePresetSnapshot {
  wallpaper: string;
  padding: number;
  borderRadius: number;
  shadowIntensity: number;
  showBlur: boolean;
  motionBlurAmount: number;
  aspectRatio: AspectRatio;
  motionPreset: "calm" | "balanced" | "energetic";
  threeDRotationPreset: Rotation3DPreset | null;
  threeDReflection: number;
}

export interface EditorStylePreset {
  id: string;
  name: string;
  builtin?: boolean;
  createdAt: number;
  style: StylePresetSnapshot;
}

const STORAGE_KEY = "foom_style_presets_v1";

export const BUILTIN_STYLE_PRESETS: EditorStylePreset[] = [
  {
    id: "builtin-midnight-studio",
    name: "Midnight Studio",
    builtin: true,
    createdAt: 0,
    style: {
      wallpaper: "linear-gradient(135deg, #0f111a 0%, #1c1e2e 55%, #2a2140 100%)",
      padding: 48,
      borderRadius: 16,
      shadowIntensity: 0.65,
      showBlur: false,
      motionBlurAmount: 0.2,
      aspectRatio: "16:9",
      motionPreset: "calm",
      threeDRotationPreset: null,
      threeDReflection: 0,
    },
  },
  {
    id: "builtin-glass-crisp",
    name: "Glass Crisp",
    builtin: true,
    createdAt: 0,
    style: {
      wallpaper: "linear-gradient(135deg, #1b2a4a 0%, #3a4f7a 50%, #7d8fb3 100%)",
      padding: 40,
      borderRadius: 20,
      shadowIntensity: 0.55,
      showBlur: true,
      motionBlurAmount: 0.15,
      aspectRatio: "16:9",
      motionPreset: "balanced",
      threeDRotationPreset: null,
      threeDReflection: 0.12,
    },
  },
  {
    id: "builtin-warm-editorial",
    name: "Warm Editorial",
    builtin: true,
    createdAt: 0,
    style: {
      wallpaper: "linear-gradient(111.6deg, rgba(114,167,232,1) 9.4%, rgba(253,129,82,1) 43.9%, rgba(249,202,86,1) 86.3%)",
      padding: 56,
      borderRadius: 18,
      shadowIntensity: 0.72,
      showBlur: false,
      motionBlurAmount: 0.25,
      aspectRatio: "16:9",
      motionPreset: "energetic",
      threeDRotationPreset: null,
      threeDReflection: 0,
    },
  },
  {
    id: "builtin-clean-raw",
    name: "Clean Raw",
    builtin: true,
    createdAt: 0,
    style: {
      wallpaper: "#0d0d0d",
      padding: 0,
      borderRadius: 0,
      shadowIntensity: 0,
      showBlur: false,
      motionBlurAmount: 0,
      aspectRatio: "native",
      motionPreset: "calm",
      threeDRotationPreset: null,
      threeDReflection: 0,
    },
  },
];

function isValidPreset(value: unknown): value is EditorStylePreset {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<EditorStylePreset>;
  if (typeof candidate.id !== "string" || !candidate.id.trim()) return false;
  if (typeof candidate.name !== "string" || !candidate.name.trim()) return false;
  if (!candidate.style || typeof candidate.style !== "object") return false;
  const s = candidate.style as Partial<StylePresetSnapshot>;
  return (
    typeof s.wallpaper === "string" &&
    typeof s.padding === "number" &&
    Number.isFinite(s.padding) &&
    typeof s.borderRadius === "number" &&
    Number.isFinite(s.borderRadius) &&
    typeof s.shadowIntensity === "number" &&
    Number.isFinite(s.shadowIntensity) &&
    typeof s.showBlur === "boolean" &&
    typeof s.motionBlurAmount === "number" &&
    typeof s.aspectRatio === "string" &&
    (s.motionPreset === "calm" || s.motionPreset === "balanced" || s.motionPreset === "energetic")
  );
}

export function loadCustomStylePresets(): EditorStylePreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidPreset).map((p) => ({ ...p, builtin: false }));
  } catch {
    return [];
  }
}

export function loadStylePresets(): EditorStylePreset[] {
  return [...BUILTIN_STYLE_PRESETS, ...loadCustomStylePresets()];
}

function writeCustomStylePresets(presets: EditorStylePreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function saveCustomStylePreset(name: string, style: StylePresetSnapshot): EditorStylePreset {
  const trimmed = name.trim() || "Untitled preset";
  const preset: EditorStylePreset = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: trimmed.slice(0, 48),
    builtin: false,
    createdAt: Date.now(),
    style: { ...style },
  };
  const next = [preset, ...loadCustomStylePresets()];
  writeCustomStylePresets(next);
  return preset;
}

export function renameStylePreset(id: string, name: string): EditorStylePreset[] {
  const trimmed = name.trim();
  if (!trimmed) return loadStylePresets();
  const next = loadCustomStylePresets().map((preset) =>
    preset.id === id ? { ...preset, name: trimmed.slice(0, 48) } : preset,
  );
  writeCustomStylePresets(next);
  return [...BUILTIN_STYLE_PRESETS, ...next];
}

export function deleteStylePreset(id: string): EditorStylePreset[] {
  const next = loadCustomStylePresets().filter((preset) => preset.id !== id);
  writeCustomStylePresets(next);
  return [...BUILTIN_STYLE_PRESETS, ...next];
}
