import { getAssetPath } from "@/lib/assetPath";

export const WALLPAPER_PATHS: readonly string[] = [
  "/wallp/01.webp",
  "/wallp/02.webp",
  "/wallp/03.webp",
  "/wallp/04.webp",
  "/wallp/05.webp",
  "/wallp/06.webp",
  "/wallp/07.webp",
  "/wallp/08.webp",
  "/wallp/09.webp",
  "/wallp/10.webp",
  "/wallp/11.webp",
  "/wallp/12.webp",
  "/wallp/13.webp",
  "/wallp/14.webp",
  "/wallp/15.webp",
  "/wallp/16.webp",
  "/wallp/17.webp",
  "/wallp/18.webp",
  "/wallp/19.webp",
  "/wallp/wallpaper6.webp",
  "/wallp/wallpaper10.webp",
  "/wallp/wallpaper13.webp",
  "/wallp/wallpaper14.webp",
  "/wallp/wallpaper16.webp",
  "/wallp/wallpaper17.webp",
  "/wallp/20.webp",
  "/wallp/21.webp",
  "/wallp/22.webp",
  "/wallp/23.webp",
];

export const GIF_BACKGROUND_PATHS: readonly string[] = [
  "/gif/aurora-loop.gif",
  "/gif/viridian-motion.gif",
];

export const WALLPAPER_COUNT = WALLPAPER_PATHS.length;

export const BG_GRADIENT_PATHS: readonly string[] = [
  "/bg/autumnal-peach.webp",
  "/bg/blossom-2.webp",
  "/bg/blushing-fire.webp",
  "/bg/bright-rain.webp",
  "/bg/floss.webp",
  "/bg/glass-rainbow.webp",
  "/bg/good-vibes.webp",
  "/bg/moonrise.webp",
  "/bg/ray-of-lights.webp",
  "/bg/rose-thorn.webp",
  "/bg/002-desktop.webp",
  "/bg/003-desktop.webp",
  "/bg/004-desktop.webp",
  "/bg/006-desktop.webp",
  "/bg/008-desktop.webp",
  "/bg/010-desktop.webp",
  "/bg/011-desktop.webp",
  "/bg/012-desktop.webp",
  "/bg/016-desktop.webp",
  "/bg/018-desktop.webp",
  "/bg/025-desktop.webp",
  "/bg/029-desktop.webp",
  "/bg/031-desktop.webp",
  "/bg/041-desktop.webp",
  "/bg/054-desktop.webp",
  "/bg/061-desktop.webp",
  "/bg/069-desktop.webp",
];

export const DEFAULT_WALLPAPER = WALLPAPER_PATHS[0];

export type WallpaperClassification =
  | { kind: "color"; value: string }
  | { kind: "gradient"; value: string }
  | { kind: "image"; path: string };

const GRADIENT_RE = /^(repeating-)?(linear|radial|conic)-gradient\(/;
const COLOR_FUNC_RE = /^(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\(/;
const IMAGE_URL_RE = /^(\/|https?:\/\/|file:\/\/|data:)/;
const ALLOWED_IMAGE_PREFIXES = ["/wallpapers/", "/wallp/", "/bg/", "/gif/"];

function isAllowedBundledImagePath(value: string): boolean {
  const withLeadingSlash = value.startsWith("/") ? value : `/${value}`;
  return ALLOWED_IMAGE_PREFIXES.some((prefix) => withLeadingSlash.startsWith(prefix));
}

export function classifyWallpaper(value: string): WallpaperClassification {
  const trimmed = value.trim();
  if (trimmed === "") {
    return { kind: "color", value: "#000000" };
  }
  if (trimmed.startsWith("#") || COLOR_FUNC_RE.test(trimmed)) {
    return { kind: "color", value: trimmed };
  }
  if (GRADIENT_RE.test(trimmed)) {
    return { kind: "gradient", value: trimmed };
  }
  if (IMAGE_URL_RE.test(trimmed)) {
    return { kind: "image", path: trimmed };
  }
  if (isAllowedBundledImagePath(trimmed)) {
    return { kind: "image", path: trimmed };
  }
  return { kind: "color", value: trimmed };
}

export class UnsafeImagePrefixError extends Error {
  constructor(prefixes: string[]) {
    super(`Image wallpaper path must live under one of: ${prefixes.join(", ")}`);
    this.name = "UnsafeImagePrefixError";
  }
}

export function resolveImageWallpaperUrl(imagePath: string): string {
  if (
    imagePath.startsWith("http://") ||
    imagePath.startsWith("https://") ||
    imagePath.startsWith("file://") ||
    imagePath.startsWith("data:")
  ) {
    return imagePath;
  }
  const withLeadingSlash = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  if (!isAllowedBundledImagePath(withLeadingSlash)) {
    throw new BackgroundLoadError(imagePath, new UnsafeImagePrefixError(ALLOWED_IMAGE_PREFIXES));
  }
  try {
    return getAssetPath(withLeadingSlash.slice(1));
  } catch (cause) {
    if (cause instanceof BackgroundLoadError) throw cause;
    throw new BackgroundLoadError(imagePath, cause);
  }
}

export class BackgroundLoadError extends Error {
  readonly url: string;
  readonly cause?: unknown;

  constructor(url: string, cause?: unknown) {
    super(`Failed to load background image: ${displayBasename(url)}`);
    this.name = "BackgroundLoadError";
    this.url = url;
    this.cause = cause;
  }

  get displayUrl(): string {
    return displayBasename(this.url);
  }
}

function displayBasename(url: string): string {
  if (url.startsWith("data:")) {
    return "data:...";
  }
  try {
    const parsed = new URL(url);
    const last = parsed.pathname.split("/").filter(Boolean).pop();
    return last ? decodeURIComponent(last) : "(unknown)";
  } catch {
    const last = url.split("/").filter(Boolean).pop();
    return last ?? "(unknown)";
  }
}
