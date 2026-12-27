export interface RenderRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StyledRenderRect extends RenderRect {
  fit?: "contain" | "cover";
  borderRadius: number;
  maskShape?: import("@/components/video-editor/types").WebcamMaskShape;
}

export interface Size {
  width: number;
  height: number;
}

export type WebcamLayoutPreset =
  | "camera-only"
  | "camera-cutout"
  | "split-screen"
  | "picture-in-picture"
  | "screen-left-webcam-right"
  | "webcam-left-screen-right"
  | "webcam-top-screen-bottom"
  | "screen-top-webcam-bottom"
  | "vertical-stack"
  | "dual-frame"
  | "no-webcam";
/** Webcam size as a percentage of the canvas reference dimension (10–50). */
export type WebcamSizePreset = number;

export interface WebcamLayoutShadow {
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

interface BorderRadiusRule {
  max: number;
  min: number;
  fraction: number;
}

interface OverlayTransform {
  type: "overlay";
  marginFraction: number;
  minMargin: number;
  minSize: number;
}

interface StackTransform {
  type: "stack";
  gap: number;
  screenUnits: number;
  webcamUnits: number;
  webcamPlacement: "top" | "bottom";
}

interface SplitTransform {
  type: "split";
  gapFraction: number;
  minGap: number;
  screenUnits: number;
  webcamUnits: number;
  webcamPlacement: "left" | "right";
}

export interface WebcamLayoutPresetDefinition {
  label: string;
  transform: OverlayTransform | StackTransform | SplitTransform;
  borderRadius: BorderRadiusRule;
  shadow: WebcamLayoutShadow | null;
}

export interface WebcamCompositeLayout {
  screenRect: RenderRect;
  webcamRect: StyledRenderRect | null;
  screenBorderRadius?: number;
  screenVisible?: boolean;
  webcamCutout?: boolean;
  /** When true, the video should be scaled to cover screenRect (cropping overflow). */
  screenCover?: boolean;
}

/** Convert a webcam size percentage (10–50) to a fraction of the reference dimension. */
function webcamSizeToFraction(percent: number): number {
  const safe = Number.isFinite(percent) ? percent : 17;
  const clamped = Math.max(10, Math.min(50, safe));
  return clamped / 100;
}

const MARGIN_FRACTION = 0.02;
const MAX_BORDER_RADIUS = 24;
const WEBCAM_LAYOUT_PRESET_MAP: Record<WebcamLayoutPreset, WebcamLayoutPresetDefinition> = {
  "split-screen": {
    label: "Split screen",
    transform: { type: "split", gapFraction: 0, minGap: 0, screenUnits: 7, webcamUnits: 3, webcamPlacement: "right" },
    borderRadius: { max: 0, min: 0, fraction: 0 },
    shadow: null,
  },
  "picture-in-picture": {
    label: "Picture in Picture",
    transform: {
      type: "overlay",
      marginFraction: MARGIN_FRACTION,
      minMargin: 0,
      minSize: 0,
    },
    borderRadius: {
      max: MAX_BORDER_RADIUS,
      min: 12,
      fraction: 0.12,
    },
    shadow: {
      color: "rgba(0,0,0,0.35)",
      blur: 24,
      offsetX: 0,
      offsetY: 10,
    },
  },
  "vertical-stack": {
    label: "Vertical Stack",
    transform: {
      type: "stack",
      gap: 0,
      screenUnits: 3,
      webcamUnits: 1,
      webcamPlacement: "bottom",
    },
    borderRadius: {
      max: 0,
      min: 0,
      fraction: 0,
    },
    shadow: null,
  },
  "dual-frame": {
    label: "Dual Frame",
    transform: {
      type: "split",
      gapFraction: 0.02,
      minGap: 12,
      screenUnits: 2,
      webcamUnits: 1,
      webcamPlacement: "right",
    },
    borderRadius: {
      max: MAX_BORDER_RADIUS,
      min: 12,
      fraction: 0.06,
    },
    shadow: null,
  },
  "screen-left-webcam-right": {
    label: "Screen Left + Webcam Right",
    transform: {
      type: "split",
      gapFraction: 0.025,
      minGap: 14,
      screenUnits: 2,
      webcamUnits: 1,
      webcamPlacement: "right",
    },
    borderRadius: {
      max: MAX_BORDER_RADIUS,
      min: 12,
      fraction: 0.06,
    },
    shadow: null,
  },
  "webcam-left-screen-right": {
    label: "Webcam Left + Screen Right",
    transform: {
      type: "split",
      gapFraction: 0.025,
      minGap: 14,
      screenUnits: 2,
      webcamUnits: 1,
      webcamPlacement: "left",
    },
    borderRadius: {
      max: MAX_BORDER_RADIUS,
      min: 12,
      fraction: 0.06,
    },
    shadow: null,
  },
  "webcam-top-screen-bottom": {
    label: "Webcam Top + Screen Bottom",
    transform: {
      type: "stack",
      gap: 18,
      screenUnits: 2,
      webcamUnits: 1,
      webcamPlacement: "top",
    },
    borderRadius: {
      max: MAX_BORDER_RADIUS,
      min: 12,
      fraction: 0.06,
    },
    shadow: null,
  },
  "screen-top-webcam-bottom": {
    label: "Screen Top + Webcam Bottom",
    transform: {
      type: "stack",
      gap: 18,
      screenUnits: 2,
      webcamUnits: 1,
      webcamPlacement: "bottom",
    },
    borderRadius: {
      max: MAX_BORDER_RADIUS,
      min: 12,
      fraction: 0.06,
    },
    shadow: null,
  },
  "no-webcam": {
    label: "No Webcam",
    transform: {
      type: "overlay",
      marginFraction: 0,
      minMargin: 0,
      minSize: 0,
    },
    borderRadius: {
      max: 0,
      min: 0,
      fraction: 0,
    },
    shadow: null,
  },
  "camera-only": {
    label: "Fullscreen Camera",
    transform: { type: "overlay", marginFraction: 0, minMargin: 0, minSize: 0 },
    borderRadius: { max: 0, min: 0, fraction: 0 },
    shadow: null,
  },
  "camera-cutout": {
    label: "Camera Cutout",
    transform: { type: "overlay", marginFraction: 0, minMargin: 0, minSize: 0 },
    borderRadius: { max: 0, min: 0, fraction: 0 },
    shadow: null,
  },
};

export const WEBCAM_LAYOUT_PRESETS = Object.entries(WEBCAM_LAYOUT_PRESET_MAP).map(
  ([value, preset]) => ({
    value: value as WebcamLayoutPreset,
    label: preset.label,
  }),
);

export function getWebcamLayoutPresetDefinition(
  preset: WebcamLayoutPreset = "picture-in-picture",
): WebcamLayoutPresetDefinition {
  return WEBCAM_LAYOUT_PRESET_MAP[preset] ?? WEBCAM_LAYOUT_PRESET_MAP["picture-in-picture"];
}

export function getWebcamLayoutCssBoxShadow(
  preset: WebcamLayoutPreset = "picture-in-picture",
): string {
  const shadow = getWebcamLayoutPresetDefinition(preset).shadow;
  return shadow
    ? `${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blur}px ${shadow.color}`
    : "none";
}

export function computeCompositeLayout(params: {
  canvasSize: Size;
  maxContentSize?: Size;
  screenSize: Size;
  webcamSize?: Size | null;
  layoutPreset?: WebcamLayoutPreset;
  webcamSizePreset?: WebcamSizePreset;
  webcamPosition?: { cx: number; cy: number } | null;
  webcamMaskShape?: import("@/components/video-editor/types").WebcamMaskShape;
}): WebcamCompositeLayout | null {
  const {
    canvasSize,
    maxContentSize = canvasSize,
    screenSize,
    webcamSize,
    layoutPreset = "picture-in-picture",
    webcamSizePreset = 17,
    webcamPosition,
    webcamMaskShape = "rectangle",
  } = params;
  const { width: canvasWidth, height: canvasHeight } = canvasSize;
  const { width: screenWidth, height: screenHeight } = screenSize;

  // "no-webcam" preset: hide the webcam entirely, screen fills the canvas normally
  if (layoutPreset === "no-webcam") {
    const screenRect = centerRect({
      canvasSize,
      size: screenSize,
      maxSize: maxContentSize,
    });
    return { screenRect, webcamRect: null };
  }

  const webcamWidth = webcamSize?.width;
  const webcamHeight = webcamSize?.height;
  const preset = getWebcamLayoutPresetDefinition(layoutPreset);

  const MAX_STAGE_FRACTION = webcamSizeToFraction(webcamSizePreset);

  if (canvasWidth <= 0 || canvasHeight <= 0 || screenWidth <= 0 || screenHeight <= 0) {
    return null;
  }

  if (layoutPreset === "camera-only") {
    if (!webcamWidth || !webcamHeight || webcamWidth <= 0 || webcamHeight <= 0) {
      return {
        screenRect: centerRect({ canvasSize, size: screenSize, maxSize: maxContentSize }),
        webcamRect: null,
        screenVisible: true,
      };
    }
    const width = canvasWidth;
    const height = canvasHeight;
    const x = 0;
    const y = 0;
    return {
      screenRect: centerRect({ canvasSize, size: screenSize, maxSize: maxContentSize }),
      webcamRect: { x, y, width, height, borderRadius: 0, maskShape: "rectangle" },
      screenVisible: false,
      webcamCutout: false,
    };
  }

  if (preset.transform.type === "stack") {
    if (!webcamWidth || !webcamHeight || webcamWidth <= 0 || webcamHeight <= 0) {
      if (layoutPreset === "vertical-stack") {
        return {
          screenRect: { x: 0, y: 0, width: canvasWidth, height: canvasHeight },
          webcamRect: null,
          screenCover: false,
        };
      }
      return {
        screenRect: centerRect({
          canvasSize,
          size: screenSize,
          maxSize: maxContentSize,
        }),
        webcamRect: null,
        screenCover: false,
      };
    }

    const contentWidth = Math.min(canvasWidth, Math.max(1, Math.round(maxContentSize.width)));
    const contentHeight = Math.min(canvasHeight, Math.max(1, Math.round(maxContentSize.height)));
    const contentX = Math.max(0, Math.floor((canvasWidth - contentWidth) / 2));
    const contentY = Math.max(0, Math.floor((canvasHeight - contentHeight) / 2));
    const gap = Math.min(
      Math.max(0, preset.transform.gap),
      Math.max(0, Math.floor(contentHeight * 0.2)),
    );
    const totalUnits = preset.transform.screenUnits + preset.transform.webcamUnits;
    const availableHeight = Math.max(1, contentHeight - gap);
    const webcamSlotHeight = Math.max(
      1,
      Math.round(availableHeight * (params.webcamSizePreset !== undefined && layoutPreset !== "vertical-stack"
        ? MAX_STAGE_FRACTION : preset.transform.webcamUnits / totalUnits)),
    );
    const screenSlotHeight = Math.max(1, availableHeight - webcamSlotHeight);
    const screenY =
      preset.transform.webcamPlacement === "top" ? contentY + webcamSlotHeight + gap : contentY;
    const webcamY =
      preset.transform.webcamPlacement === "top" ? contentY : contentY + screenSlotHeight + gap;
    const webcamBorderRadius = Math.min(
      preset.borderRadius.max,
      Math.max(
        preset.borderRadius.min,
        Math.round(Math.min(contentWidth, webcamSlotHeight) * preset.borderRadius.fraction),
      ),
    );

    const webcamSlot = { x: contentX, y: webcamY, width: contentWidth, height: webcamSlotHeight };
    const webcamFrame = layoutPreset === "vertical-stack" ? webcamSlot : centerRectInBounds({
      bounds: webcamSlot, size: { width: webcamWidth, height: webcamHeight }, maxSize: webcamSlot,
    });

    return {
      screenRect: {
        x: contentX,
        y: screenY,
        width: contentWidth,
        height: screenSlotHeight,
      },
      screenBorderRadius: webcamBorderRadius,
      webcamRect: {
        ...webcamFrame,
        borderRadius: webcamBorderRadius,
        maskShape: "rectangle",
        fit: "contain",
      },
      screenCover: false,
    };
  }
  if (preset.transform.type === "split") {
    const screenRect = centerRect({
      canvasSize,
      size: screenSize,
      maxSize: maxContentSize,
    });

    if (!webcamWidth || !webcamHeight || webcamWidth <= 0 || webcamHeight <= 0) {
      return { screenRect, webcamRect: null };
    }

    const contentWidth = Math.min(canvasWidth, Math.max(1, Math.round(maxContentSize.width)));
    const contentHeight = Math.min(canvasHeight, Math.max(1, Math.round(maxContentSize.height)));
    const contentX = Math.max(0, Math.floor((canvasWidth - contentWidth) / 2));
    const contentY = Math.max(0, Math.floor((canvasHeight - contentHeight) / 2));
    const gap = Math.min(Math.floor(contentWidth * 0.2), Math.max(
      preset.transform.minGap,
      Math.round(contentWidth * preset.transform.gapFraction),
    ));
    const totalUnits = preset.transform.screenUnits + preset.transform.webcamUnits;
    const availableWidth = Math.max(1, contentWidth - gap);
    const screenSlotWidth = Math.max(
      1,
      Math.round(availableWidth * (params.webcamSizePreset !== undefined && layoutPreset !== "dual-frame"
        ? 1 - MAX_STAGE_FRACTION : preset.transform.screenUnits / totalUnits)),
    );
    const webcamSlotWidth = Math.max(1, availableWidth - screenSlotWidth);

    const webcamFirst = preset.transform.webcamPlacement === "left";
    const screenX = webcamFirst ? contentX + webcamSlotWidth + gap : contentX;
    const webcamX = webcamFirst ? contentX : contentX + screenSlotWidth + gap;

    const screenSlot = {
      x: screenX,
      y: contentY,
      width: screenSlotWidth,
      height: contentHeight,
    };
    const webcamSlot = {
      x: webcamX,
      y: contentY,
      width: webcamSlotWidth,
      height: contentHeight,
    };

    const webcamBorderRadius = Math.min(
      preset.borderRadius.max,
      Math.max(
        preset.borderRadius.min,
        Math.round(Math.min(webcamSlot.width, webcamSlot.height) * preset.borderRadius.fraction),
      ),
    );

    return {
      screenRect: screenSlot,
      screenBorderRadius: webcamBorderRadius,
      webcamRect: {
        x: webcamSlot.x,
        y: webcamSlot.y,
        width: webcamSlot.width,
        height: webcamSlot.height,
        borderRadius: webcamBorderRadius,
        maskShape: "rectangle",
      },
      screenCover: layoutPreset === "split-screen",
    };
  }

  const transform = preset.transform;
  const screenRect = centerRect({
    canvasSize,
    size: screenSize,
    maxSize: maxContentSize,
  });

  if (!webcamWidth || !webcamHeight || webcamWidth <= 0 || webcamHeight <= 0) {
    return { screenRect, webcamRect: null };
  }

  const margin = Math.max(
    transform.minMargin,
    Math.round(Math.min(canvasWidth, canvasHeight) * transform.marginFraction),
  );
  // Use geometric mean so the webcam occupies a consistent visual proportion
  // regardless of whether the canvas is portrait or landscape.
  const referenceDim = Math.sqrt(canvasWidth * canvasHeight);
  const maxWidth = Math.max(transform.minSize, referenceDim * MAX_STAGE_FRACTION);
  const maxHeight = Math.max(transform.minSize, referenceDim * MAX_STAGE_FRACTION);
  const scale = Math.min(maxWidth / webcamWidth, maxHeight / webcamHeight);
  let width = Math.round(webcamWidth * scale);
  let height = Math.round(webcamHeight * scale);

  // Shape-specific dimension adjustments
  if (webcamMaskShape === "circle" || webcamMaskShape === "square") {
    const side = Math.min(width, height);
    width = side;
    height = side;
  }

  let webcamX: number;
  let webcamY: number;

  if (webcamPosition) {
    // Custom position: cx/cy represent the center of the webcam as a fraction of the canvas
    webcamX = Math.round(webcamPosition.cx * canvasWidth - width / 2);
    webcamY = Math.round(webcamPosition.cy * canvasHeight - height / 2);
    // Clamp to stay within canvas bounds
    webcamX = Math.max(0, Math.min(canvasWidth - width, webcamX));
    webcamY = Math.max(0, Math.min(canvasHeight - height, webcamY));
  } else {
    // Default: bottom-right with margin
    webcamX = Math.max(0, Math.round(canvasWidth - margin - width));
    webcamY = Math.max(0, Math.round(canvasHeight - margin - height));
  }

  // Shape-specific border radius
  let borderRadius: number;
  if (webcamMaskShape === "rounded") {
    borderRadius = Math.round(Math.min(width, height) * 0.3);
  } else if (webcamMaskShape === "circle") {
    borderRadius = Math.round(Math.min(width, height) / 2);
  } else {
    borderRadius = Math.min(
      preset.borderRadius.max,
      Math.max(
        preset.borderRadius.min,
        Math.round(Math.min(width, height) * preset.borderRadius.fraction),
      ),
    );
  }

  const isCutout = layoutPreset === "camera-cutout";

  return {
    screenRect,
    webcamRect: {
      x: webcamX,
      y: webcamY,
      width,
      height,
      borderRadius: isCutout ? 0 : borderRadius,
      maskShape: isCutout ? "rectangle" : webcamMaskShape,
    },
    webcamCutout: isCutout,
  };
}

function centerRect(params: { canvasSize: Size; size: Size; maxSize: Size }): RenderRect {
  const { canvasSize, size, maxSize } = params;
  return centerRectInBounds({
    bounds: { x: 0, y: 0, width: canvasSize.width, height: canvasSize.height },
    size,
    maxSize,
  });
}

function centerRectInBounds(params: { bounds: RenderRect; size: Size; maxSize: Size }): RenderRect {
  const { bounds, size, maxSize } = params;
  const { x: boundsX, y: boundsY, width: boundsWidth, height: boundsHeight } = bounds;
  const { width, height } = size;
  const { width: maxWidth, height: maxHeight } = maxSize;
  const scale = Math.min(maxWidth / width, maxHeight / height);
  const resolvedWidth = Math.round(width * scale);
  const resolvedHeight = Math.round(height * scale);

  if (
    maxWidth >= boundsWidth &&
    maxHeight >= boundsHeight &&
    Math.abs(boundsWidth - resolvedWidth) <= 1 &&
    Math.abs(boundsHeight - resolvedHeight) <= 1
  ) {
    return {
      x: boundsX,
      y: boundsY,
      width: boundsWidth,
      height: boundsHeight,
    };
  }

  return {
    x: boundsX + Math.max(0, Math.floor((boundsWidth - resolvedWidth) / 2)),
    y: boundsY + Math.max(0, Math.floor((boundsHeight - resolvedHeight) / 2)),
    width: resolvedWidth,
    height: resolvedHeight,
  };
}

export function reactiveWebcamScale(scale: number): number {
  return Math.max(0.72, 1 / Math.sqrt(Math.max(1, scale)));
}

/** These layouts keep the camera in a separate, stationary panel. */
export function isPanelWebcamLayout(preset: WebcamLayoutPreset = "picture-in-picture"): boolean {
  return getWebcamLayoutPresetDefinition(preset).transform.type !== "overlay";
}

export const CAMERA_LAYOUT_TRANSITION_MS = 280;

export interface ActiveCameraLayoutConfig {
  layoutPreset: WebcamLayoutPreset;
  webcamMaskShape: import("@/components/video-editor/types").WebcamMaskShape;
  webcamSizePreset: WebcamSizePreset;
  webcamPosition: { cx: number; cy: number } | null;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRect(a: RenderRect, b: RenderRect, t: number): RenderRect {
  return {
    x: lerpNumber(a.x, b.x, t),
    y: lerpNumber(a.y, b.y, t),
    width: lerpNumber(a.width, b.width, t),
    height: lerpNumber(a.height, b.height, t),
  };
}

/**
 * Resolve the active camera layout preset/config at `timeMs` from timeline
 * `cameraLayoutRegions`, smoothly interpolating geometry across region boundaries.
 */
export function resolveCameraLayoutAtTime(params: {
  regions?: readonly import("@/components/video-editor/types").CameraLayoutRegion[];
  timeMs: number;
  fallback: ActiveCameraLayoutConfig;
  canvasSize: Size;
  maxContentSize?: Size;
  screenSize: Size;
  webcamSize?: Size | null;
}): {
  activeConfig: ActiveCameraLayoutConfig;
  layout: WebcamCompositeLayout | null;
} {
  const { regions, timeMs, fallback, canvasSize, maxContentSize, screenSize, webcamSize } = params;
  const sorted = regions?.length ? [...regions].sort((a, b) => a.startMs - b.startMs) : [];
  const activeRegion = sorted.find((r) => timeMs >= r.startMs && timeMs < r.endMs) ?? null;

  const configFor = (
    region: import("@/components/video-editor/types").CameraLayoutRegion | null,
  ): ActiveCameraLayoutConfig =>
    region
      ? {
          layoutPreset: region.layoutPreset,
          webcamMaskShape: region.webcamMaskShape ?? fallback.webcamMaskShape,
          webcamSizePreset: region.webcamSizePreset ?? fallback.webcamSizePreset,
          webcamPosition:
            region.webcamPosition !== undefined ? region.webcamPosition : fallback.webcamPosition,
        }
      : fallback;

  const activeConfig = configFor(activeRegion);
  const targetLayout = computeCompositeLayout({
    canvasSize,
    maxContentSize,
    screenSize,
    webcamSize,
    layoutPreset: activeConfig.layoutPreset,
    webcamSizePreset: activeConfig.webcamSizePreset,
    webcamPosition: activeConfig.webcamPosition,
    webcamMaskShape: activeConfig.webcamMaskShape,
  });

  if (!targetLayout || sorted.length === 0) {
    return { activeConfig, layout: targetLayout };
  }

  // Smoothly interpolate when entering a region or returning to fallback after a region ends.
  let fromConfig: ActiveCameraLayoutConfig | null = null;
  let rawT = 1;

  if (activeRegion && timeMs - activeRegion.startMs < CAMERA_LAYOUT_TRANSITION_MS) {
    const prevRegion =
      sorted.filter((r) => r.endMs <= activeRegion.startMs).at(-1) ?? null;
    const isContiguous =
      prevRegion !== null && Math.abs(activeRegion.startMs - prevRegion.endMs) <= 40;
    fromConfig = configFor(isContiguous ? prevRegion : null);
    rawT = Math.max(0, Math.min(1, (timeMs - activeRegion.startMs) / CAMERA_LAYOUT_TRANSITION_MS));
  } else if (!activeRegion) {
    const justEnded = sorted
      .filter((r) => timeMs >= r.endMs && timeMs - r.endMs < CAMERA_LAYOUT_TRANSITION_MS)
      .at(-1);
    if (justEnded) {
      fromConfig = configFor(justEnded);
      rawT = Math.max(0, Math.min(1, (timeMs - justEnded.endMs) / CAMERA_LAYOUT_TRANSITION_MS));
    }
  }

  if (!fromConfig || rawT >= 1) {
    return { activeConfig, layout: targetLayout };
  }

  const fromLayout = computeCompositeLayout({
    canvasSize,
    maxContentSize,
    screenSize,
    webcamSize,
    layoutPreset: fromConfig.layoutPreset,
    webcamSizePreset: fromConfig.webcamSizePreset,
    webcamPosition: fromConfig.webcamPosition,
    webcamMaskShape: fromConfig.webcamMaskShape,
  });

  if (!fromLayout) {
    return { activeConfig, layout: targetLayout };
  }

  const t = easeInOutCubic(rawT);
  const screenRect = lerpRect(fromLayout.screenRect, targetLayout.screenRect, t);
  const webcamRect =
    fromLayout.webcamRect && targetLayout.webcamRect
      ? {
          ...targetLayout.webcamRect,
          ...lerpRect(fromLayout.webcamRect, targetLayout.webcamRect, t),
          borderRadius: lerpNumber(
            fromLayout.webcamRect.borderRadius,
            targetLayout.webcamRect.borderRadius,
            t,
          ),
        }
      : targetLayout.webcamRect;

  return {
    activeConfig,
    layout: {
      ...targetLayout,
      screenRect,
      webcamRect,
      screenBorderRadius: lerpNumber(
        fromLayout.screenBorderRadius ?? 0,
        targetLayout.screenBorderRadius ?? 0,
        t,
      ),
    },
  };
}
