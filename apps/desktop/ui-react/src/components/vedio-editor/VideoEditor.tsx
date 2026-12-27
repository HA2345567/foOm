import { analyzeCameraFaces } from "@/lib/cameraFaceTrack";
import { SoundtrackPreview } from "./SoundtrackPreview";
import { NoiseReductionPreview } from "./NoiseReductionPreview";
import type { Soundtrack } from "@/lib/soundtrack";
import { captionsToSrt, retimeCaptions } from "@/lib/captionExport";
import { normalizeTrimRegions } from "@/lib/exporter/trimRegions";
import { applyRippleShift } from "./timeline/rippleUtils";
import type { LoupeRegion } from "./types";
import { shortcutEventsToAnnotations, type ShortcutTelemetryEvent } from "@/lib/shortcutOverlay";
import { CAPTION_MODEL_NOTICE } from "@/lib/localTranscription";
import type { Span } from "dnd-timeline";
import "./editor-studio.css";
import {
  FolderOpen,
  Languages,
  Save,
  Video,
  Share2,
  Film,
  Image as ImageIcon,
  Download,
  Settings2,
  Sparkles,
  Undo2,
  Redo2,
} from "@/components/icons/MacIcons";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from "react-resizable-panels";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n, useScopedT } from "@/contexts/I18nContext";
import { useShortcuts } from "@/contexts/ShortcutsContext";
import { INITIAL_EDITOR_STATE, useEditorHistory } from "@/hooks/useEditorHistory";
import { type Locale } from "@/i18n/config";
import { getAvailableLocales, getLocaleName } from "@/i18n/loader";
import {
  captionSegmentsToAnnotationRegions,
  extractMono16kFromVideoUrl,
  MAX_CAPTION_AUDIO_SEC,
  reconcileAutoCaptionTimelineGaps,
  shiftTrimRegionsMsForCaptionBuffer,
  transcribeMono16kToSegments,
  trimLeadingSilenceMono16k,
} from "@/lib/captioning";
import {
  detectSilenceSegments,
  createTrimRegionsFromSilence,
  createSpeedRegionsFromSilence,
} from "@/lib/silenceRemoval";
import { hasNativeCursorRecordingData } from "@/lib/cursor/nativeCursor";
import {
  calculateEffectiveSourceDimensions,
  calculateMp4ExportSettings,
  calculateOutputDimensions,
  type ExportFormat,
  type ExportProgress,
  type ExportQuality,
  type ExportSettings,
  GIF_SIZE_PRESETS,
  GIF_FRAME_RATES,
  GifExporter,
  type GifFrameRate,
  type GifSizePreset,
  VideoExporter,
} from "@/lib/exporter";
import { computeFrameStepTime } from "@/lib/frameStep";
import type { CursorCaptureMode, ProjectMedia } from "@/lib/recordingSession";
import { matchesShortcut } from "@/lib/shortcuts";
import {
  getExportFolder,
  getProjectFolder,
  loadUserPreferences,
  parentDirectoryOf,
  saveUserPreferences,
} from "@/lib/userPreferences";
import { BackgroundLoadError } from "@/lib/wallpaper";
import { nativeBridgeClient, useCursorRecordingData, useCursorTelemetry } from "@/native";
import type { NativePlatform } from "@/native/contracts";
import {
  getAspectRatioValue,
  getNativeAspectRatioValue,
  isPortraitAspectRatio,
} from "@/utils/aspectRatioUtils";
import { EditorEmptyState } from "./EditorEmptyState";
import { ExportDialog } from "./ExportDialog";
import { StylePresetsMenu } from "./StylePresetsMenu";
import {
  DEFAULT_CURSOR_SETTINGS,
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_GIF_SETTINGS,
  DEFAULT_SOURCE_DIMENSIONS,
} from "./editorDefaults";
import PlaybackControls from "./PlaybackControls";
import {
  clearRecoverySnapshot,
  createProjectData,
  createProjectSnapshot,
  deriveNextId,
  fromFileUrl,
  hasProjectUnsavedChanges,
  normalizeProjectEditor,
  resolveProjectMedia,
  saveRecoverySnapshot,
  toFileUrl,
  validateProjectData,
} from "./projectPersistence";
import { SettingsPanel } from "./SettingsPanel";
import { LayoutControls } from "./LayoutControls";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import TimelineEditor from "./timeline/TimelineEditor";
import { buildAutoZoomSuggestions } from "./timeline/zoomSuggestionUtils";
import { MOTION_PRESETS } from "@/lib/motion/config";
import { planZooms } from "@/lib/motion/planner";
import { buildMotionZoomRegions, retimeZoomRegion } from "@/lib/motion/editor";
import { samplePlannedCamera } from "@/lib/motion/camera";
import {
  type AnnotationRegion,
  type BlurData,
  clampFocusToDepth,
  DEFAULT_ANNOTATION_POSITION,
  DEFAULT_ANNOTATION_SIZE,
  DEFAULT_ANNOTATION_STYLE,
  DEFAULT_BLUR_DATA,
  DEFAULT_FIGURE_DATA,
  DEFAULT_PLAYBACK_SPEED,
  DEFAULT_ZOOM_DEPTH,
  type FigureData,
  type PlaybackSpeed,
  type Rotation3DPreset,
  type SpeedRegion,
  type TrimRegion,
  ZOOM_DEPTH_SCALES,
  type ZoomDepth,
  type ZoomFocus,
  type ZoomFocusMode,
  type ZoomRegion,
} from "./types";
import { UnsavedChangesDialog } from "./UnsavedChangesDialog";
import VideoPlayback, { VideoPlaybackRef } from "./VideoPlayback";

/** Single Sonner slot so auto-caption phases update in place instead of stacking. */
const AUTO_CAPTION_PROGRESS_TOAST_ID = "auto-caption-progress";

function isClickInteractionType(interactionType: string | null | undefined) {
  return (
    interactionType === "click" ||
    interactionType === "double-click" ||
    interactionType === "right-click" ||
    interactionType === "middle-click"
  );
}

interface ExportDiagnostics {
  formatLabel: "GIF" | "Video";
  reason?: string;
  sourcePath?: string | null;
  width?: number;
  height?: number;
  frameRate?: number;
  codec?: string;
  bitrate?: number;
}

function getFileNameForDiagnostics(filePath?: string | null) {
  if (!filePath) return "unknown";

  try {
    const url = new URL(filePath);
    if (url.protocol === "file:") {
      return decodeURIComponent(url.pathname).split(/[\\/]/).pop() || filePath;
    }
  } catch {
    // Treat non-URL values as filesystem paths.
  }

  return filePath.split(/[\\/]/).pop() || filePath;
}

function buildExportDiagnosticMessage(diagnostics: ExportDiagnostics) {
  const details = [
    diagnostics.reason ? `Reason: ${diagnostics.reason}` : null,
    `Source: ${getFileNameForDiagnostics(diagnostics.sourcePath)}`,
    diagnostics.width && diagnostics.height
      ? `Output: ${diagnostics.width}x${diagnostics.height}${
          diagnostics.frameRate ? ` @ ${diagnostics.frameRate} fps` : ""
        }`
      : null,
    diagnostics.codec ? `Codec: ${diagnostics.codec}` : null,
    diagnostics.bitrate ? `Bitrate: ${Math.round(diagnostics.bitrate / 1_000_000)} Mbps` : null,
    `VideoEncoder: ${"VideoEncoder" in window ? "available" : "unavailable"}`,
  ].filter(Boolean);

  return `${diagnostics.formatLabel} export failed\n${details.join("\n")}`;
}

function buildSaveDiagnosticMessage(formatLabel: "GIF" | "Video", reason?: string) {
  return `${formatLabel} export save failed${reason ? `\nReason: ${reason}` : ""}`;
}

const CAPTION_WORD_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

const MP4_EXPORT_QUALITY_LABELS: Record<ExportQuality, string> = {
  medium: "720P",
  good: "1080P",
  source: "SOURCE",
};

export default function VideoEditor() {
  const {
    state: editorState,
    pushState,
    updateState,
    commitState,
    undo,
    redo,
    resetState,
  } = useEditorHistory(INITIAL_EDITOR_STATE);

  const {
    zoomRegions,
    autoZoomEnabled,
    motionPreset,
    deletedMotionAnchors,
    autoFocusAll,
    trimRegions,
    speedRegions,
    annotationRegions,
    cameraLayoutRegions,
    cropRegion,
    wallpaper,
    shadowIntensity,
    showBlur,
    showTrimWaveform,
    motionBlurAmount,
    borderRadius,
    padding,
    paddingEdges,
    aspectRatio,
    webcamLayoutPreset,
    webcamMaskShape,
    webcamMirrored,
    webcamReactiveZoom,
      webcamFaceTrack,
      webcamColorGrading,
    webcamSizePreset,
    webcamPosition,
    threeDRotationPreset = null,
    threeDReflection = 0,
  } = editorState;

  // Non-undoable state
  const [videoPath, setVideoPath] = useState<string | null>(null);
  const [videoSourcePath, setVideoSourcePath] = useState<string | null>(null);
  const [webcamVideoPath, setWebcamVideoPath] = useState<string | null>(null);
  const [webcamVideoSourcePath, setWebcamVideoSourcePath] = useState<string | null>(null);
  const [currentProjectPath, setCurrentProjectPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const durationRef = useRef(duration);
  durationRef.current = duration;

  const [soundtrack, setSoundtrack] = useState<Soundtrack | null>(null);
  const [resolvedVideoPath, setResolvedVideoPath] = useState("");

  useEffect(() => {
    let active = true;
    const resolve = async () => {
      const api = window.electronAPI || window.foomNative;
      if (api && typeof api.resolveVideoPath === "function") {
        const vSrc = videoPath ? await api.resolveVideoPath(videoPath) : "";
        if (active) {
          setResolvedVideoPath(vSrc);
        }
      } else {
        if (active) {
          setResolvedVideoPath(videoPath || "");
        }
      }
    };
    resolve();
    return () => {
      active = false;
    };
  }, [videoPath]);

  const [selectedZoomId, setSelectedZoomId] = useState<string | null>(null);
  const [isPreviewingZoom, setIsPreviewingZoom] = useState(false);
  const [selectedTrimId, setSelectedTrimId] = useState<string | null>(null);
  const [selectedSpeedId, setSelectedSpeedId] = useState<string | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [selectedBlurId, setSelectedBlurId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isPreparingExport, setIsPreparingExport] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [rippleEdit, setRippleEdit] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [customProjectTitle, setCustomProjectTitle] = useState<string | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [backgroundOpacity, setBackgroundOpacity] = useState(1);
  const [backgroundFit, setBackgroundFit] = useState<"cover" | "contain" | "fill">("cover");
  const [frameBorderWidth, setFrameBorderWidth] = useState(0);
  const [frameBorderColor, setFrameBorderColor] = useState("#ffffff");
  const [frameBorderOpacity, setFrameBorderOpacity] = useState(0.25);
  const [loupeRegions, setLoupeRegions] = useState<LoupeRegion[]>([]);
  const [selectedLoupeId, setSelectedLoupeId] = useState<string | null>(null);
  const [recentProjects, setRecentProjects] = useState<Array<{ id?: string; title?: string; path: string }>>(() => {
    try {
      const raw = localStorage.getItem("foom-recent-projects");
      return raw ? (JSON.parse(raw) as Array<{ id?: string; title?: string; path: string }>) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!videoPath || duration <= 0) return;
    try {
      const raw = localStorage.getItem("foom-pending-shortcut-events");
      if (!raw) return;
      localStorage.removeItem("foom-pending-shortcut-events");
      const events = JSON.parse(raw) as ShortcutTelemetryEvent[];
      const annotations = shortcutEventsToAnnotations(events, Math.round(duration * 1000));
      if (annotations.length > 0) {
        pushState((prev) => ({
          annotationRegions: [...prev.annotationRegions, ...annotations],
        }));
      }
    } catch {
      // Ignore malformed pending shortcut telemetry.
    }
  }, [duration, pushState, videoPath]);
  const [exportQuality, setExportQuality] = useState<ExportQuality>(
    DEFAULT_EXPORT_SETTINGS.quality,
  );
  const [exportFormat, setExportFormat] = useState<ExportFormat>(DEFAULT_EXPORT_SETTINGS.format);
  const [gifFrameRate, setGifFrameRate] = useState<GifFrameRate>(DEFAULT_GIF_SETTINGS.frameRate);
  const [gifLoop, setGifLoop] = useState(DEFAULT_GIF_SETTINGS.loop);
  const [gifSizePreset, setGifSizePreset] = useState<GifSizePreset>(
    DEFAULT_GIF_SETTINGS.sizePreset,
  );
  const [noiseReductionEnabled, setNoiseReductionEnabled] = useState(
    DEFAULT_EXPORT_SETTINGS.noiseReduction.enabled,
  );
  const [noiseReductionAmount, setNoiseReductionAmount] = useState(
    DEFAULT_EXPORT_SETTINGS.noiseReduction.amount,
  );
  const [noiseReductionMode, setNoiseReductionMode] = useState<"standard" | "vocal-focus">("standard");
  const [lastExportedBlob, setLastExportedBlob] = useState<Blob | null>(null);
  const [exportedFilePath, setExportedFilePath] = useState<string | null>(null);

  const [lastSavedSnapshot, setLastSavedSnapshot] = useState<string | null>(null);
  const [unsavedExport, setUnsavedExport] = useState<{
    arrayBuffer: ArrayBuffer;
    fileName: string;
    format: string;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showCloseConfirmDialog, setShowCloseConfirmDialog] = useState(false);
  // Unsaved-changes confirmation for New Project / Load Project.
  // The window-close flow uses showCloseConfirmDialog above.
  const [confirmDialogVariant, setConfirmDialogVariant] = useState<
    "newProject" | "loadProject" | "newRecording" | null
  >(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const cursorTelemetrySourcePath = videoSourcePath ?? (videoPath ? fromFileUrl(videoPath) : null);
  const {
    samples: cursorTelemetry,
    loading: cursorTelemetryLoading,
    error: cursorTelemetryError,
  } = useCursorTelemetry(cursorTelemetrySourcePath);
  const { data: cursorRecordingData, error: cursorRecordingDataError, loading: motionLoading } =
    useCursorRecordingData(cursorTelemetrySourcePath);
  const motion = cursorRecordingData?.motion;
  const [showMotionDebug, setShowMotionDebug] = useState(false);
  const debugPose = showMotionDebug ? samplePlannedCamera(zoomRegions, currentTime * 1000) : null;
  const debugRegion = showMotionDebug ? zoomRegions.find(region =>
    region.motionReason && currentTime * 1000 >= region.startMs && currentTime * 1000 < region.endMs
  ) : null;
  const debugEvent = showMotionDebug ? motion?.events.reduce<typeof motion.events[number] | null>(
    (last, event) => event.type !== "move" && event.timeMs <= currentTime * 1000 ? event : last,
    null,
  ) : null;
  const cursorClickTimestamps = useMemo<number[]>(() => {
    const recordingClicks =
      cursorRecordingData?.samples
        .filter((sample) => isClickInteractionType(sample.interactionType))
        .map((sample) => sample.timeMs) ?? [];
    if (recordingClicks.length > 0) {
      return recordingClicks;
    }

    return cursorTelemetry
      .filter((sample) => isClickInteractionType(sample.interactionType))
      .map((sample) => sample.timeMs);
  }, [cursorRecordingData, cursorTelemetry]);

  // Cursor & motion blur visual settings (non-undoable preferences)
  const [showCursor, setShowCursor] = useState(DEFAULT_CURSOR_SETTINGS.show);
  const [cursorSize, setCursorSize] = useState(DEFAULT_CURSOR_SETTINGS.size);
  const [cursorSmoothing, setCursorSmoothing] = useState(DEFAULT_CURSOR_SETTINGS.smoothing);
  const [cursorMotionBlur, setCursorMotionBlur] = useState(DEFAULT_CURSOR_SETTINGS.motionBlur);
  const [cursorClickBounce, setCursorClickBounce] = useState(DEFAULT_CURSOR_SETTINGS.clickBounce);
  const [cursorClipToBounds, setCursorClipToBounds] = useState(
    DEFAULT_CURSOR_SETTINGS.clipToBounds,
  );
  const [cursorTheme, setCursorTheme] = useState(DEFAULT_CURSOR_SETTINGS.theme);
  const [nativePlatform, setNativePlatform] = useState<NativePlatform | null>(null);
  const [recordingCursorCaptureMode, setRecordingCursorCaptureMode] =
    useState<CursorCaptureMode | null>(null);

  const videoPlaybackRef = useRef<VideoPlaybackRef>(null);

  const gifOutputDimensions = useMemo(() => {
    const video = videoPlaybackRef.current?.video;
    const sourceWidth = video?.videoWidth || DEFAULT_SOURCE_DIMENSIONS.width;
    const sourceHeight = video?.videoHeight || DEFAULT_SOURCE_DIMENSIONS.height;
    const effectiveSourceDimensions = calculateEffectiveSourceDimensions(
      sourceWidth,
      sourceHeight,
      cropRegion,
    );
    const aspectRatioValue =
      aspectRatio === "native"
        ? getNativeAspectRatioValue(sourceWidth, sourceHeight, cropRegion)
        : getAspectRatioValue(aspectRatio);
    return calculateOutputDimensions(
      effectiveSourceDimensions.width,
      effectiveSourceDimensions.height,
      gifSizePreset,
      GIF_SIZE_PRESETS,
      aspectRatioValue,
    );
  }, [videoPlaybackRef, cropRegion, aspectRatio, gifSizePreset]);

  const getMp4ExportDimensions = useCallback(
    (quality: ExportQuality) => {
      const video = videoPlaybackRef.current?.video;
      const sourceWidth = video?.videoWidth || DEFAULT_SOURCE_DIMENSIONS.width;
      const sourceHeight = video?.videoHeight || DEFAULT_SOURCE_DIMENSIONS.height;
      const effectiveSourceDimensions = calculateEffectiveSourceDimensions(
        sourceWidth,
        sourceHeight,
        cropRegion,
      );
      const aspectRatioValue =
        aspectRatio === "native"
          ? getNativeAspectRatioValue(sourceWidth, sourceHeight, cropRegion)
          : getAspectRatioValue(aspectRatio);
      return calculateMp4ExportSettings({
        quality,
        sourceWidth: effectiveSourceDimensions.width,
        sourceHeight: effectiveSourceDimensions.height,
        aspectRatioValue,
      });
    },
    [videoPlaybackRef, cropRegion, aspectRatio],
  );

  const nextZoomIdRef = useRef(1);
  const nextTrimIdRef = useRef(1);
  const nextSpeedIdRef = useRef(1);

  const { shortcuts, isMac } = useShortcuts();
  // Windows recordings include captured cursor assets. macOS hides the system
  // cursor in ScreenCaptureKit and renders telemetry samples with OpenScreen's
  // default arrow asset for the editable overlay.
  const hasEditableCursorRecording =
    recordingCursorCaptureMode === "editable-overlay" &&
    (nativePlatform === "win32" || nativePlatform === "darwin") &&
    hasNativeCursorRecordingData(cursorRecordingData);
  const isBrowserPreview = Boolean((window.electronAPI || window.foomNative)?.isBrowserPreview);
  // In system cursor mode, the system cursor is already baked into the video.
  // Only show the overlay and settings if we recorded in editable-overlay mode,
  // or if we have telemetry and the capture mode is not explicitly "system" (except in browser preview).
  const hasTelemetryCursor =
    cursorTelemetry.length > 0 && (recordingCursorCaptureMode !== "system" || isBrowserPreview);
  const effectiveShowCursor = showCursor && (hasEditableCursorRecording || hasTelemetryCursor);
  const showCursorSettings = hasEditableCursorRecording || hasTelemetryCursor;
  const { locale, setLocale, t: rawT } = useI18n();
  const t = useScopedT("editor");
  const ts = useScopedT("settings");
  const tt = useScopedT("timeline");
  const availableLocales = getAvailableLocales();

  const nextAnnotationIdRef = useRef(1);
  const nextAnnotationZIndexRef = useRef(1);
  const isAutoCaptioningRef = useRef(false);
  const captionAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => captionAbortRef.current?.abort(), []);
  const isExportStartingRef = useRef(false);
  const [isAutoCaptioning, setIsAutoCaptioning] = useState(false);
  const [isRemovingSilence, setIsRemovingSilence] = useState(false);
  const [analyzingCameraFaces, setAnalyzingCameraFaces] = useState(false);
  const cameraFaceAnalysis = useRef<AbortController | null>(null);
  const cameraAnalysisTake = useRef(videoPath);
  cameraAnalysisTake.current = videoPath;
  useEffect(() => {
    setAnalyzingCameraFaces(false);
    return () => cameraFaceAnalysis.current?.abort();
  }, [videoPath, webcamVideoPath]);
  const [showAutoCaptionsDialog, setShowAutoCaptionsDialog] = useState(false);
  const [captionWordsMin, setCaptionWordsMin] = useState(2);
  const [captionWordsMax, setCaptionWordsMax] = useState(7);
  const exporterRef = useRef<VideoExporter | null>(null);

  const annotationOnlyRegions = useMemo(
    () => annotationRegions.filter((region) => region.type !== "blur"),
    [annotationRegions],
  );
  const blurRegions = useMemo(
    () => annotationRegions.filter((region) => region.type === "blur"),
    [annotationRegions],
  );

  const currentProjectMedia = useMemo<ProjectMedia | null>(() => {
    const screenVideoPath = videoSourcePath ?? (videoPath ? fromFileUrl(videoPath) : null);
    if (!screenVideoPath) {
      return null;
    }

    const webcamSourcePath =
      webcamVideoSourcePath ?? (webcamVideoPath ? fromFileUrl(webcamVideoPath) : null);
    return {
      screenVideoPath,
      ...(webcamSourcePath ? { webcamVideoPath: webcamSourcePath } : {}),
      ...(recordingCursorCaptureMode ? { cursorCaptureMode: recordingCursorCaptureMode } : {}),
    };
  }, [
    videoPath,
    videoSourcePath,
    webcamVideoPath,
    webcamVideoSourcePath,
    recordingCursorCaptureMode,
  ]);

  const applyLoadedProject = useCallback(
    async (candidate: unknown, path?: string | null) => {
      if (!validateProjectData(candidate)) {
        return false;
      }

      const project = candidate;
      const projectMedia = resolveProjectMedia(project);
      if (!projectMedia) {
        return false;
      }
      const sourcePath = projectMedia.screenVideoPath;
      const webcamSourcePath = projectMedia.webcamVideoPath ?? null;
      const projectCursorCaptureMode = projectMedia.cursorCaptureMode ?? null;
      const normalizedEditor = normalizeProjectEditor(project.editor);
      const inferredDurationMs = Math.max(
        0,
        ...normalizedEditor.zoomRegions.map((region) => region.endMs),
        ...normalizedEditor.trimRegions.map((region) => region.endMs),
        ...normalizedEditor.speedRegions.map((region) => region.endMs),
        ...normalizedEditor.annotationRegions.map((region) => region.endMs),
      );

      try {
        videoPlaybackRef.current?.pause();
      } catch {
        // no-op
      }
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(inferredDurationMs > 0 ? inferredDurationMs / 1000 : 0);

      setError(null);
      setVideoSourcePath(sourcePath);
      setVideoPath(toFileUrl(sourcePath));
      setWebcamVideoSourcePath(webcamSourcePath);
      setWebcamVideoPath(webcamSourcePath ? toFileUrl(webcamSourcePath) : null);
      setRecordingCursorCaptureMode(projectCursorCaptureMode);
      setCurrentProjectPath(path ?? null);

      // A loaded project keeps its zooms exactly as saved, so never auto-suggest
      // over it (even if it has zero zooms because the user deleted them all).
      autoProcessedSourceRef.current = sourcePath;

      pushState({
        wallpaper: normalizedEditor.wallpaper,
        shadowIntensity: normalizedEditor.shadowIntensity,
        showBlur: normalizedEditor.showBlur,
        showTrimWaveform: normalizedEditor.showTrimWaveform,
        motionBlurAmount: normalizedEditor.motionBlurAmount,
        borderRadius: normalizedEditor.borderRadius,
        padding: normalizedEditor.padding,
        paddingEdges: normalizedEditor.paddingEdges,
        cropRegion: normalizedEditor.cropRegion,
        zoomRegions: normalizedEditor.zoomRegions,
        autoZoomEnabled: normalizedEditor.autoZoomEnabled,
        motionPreset: normalizedEditor.motionPreset,
        deletedMotionAnchors: normalizedEditor.deletedMotionAnchors,
        autoFocusAll: normalizedEditor.autoFocusAll,
        trimRegions: normalizedEditor.trimRegions,
        speedRegions: normalizedEditor.speedRegions,
        annotationRegions: normalizedEditor.annotationRegions,
        cameraLayoutRegions: normalizedEditor.cameraLayoutRegions ?? [],
        aspectRatio: normalizedEditor.aspectRatio,
        webcamLayoutPreset: normalizedEditor.webcamLayoutPreset,
        webcamMaskShape: normalizedEditor.webcamMaskShape,
        webcamMirrored: normalizedEditor.webcamMirrored,
        webcamReactiveZoom: normalizedEditor.webcamReactiveZoom,
      webcamFaceTrack: normalizedEditor.webcamFaceTrack,
      webcamColorGrading: normalizedEditor.webcamColorGrading,
        webcamSizePreset: normalizedEditor.webcamSizePreset,
        webcamPosition: normalizedEditor.webcamPosition,
        threeDRotationPreset: normalizedEditor.threeDRotationPreset ?? null,
        threeDReflection: normalizedEditor.threeDReflection ?? 0,
      });
      setExportQuality(normalizedEditor.exportQuality);
      setExportFormat(normalizedEditor.exportFormat);
      setGifFrameRate(normalizedEditor.gifFrameRate);
      setGifLoop(normalizedEditor.gifLoop);
      setGifSizePreset(normalizedEditor.gifSizePreset);
      setCursorTheme(normalizedEditor.cursorTheme);
      setShowCursor(normalizedEditor.showCursor);
      setCursorSize(normalizedEditor.cursorSize);
      setCursorSmoothing(normalizedEditor.cursorSmoothing);
      setCursorMotionBlur(normalizedEditor.cursorMotionBlur);
      setCursorClickBounce(normalizedEditor.cursorClickBounce);
      setCursorClipToBounds(normalizedEditor.cursorClipToBounds);
      setSoundtrack(normalizedEditor.soundtrack ?? null);
      setNoiseReductionEnabled(normalizedEditor.noiseReductionEnabled);
      setNoiseReductionAmount(normalizedEditor.noiseReductionAmount);

      setSelectedZoomId(null);
      setSelectedTrimId(null);
      setSelectedSpeedId(null);
      setSelectedAnnotationId(null);
      setSelectedBlurId(null);

      nextZoomIdRef.current = deriveNextId(
        "zoom",
        normalizedEditor.zoomRegions.map((region) => region.id),
      );
      nextTrimIdRef.current = deriveNextId(
        "trim",
        normalizedEditor.trimRegions.map((region) => region.id),
      );
      nextSpeedIdRef.current = deriveNextId(
        "speed",
        normalizedEditor.speedRegions.map((region) => region.id),
      );
      nextAnnotationIdRef.current = deriveNextId(
        "annotation",
        normalizedEditor.annotationRegions.map((region) => region.id),
      );
      nextAnnotationZIndexRef.current =
        normalizedEditor.annotationRegions.reduce(
          (max, region) => Math.max(max, region.zIndex),
          0,
        ) + 1;

      setLastSavedSnapshot(
        createProjectSnapshot(
          {
            screenVideoPath: sourcePath,
            ...(webcamSourcePath ? { webcamVideoPath: webcamSourcePath } : {}),
            ...(projectCursorCaptureMode ? { cursorCaptureMode: projectCursorCaptureMode } : {}),
          },
          normalizedEditor,
        ),
      );
      return true;
    },
    [pushState],
  );

  const currentProjectSnapshot = useMemo(() => {
    if (!currentProjectMedia) {
      return null;
    }
    return createProjectSnapshot(currentProjectMedia, {
      wallpaper,
      shadowIntensity,
      showBlur,
      showTrimWaveform,
      motionBlurAmount,
      borderRadius,
      padding,
      paddingEdges,
      cropRegion,
      zoomRegions,
      autoZoomEnabled,
      motionPreset,
      deletedMotionAnchors,
      autoFocusAll,
      trimRegions,
      speedRegions,
      annotationRegions,
      cameraLayoutRegions,
      aspectRatio,
      webcamLayoutPreset,
      webcamMaskShape,
      webcamMirrored,
      webcamReactiveZoom,
      webcamFaceTrack,
      webcamColorGrading,
      webcamSizePreset,
      webcamPosition,
      threeDRotationPreset,
      threeDReflection,
      exportQuality,
      exportFormat,
      gifFrameRate,
      gifLoop,
      gifSizePreset,
      cursorTheme,
      showCursor,
      cursorSize,
      cursorSmoothing,
      cursorMotionBlur,
      cursorClickBounce,
      cursorClipToBounds,
      soundtrack,      noiseReductionEnabled,
      noiseReductionAmount,
    });
  }, [
    currentProjectMedia,
    cursorTheme,
    showCursor,
    cursorSize,
    cursorSmoothing,
    cursorMotionBlur,
    cursorClickBounce,
    cursorClipToBounds,
    soundtrack,    noiseReductionEnabled,
    noiseReductionAmount,
    wallpaper,
    shadowIntensity,
    showBlur,
    showTrimWaveform,
    motionBlurAmount,
    borderRadius,
    padding,
    paddingEdges,
    cropRegion,
    zoomRegions,
    autoZoomEnabled,
    motionPreset,
    deletedMotionAnchors,
    autoFocusAll,
    trimRegions,
    speedRegions,
    annotationRegions,
    cameraLayoutRegions,
    aspectRatio,
    webcamLayoutPreset,
    webcamMaskShape,
    webcamMirrored,
    webcamReactiveZoom,
      webcamFaceTrack,
      webcamColorGrading,
    webcamSizePreset,
    webcamPosition,
    threeDRotationPreset,
    threeDReflection,
    exportQuality,
    exportFormat,
    gifFrameRate,
    gifLoop,
    gifSizePreset,
  ]);

  const hasUnsavedChanges = hasProjectUnsavedChanges(currentProjectSnapshot, lastSavedSnapshot);

  useEffect(() => {
    async function loadInitialData() {
      try {
        const currentProjectResult = await nativeBridgeClient.project.loadCurrentProjectFile();
        if (currentProjectResult.success && currentProjectResult.project) {
          const restored = await applyLoadedProject(
            currentProjectResult.project,
            currentProjectResult.path ?? null,
          );
          if (restored) {
            return;
          }
        }

        const currentSessionResult = await window.electronAPI.getCurrentRecordingSession();
        if (currentSessionResult.success && currentSessionResult.session) {
          const session = currentSessionResult.session;
          const sourcePath = fromFileUrl(session.screenVideoPath);
          const webcamSourcePath = session.webcamVideoPath
            ? fromFileUrl(session.webcamVideoPath)
            : null;
          setVideoSourcePath(sourcePath);
          setVideoPath(toFileUrl(sourcePath));
          setWebcamVideoSourcePath(webcamSourcePath);
          setWebcamVideoPath(webcamSourcePath ? toFileUrl(webcamSourcePath) : null);
          setRecordingCursorCaptureMode(session.cursorCaptureMode ?? null);
          setCurrentProjectPath(null);
          if (session.durationMs) {
            setDuration(session.durationMs / 1000);
          }
          setLastSavedSnapshot(
            createProjectSnapshot(
              {
                screenVideoPath: sourcePath,
                ...(webcamSourcePath ? { webcamVideoPath: webcamSourcePath } : {}),
                ...(session.cursorCaptureMode
                  ? { cursorCaptureMode: session.cursorCaptureMode }
                  : {}),
              },
              INITIAL_EDITOR_STATE,
            ),
          );
          return;
        }

        const result = await nativeBridgeClient.project.getCurrentVideoPath();
        if (result.success && result.path) {
          setVideoSourcePath(result.path);
          setVideoPath(toFileUrl(result.path));
          setRecordingCursorCaptureMode(null);
          setCurrentProjectPath(null);
          setLastSavedSnapshot(
            createProjectSnapshot({ screenVideoPath: result.path }, INITIAL_EDITOR_STATE),
          );
        }
        // No video/project/session, so leave videoPath null and let the
        // EditorEmptyState dashboard render instead of an error screen.
      } catch (err) {
        setError("Error loading video: " + String(err));
      } finally {
        setLoading(false);
      }
    }

    loadInitialData();
  }, [applyLoadedProject]);

  // Avoid overwriting saved prefs with defaults before they've loaded.
  const [prefsHydrated, setPrefsHydrated] = useState(false);

  // Load persisted user preferences on mount (intentionally runs once)
  useEffect(() => {
    const prefs = loadUserPreferences();
    updateState({
      padding: prefs.padding,
      aspectRatio: prefs.aspectRatio,
      wallpaper: prefs.wallpaper,
    });
    setExportQuality(prefs.exportQuality);
    setExportFormat(prefs.exportFormat);
    setPrefsHydrated(true);
  }, [updateState]);

  // Auto-save user preferences when settings change
  useEffect(() => {
    if (!prefsHydrated) return;
    saveUserPreferences({ padding, aspectRatio, wallpaper, exportQuality, exportFormat });
  }, [prefsHydrated, padding, aspectRatio, wallpaper, exportQuality, exportFormat]);

  // Debounced crash-recovery snapshot while editing
  useEffect(() => {
    if (!videoPath || !currentProjectSnapshot || !hasUnsavedChanges) return;
    const timer = window.setTimeout(() => {
      saveRecoverySnapshot(currentProjectSnapshot);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [videoPath, currentProjectSnapshot, hasUnsavedChanges]);

  const saveProject = useCallback(
    async (forceSaveAs: boolean) => {
      if (!videoPath) {
        toast.error(t("errors.noVideoLoaded"));
        return false;
      }

      if (!currentProjectMedia) {
        toast.error(t("errors.unableToDetermineSourcePath"));
        return false;
      }

      const editorState = {
        wallpaper,
        shadowIntensity,
        showBlur,
        showTrimWaveform,
        motionBlurAmount,
        borderRadius,
        padding,
        paddingEdges,
        cropRegion,
        zoomRegions,
        autoZoomEnabled,
        motionPreset,
        deletedMotionAnchors,
        autoFocusAll,
        trimRegions,
        speedRegions,
        annotationRegions,
        cameraLayoutRegions,
        aspectRatio,
        webcamLayoutPreset,
        webcamMaskShape,
        webcamMirrored,
        webcamReactiveZoom,
      webcamFaceTrack,
      webcamColorGrading,
        webcamSizePreset,
        webcamPosition,
        exportQuality,
        exportFormat,
        gifFrameRate,
        gifLoop,
        gifSizePreset,
        cursorTheme,
        showCursor,
        cursorSize,
        cursorSmoothing,
        cursorMotionBlur,
        cursorClickBounce,
        cursorClipToBounds,
        soundtrack,        noiseReductionEnabled,
        noiseReductionAmount,
      };
      const projectData = createProjectData(currentProjectMedia, editorState);

      const fileNameBase =
        currentProjectMedia.screenVideoPath
          .split(/[\\/]/)
          .pop()
          ?.replace(/\.[^.]+$/, "") || `project-${Date.now()}`;
      // Normalize the same way as currentProjectSnapshot so the post-save
      // baseline compares equal and hasUnsavedChanges clears.
      const projectSnapshot = createProjectSnapshot(currentProjectMedia, editorState);
      const result = await nativeBridgeClient.project.saveProjectFile(
        projectData,
        fileNameBase,
        forceSaveAs ? undefined : (currentProjectPath ?? undefined),
      );

      if (result.canceled) {
        toast.info(t("project.saveCanceled"));
        return false;
      }

      if (!result.success) {
        toast.error(result.message || t("project.failedToSave"));
        return false;
      }

      if (result.path) {
        setCurrentProjectPath(result.path);
      }
      setLastSavedSnapshot(projectSnapshot);

      toast.success(t("project.savedTo", { path: result.path ?? "" }));
      return true;
    },
    [
      currentProjectMedia,
      currentProjectPath,
      showCursor,
      cursorSize,
      cursorSmoothing,
      cursorMotionBlur,
      cursorClickBounce,
      cursorClipToBounds,
      wallpaper,
      shadowIntensity,
      showBlur,
      showTrimWaveform,
      motionBlurAmount,
      borderRadius,
      padding,
      paddingEdges,
      cropRegion,
      zoomRegions,
      autoZoomEnabled,
      motionPreset,
      deletedMotionAnchors,
      autoFocusAll,
      trimRegions,
      speedRegions,
      annotationRegions,
      cameraLayoutRegions,
      aspectRatio,
      webcamLayoutPreset,
      webcamMaskShape,
      webcamMirrored,
      webcamReactiveZoom,
      webcamFaceTrack,
      webcamColorGrading,
      webcamSizePreset,
      webcamPosition,
      exportQuality,
      exportFormat,
      gifFrameRate,
      gifLoop,
      gifSizePreset,
      cursorTheme,
      videoPath,
      soundtrack,      noiseReductionEnabled,
      noiseReductionAmount,
      t,
    ],
  );

  useEffect(() => {
    window.electronAPI.setHasUnsavedChanges(hasUnsavedChanges || Boolean(videoPath && !currentProjectPath));
  }, [hasUnsavedChanges, videoPath, currentProjectPath]);

  useEffect(() => {
    const cleanup = window.electronAPI.onRequestSaveBeforeClose(async () => {
      return saveProject(false);
    });
    return () => cleanup();
  }, [saveProject]);

  useEffect(() => {
    const cleanup = window.electronAPI.onRequestCloseConfirm(() => {
      setShowCloseConfirmDialog(true);
    });
    return () => cleanup();
  }, []);

  const handleCloseConfirmSave = useCallback(() => {
    setShowCloseConfirmDialog(false);
    Promise.resolve(window.electronAPI.sendCloseConfirmResponse("save")).catch(() => toast.error("Could not return to the recorder."));
  }, []);

  const handleCloseConfirmDiscard = useCallback(() => {
    setShowCloseConfirmDialog(false);
    Promise.resolve(window.electronAPI.sendCloseConfirmResponse("discard")).catch(() => toast.error("Could not return to the recorder."));
  }, []);

  const handleCloseConfirmCancel = useCallback(() => {
    setShowCloseConfirmDialog(false);
    window.electronAPI.sendCloseConfirmResponse("cancel");
  }, []);

  const handleSaveProject = useCallback(async () => {
    await saveProject(false);
  }, [saveProject]);

  const handleSaveProjectAs = useCallback(async () => {
    await saveProject(true);
  }, [saveProject]);

  const requestNewRecording = useCallback(() => {
    if (hasUnsavedChanges || (videoPath && !currentProjectPath)) {
      setShowCloseConfirmDialog(true);
    } else {
      void window.electronAPI.startNewRecording().then((result) => {
        if (!result.success) toast.error(result.error || "Could not open the recorder.");
      });
    }
  }, [hasUnsavedChanges, videoPath, currentProjectPath]);

  useEffect(() => window.electronAPI.onMenuNewRecording(requestNewRecording), [requestNewRecording]);

  const doLoadProject = useCallback(async () => {
    const result = await nativeBridgeClient.project.loadProjectFile(getProjectFolder());

    if (result.canceled) {
      return;
    }

    if (!result.success) {
      toast.error(result.message || t("project.failedToLoad"));
      return;
    }

    const restored = await applyLoadedProject(result.project, result.path ?? null);
    if (!restored) {
      toast.error(t("project.invalidFormat"));
      return;
    }

    if (result.path) {
      const folder = parentDirectoryOf(result.path);
      if (folder) {
        saveUserPreferences({ projectFolder: folder });
      }
    }

    toast.success(t("project.loadedFrom", { path: result.path ?? "" }));
  }, [applyLoadedProject, t]);

  const handleLoadProject = useCallback(async () => {
    if (hasUnsavedChanges) {
      setConfirmDialogVariant("loadProject");
      return;
    }
    await doLoadProject();
  }, [hasUnsavedChanges, doLoadProject]);

  const handleLoadProjectConfirmSave = useCallback(async () => {
    setConfirmDialogVariant(null);
    const saved = await saveProject(false);
    if (saved) {
      await doLoadProject();
    }
  }, [saveProject, doLoadProject]);

  const handleLoadProjectConfirmDiscard = useCallback(async () => {
    setConfirmDialogVariant(null);
    await doLoadProject();
  }, [doLoadProject]);

  // New Project: clear all media/project/editor state back to the empty
  // Studio dashboard. Prompts to save first when there are unsaved changes.
  const doNewProject = useCallback(async () => {
    await nativeBridgeClient.project.clearCurrentVideoPath();
    setVideoPath(null);
    setVideoSourcePath(null);
    setWebcamVideoPath(null);
    setWebcamVideoSourcePath(null);
    setCurrentProjectPath(null);
    setLastSavedSnapshot(null);
    // Reset undoable editor state + undo/redo history to a clean slate.
    resetState();
    // Reset non-undoable selection state.
    setSelectedZoomId(null);
    setSelectedTrimId(null);
    setSelectedSpeedId(null);
    setSelectedAnnotationId(null);
    setSelectedBlurId(null);
    // Reset playback.
    setCurrentTime(0);
    setIsPlaying(false);
    // Reset cursor preferences to defaults.
    setShowCursor(DEFAULT_CURSOR_SETTINGS.show);
    setCursorSize(DEFAULT_CURSOR_SETTINGS.size);
    setCursorSmoothing(DEFAULT_CURSOR_SETTINGS.smoothing);
    setCursorMotionBlur(DEFAULT_CURSOR_SETTINGS.motionBlur);
    setCursorClickBounce(DEFAULT_CURSOR_SETTINGS.clickBounce);
    setCursorClipToBounds(DEFAULT_CURSOR_SETTINGS.clipToBounds);
    setCursorTheme(DEFAULT_CURSOR_SETTINGS.theme);
    setSoundtrack(null);
    setNoiseReductionEnabled(DEFAULT_EXPORT_SETTINGS.noiseReduction.enabled);
    setNoiseReductionAmount(DEFAULT_EXPORT_SETTINGS.noiseReduction.amount);
    // Reset region ID counters.
    nextZoomIdRef.current = 1;
    nextTrimIdRef.current = 1;
    nextSpeedIdRef.current = 1;
    nextAnnotationIdRef.current = 1;
    nextAnnotationZIndexRef.current = 1;
  }, [resetState]);

  const handleNewProject = useCallback(async () => {
    if (hasUnsavedChanges) {
      setConfirmDialogVariant("newProject");
      return;
    }
    await doNewProject();
  }, [hasUnsavedChanges, doNewProject]);

  const handleNewProjectConfirmSave = useCallback(async () => {
    setConfirmDialogVariant(null);
    const saved = await saveProject(false);
    if (saved) {
      await doNewProject();
    }
  }, [saveProject, doNewProject]);

  const handleNewProjectConfirmDiscard = useCallback(async () => {
    setConfirmDialogVariant(null);
    await doNewProject();
  }, [doNewProject]);

  useEffect(() => {
    const removeNewProjectListener = window.electronAPI.onMenuNewProject(handleNewProject);
    const removeLoadListener = window.electronAPI.onMenuLoadProject(handleLoadProject);
    const removeSaveListener = window.electronAPI.onMenuSaveProject(handleSaveProject);
    const removeSaveAsListener = window.electronAPI.onMenuSaveProjectAs(handleSaveProjectAs);

    return () => {
      removeNewProjectListener?.();
      removeLoadListener?.();
      removeSaveListener?.();
      removeSaveAsListener?.();
    };
  }, [handleNewProject, handleLoadProject, handleSaveProject, handleSaveProjectAs]);

  useEffect(() => {
    let canceled = false;
    nativeBridgeClient.system
      .getPlatform()
      .then((platform) => {
        if (!canceled) {
          setNativePlatform(platform);
        }
      })
      .catch((error) => {
        console.warn("Unable to resolve native platform for cursor settings:", error);
        if (!canceled) {
          setNativePlatform(null);
        }
      });

    return () => {
      canceled = true;
    };
  }, []);

  useEffect(() => {
    if (cursorTelemetryError) {
      console.warn("Unable to load cursor telemetry:", cursorTelemetryError);
    }
  }, [cursorTelemetryError]);

  useEffect(() => {
    if (cursorRecordingDataError) {
      console.warn("Unable to load cursor recording data:", cursorRecordingDataError);
    }
  }, [cursorRecordingDataError]);

  function togglePlayPause() {
    const playback = videoPlaybackRef.current;
    const video = playback?.video;
    if (!playback || !video) return;

    if (isPlaying) {
      playback.pause();
    } else {
      playback.play().catch((err) => console.error("Video play failed:", err));
    }
  }

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen]);

  function handleSeek(time: number) {
    const video = videoPlaybackRef.current?.video;
    if (!video) return;
    video.currentTime = time;
  }

  const handleSelectZoom = useCallback((id: string | null) => {
    setSelectedZoomId(id);
    if (id) {
      setSelectedTrimId(null);
      setSelectedSpeedId(null);
      setSelectedAnnotationId(null);
      setSelectedBlurId(null);
    }
  }, []);

  const handleSelectTrim = useCallback((id: string | null) => {
    setSelectedTrimId(id);
    if (id) {
      setSelectedZoomId(null);
      setSelectedSpeedId(null);
      setSelectedAnnotationId(null);
      setSelectedBlurId(null);
    }
  }, []);

  const handleSelectAnnotation = useCallback((id: string | null) => {
    setSelectedAnnotationId(id);
    if (id) {
      setSelectedZoomId(null);
      setSelectedTrimId(null);
      setSelectedSpeedId(null);
      setSelectedBlurId(null);
    }
  }, []);

  const handleSelectBlur = useCallback((id: string | null) => {
    setSelectedBlurId(id);
    if (id) {
      setSelectedZoomId(null);
      setSelectedTrimId(null);
      setSelectedAnnotationId(null);
      setSelectedSpeedId(null);
    }
  }, []);

  const handleZoomAdded = useCallback(
    (span: Span) => {
      const id = `zoom-${nextZoomIdRef.current++}`;
      const newRegion: ZoomRegion = {
        id,
        startMs: Math.round(span.start),
        endMs: Math.round(span.end),
        depth: DEFAULT_ZOOM_DEPTH,
        customScale: ZOOM_DEPTH_SCALES[DEFAULT_ZOOM_DEPTH],
        focus: { cx: 0.5, cy: 0.5 },
        // Auto-Focus on means new zooms follow the cursor too.
        focusMode: autoFocusAll ? "auto" : undefined,
        source: "manual",
      };
      pushState((prev) => ({ zoomRegions: [...prev.zoomRegions, newRegion] }));
      setSelectedZoomId(id);
      setSelectedTrimId(null);
      setSelectedSpeedId(null);
      setSelectedAnnotationId(null);
      setSelectedBlurId(null);
    },
    [pushState, autoFocusAll],
  );

  // Builds fresh "auto" zoom regions from cursor telemetry without overlapping
  // existing ones. Used by both the on-load auto-suggest pass and the wand toggle.
  const buildAutoZoomRegions = useCallback(
    (existingRegions: ZoomRegion[], preset = motionPreset): ZoomRegion[] => {
      const totalMs = Math.round(duration * 1000);
      if (motion) {
        return buildMotionZoomRegions(planZooms(motion.events, totalMs, MOTION_PRESETS[preset]),
          existingRegions, deletedMotionAnchors, {
            nextId: () => `zoom-${nextZoomIdRef.current++}`,
            depth: DEFAULT_ZOOM_DEPTH, followCursor: autoFocusAll,
          });
      }
      const suggestions = buildAutoZoomSuggestions({
        cursorTelemetry,
        totalMs,
        existingRegions,
        // Give each smart zoom enough room to land and hold, even in shorter clips.
        defaultDurationMs: Math.max(3600, Math.round(totalMs * 0.05)),
      });
      return suggestions.map((suggestion) => ({
        id: `zoom-${nextZoomIdRef.current++}`,
        startMs: Math.round(suggestion.span.start),
        endMs: Math.round(suggestion.span.end),
        anchorTimeMs: suggestion.anchorTimeMs,
        depth: DEFAULT_ZOOM_DEPTH,
        customScale: ZOOM_DEPTH_SCALES[DEFAULT_ZOOM_DEPTH],
        focus: clampFocusToDepth(suggestion.focus, DEFAULT_ZOOM_DEPTH),
        // Pin generated regions to click targets unless cursor-follow is explicitly enabled.
        focusMode: "auto" as const,
        followCursor: autoFocusAll,
        source: "auto" as const,
      }));
    },
		[cursorTelemetry, duration, autoFocusAll, motion, motionPreset, deletedMotionAnchors],
  );

  // Auto-suggest zooms once per fresh recording after telemetry loads.
  // Loaded projects are marked processed elsewhere so
  // they're never touched. The ref guard runs this once per source and survives undo.
  const autoProcessedSourceRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoZoomEnabled || !cursorTelemetrySourcePath || cursorTelemetryLoading || motionLoading) return;
    if (autoProcessedSourceRef.current === cursorTelemetrySourcePath) return;
    if ((!motion && cursorTelemetry.length === 0) || duration <= 0) return;
    const newRegions = buildAutoZoomRegions(zoomRegions);
    autoProcessedSourceRef.current = cursorTelemetrySourcePath;
    if (newRegions.length === 0) return;
    pushState((prev) => ({ zoomRegions: [...prev.zoomRegions, ...newRegions] }));
  }, [
    autoZoomEnabled,
    cursorTelemetrySourcePath,
    cursorTelemetry,
    cursorTelemetryLoading,
    motionLoading,
    motion,
    duration,
    zoomRegions,
    buildAutoZoomRegions,
    pushState,
  ]);

  // Wand toggle: ON regenerates suggestions around existing zooms; OFF removes
  // only untouched auto zooms (manual and edited-to-manual survive).
  const handleToggleAutoZoom = useCallback(
    (enabled: boolean) => {
      if (enabled) {
        // If telemetry is still being read, let the on-load effect create the
        // suggestions when it finishes instead of marking this source complete
        // before there is any cursor data to analyze.
        const ready = !cursorTelemetryLoading && !motionLoading && Boolean(cursorTelemetrySourcePath) && duration > 0;
        if (ready) {
          autoProcessedSourceRef.current = cursorTelemetrySourcePath;
        } else {
          autoProcessedSourceRef.current = null;
        }
        pushState((prev) => {
          const manualRegions = prev.zoomRegions.filter((region) => region.source !== "auto");
          return {
            autoZoomEnabled: true,
            zoomRegions: !ready
              ? manualRegions
              : [...manualRegions, ...buildAutoZoomRegions(manualRegions)],
          };
        });
      } else {
        pushState((prev) => ({
          autoZoomEnabled: false,
          zoomRegions: prev.zoomRegions.filter((region) => region.source !== "auto"),
        }));
      }
    },
    [pushState, buildAutoZoomRegions, cursorTelemetryLoading, motionLoading, cursorTelemetrySourcePath, duration],
  );

  // Flip every zoom between auto (cursor-follow) and manual at once.
  const handleToggleAutoFocusAll = useCallback(
    (on: boolean) => {
      pushState((prev) => ({
        autoFocusAll: on,
        zoomRegions: prev.zoomRegions.map((region) => ({
          ...region,
          focusMode: on ? "auto" : "manual",
          followCursor: on,
        })),
      }));
    },
    [pushState],
  );

  const handleTrimAdded = useCallback(
    (span: Span) => {
      const id = `trim-${nextTrimIdRef.current++}`;
      const newRegion: TrimRegion = {
        id,
        startMs: Math.round(span.start),
        endMs: Math.round(span.end),
      };
      pushState((prev) => ({ trimRegions: [...prev.trimRegions, newRegion] }));
      setSelectedTrimId(id);
      setSelectedZoomId(null);
      setSelectedSpeedId(null);
      setSelectedAnnotationId(null);
      setSelectedBlurId(null);
    },
    [pushState],
  );

  const handleZoomSpanChange = useCallback(
    (id: string, span: Span) => {
      pushState((prev) => ({
        zoomRegions: prev.zoomRegions.map((region) =>
          region.id === id
            ? retimeZoomRegion(region, span)
            : region,
        ),
      }));
    },
    [pushState],
  );

  const handleTrimSpanChange = useCallback(
    (id: string, span: Span) => {
      const totalMs = Math.round(duration * 1000);
      pushState((prev) => {
        const existing = prev.trimRegions.find((r) => r.id === id);
        const nextTrimRegions = prev.trimRegions.map((region) =>
          region.id === id
            ? {
                ...region,
                startMs: Math.round(span.start),
                endMs: Math.round(span.end),
              }
            : region,
        );
        if (!rippleEdit || !existing) {
          return { trimRegions: nextTrimRegions };
        }
        const oldDuration = existing.endMs - existing.startMs;
        const newDuration = Math.round(span.end) - Math.round(span.start);
        const deltaMs = newDuration - oldDuration;
        if (deltaMs === 0) return { trimRegions: nextTrimRegions };
        const shifted = applyRippleShift(
          {
            zoomRegions: prev.zoomRegions,
            trimRegions: nextTrimRegions,
            speedRegions: prev.speedRegions,
            annotationRegions: prev.annotationRegions,
            blurRegions: [],
          },
          existing.endMs,
          deltaMs,
          totalMs,
          id,
        );
        return {
          zoomRegions: shifted.zoomRegions,
          trimRegions: shifted.trimRegions,
          speedRegions: shifted.speedRegions,
          annotationRegions: shifted.annotationRegions,
        };
      });
    },
    [duration, pushState, rippleEdit],
  );

  // Focus drag: updateState for live preview, commitState on pointer-up.
  const handleZoomFocusChange = useCallback(
    (id: string, focus: ZoomFocus) => {
      updateState((prev) => ({
        zoomRegions: prev.zoomRegions.map((region) =>
          region.id === id
            ? { ...region, focus: clampFocusToDepth(focus, region.depth), focusMode: "manual", followCursor: false, source: "manual", motionPans: undefined }
            : region,
        ),
      }));
    },
    [updateState],
  );

  const handleZoomDepthChange = useCallback(
    (depth: ZoomDepth) => {
      if (!selectedZoomId) return;
      pushState((prev) => ({
        zoomRegions: prev.zoomRegions.map((region) =>
          region.id === selectedZoomId
            ? {
                ...region,
                depth,
                customScale: ZOOM_DEPTH_SCALES[depth],
                focus: clampFocusToDepth(region.focus, depth),
                source: "manual",
              }
            : region,
        ),
      }));
    },
    [selectedZoomId, pushState],
  );

  const handleZoomCustomScaleChange = useCallback(
    (scale: number) => {
      if (!selectedZoomId) return;
      const rounded = Math.round(scale * 100) / 100;
      if (!Number.isFinite(rounded)) return;
      updateState((prev) => ({
        zoomRegions: prev.zoomRegions.map((region) =>
          region.id === selectedZoomId
            ? { ...region, customScale: rounded, source: "manual" }
            : region,
        ),
      }));
    },
    [selectedZoomId, updateState],
  );

  const handleZoomCustomScaleCommit = useCallback(() => {
    commitState();
  }, [commitState]);

  const handleZoomFocusModeChange = useCallback(
    (focusMode: ZoomFocusMode) => {
      if (!selectedZoomId) return;
      pushState((prev) => ({
        zoomRegions: prev.zoomRegions.map((region) =>
          region.id === selectedZoomId ? { ...region, focusMode, followCursor: focusMode === "auto", source: "manual" } : region,
        ),
      }));
    },
    [selectedZoomId, pushState],
  );

  const handleZoomDelete = useCallback(
    (id: string) => {
      pushState((prev) => {
        const anchor = prev.zoomRegions.find(region => region.id === id)?.generatedActionMs;
        return {
          zoomRegions: prev.zoomRegions.filter(region => region.id !== id),
          deletedMotionAnchors: anchor === undefined ? prev.deletedMotionAnchors : [...prev.deletedMotionAnchors, anchor],
        };
      });
      if (selectedZoomId === id) {
        setSelectedZoomId(null);
      }
    },
    [selectedZoomId, pushState],
  );

  const handleZoomRotationPresetChange = useCallback(
    (preset: Rotation3DPreset | null) => {
      if (!selectedZoomId) return;
      pushState((prev) => ({
        zoomRegions: prev.zoomRegions.map((region) => {
          if (region.id !== selectedZoomId) return region;
          if (preset === null) {
            const { rotationPreset: _p, ...rest } = region;
            return { ...rest, source: "manual" };
          }
          return { ...region, rotationPreset: preset, source: "manual" };
        }),
      }));
    },
    [selectedZoomId, pushState],
  );

  const handleTrimDelete = useCallback(
    (id: string) => {
      const totalMs = Math.round(duration * 1000);
      pushState((prev) => {
        const removed = prev.trimRegions.find((r) => r.id === id);
        const remainingTrims = prev.trimRegions.filter((r) => r.id !== id);
        if (!rippleEdit || !removed) {
          return { trimRegions: remainingTrims };
        }
        const deltaMs = -(removed.endMs - removed.startMs);
        const shifted = applyRippleShift(
          {
            zoomRegions: prev.zoomRegions,
            trimRegions: remainingTrims,
            speedRegions: prev.speedRegions,
            annotationRegions: prev.annotationRegions,
            blurRegions: [],
          },
          removed.endMs,
          deltaMs,
          totalMs,
        );
        return {
          zoomRegions: shifted.zoomRegions,
          trimRegions: shifted.trimRegions,
          speedRegions: shifted.speedRegions,
          annotationRegions: shifted.annotationRegions,
        };
      });
      if (selectedTrimId === id) {
        setSelectedTrimId(null);
      }
    },
    [duration, selectedTrimId, pushState, rippleEdit],
  );

  const handleSelectSpeed = useCallback((id: string | null) => {
    setSelectedSpeedId(id);
    if (id) {
      setSelectedZoomId(null);
      setSelectedTrimId(null);
      setSelectedAnnotationId(null);
      setSelectedBlurId(null);
    }
  }, []);

  const handleSpeedAdded = useCallback(
    (span: Span) => {
      const id = `speed-${nextSpeedIdRef.current++}`;
      const newRegion: SpeedRegion = {
        id,
        startMs: Math.round(span.start),
        endMs: Math.round(span.end),
        speed: DEFAULT_PLAYBACK_SPEED,
      };
      pushState((prev) => ({
        speedRegions: [...prev.speedRegions, newRegion],
      }));
      setSelectedSpeedId(id);
      setSelectedZoomId(null);
      setSelectedTrimId(null);
      setSelectedAnnotationId(null);
      setSelectedBlurId(null);
    },
    [pushState],
  );

  const handleSpeedSpanChange = useCallback(
    (id: string, span: Span) => {
      pushState((prev) => ({
        speedRegions: prev.speedRegions.map((region) =>
          region.id === id
            ? {
                ...region,
                startMs: Math.round(span.start),
                endMs: Math.round(span.end),
              }
            : region,
        ),
      }));
    },
    [pushState],
  );

  const handleSpeedDelete = useCallback(
    (id: string) => {
      pushState((prev) => ({
        speedRegions: prev.speedRegions.filter((region) => region.id !== id),
      }));
      if (selectedSpeedId === id) {
        setSelectedSpeedId(null);
      }
    },
    [selectedSpeedId, pushState],
  );

  const handleSpeedChange = useCallback(
    (speed: PlaybackSpeed) => {
      if (!selectedSpeedId) return;
      pushState((prev) => ({
        speedRegions: prev.speedRegions.map((region) =>
          region.id === selectedSpeedId ? { ...region, speed } : region,
        ),
      }));
    },
    [selectedSpeedId, pushState],
  );

  const handleAnnotationAdded = useCallback(
    (span: Span) => {
      const id = `annotation-${nextAnnotationIdRef.current++}`;
      const zIndex = nextAnnotationZIndexRef.current++;
      const newRegion: AnnotationRegion = {
        id,
        startMs: Math.round(span.start),
        endMs: Math.round(span.end),
        type: "text",
        content: "Enter text...",
        position: { ...DEFAULT_ANNOTATION_POSITION },
        size: { ...DEFAULT_ANNOTATION_SIZE },
        style: { ...DEFAULT_ANNOTATION_STYLE },
        zIndex,
      };
      pushState((prev) => ({
        annotationRegions: [...prev.annotationRegions, newRegion],
      }));
      setSelectedAnnotationId(id);
      setSelectedZoomId(null);
      setSelectedTrimId(null);
      setSelectedSpeedId(null);
      setSelectedBlurId(null);
    },
    [pushState],
  );

  const handleBlurAdded = useCallback(
    (span: Span) => {
      const id = `annotation-${nextAnnotationIdRef.current++}`;
      const zIndex = nextAnnotationZIndexRef.current++;
      const newRegion: AnnotationRegion = {
        id,
        startMs: Math.round(span.start),
        endMs: Math.round(span.end),
        type: "blur",
        content: "",
        position: { ...DEFAULT_ANNOTATION_POSITION },
        size: { ...DEFAULT_ANNOTATION_SIZE },
        style: { ...DEFAULT_ANNOTATION_STYLE },
        zIndex,
        blurData: { ...DEFAULT_BLUR_DATA },
      };
      pushState((prev) => ({
        annotationRegions: [...prev.annotationRegions, newRegion],
      }));
      setSelectedBlurId(id);
      setSelectedAnnotationId(null);
      setSelectedZoomId(null);
      setSelectedTrimId(null);
      setSelectedSpeedId(null);
    },
    [pushState],
  );

  const handleAddZoom = useCallback(() => {
    if (!duration || duration === 0) return;
    const totalMs = Math.round(duration * 1000);
    const currentTimeMs = Math.round(currentTime * 1000);
    const defaultRegionDurationMs = Math.max(1000, Math.round(totalMs * 0.05));
    const defaultDuration = Math.min(defaultRegionDurationMs, totalMs);
    if (defaultDuration <= 0) return;

    const startPos = Math.max(0, Math.min(currentTimeMs, totalMs));
    const sorted = [...zoomRegions].sort((a, b) => a.startMs - b.startMs);
    const nextRegion = sorted.find((region) => region.startMs > startPos);
    const gapToNext = nextRegion ? nextRegion.startMs - startPos : totalMs - startPos;

    const isOverlapping = sorted.some(
      (region) => startPos >= region.startMs && startPos < region.endMs,
    );
    if (isOverlapping || gapToNext <= 0) {
      toast.error(tt("errors.cannotPlaceZoom"), {
        description: tt("errors.zoomExistsAtLocation"),
      });
      return;
    }

    const actualDuration = Math.min(defaultRegionDurationMs, gapToNext);
    handleZoomAdded({ start: startPos, end: startPos + actualDuration });
  }, [duration, currentTime, zoomRegions, handleZoomAdded, tt]);

  const handleAddCaption = useCallback(() => {
    if (!duration || duration === 0) return;
    const totalMs = Math.round(duration * 1000);
    const currentTimeMs = Math.round(currentTime * 1000);
    const defaultRegionDurationMs = Math.max(1000, Math.round(totalMs * 0.05));
    const defaultDuration = Math.min(defaultRegionDurationMs, totalMs);
    if (defaultDuration <= 0) return;

    const startPos = Math.max(0, Math.min(currentTimeMs, totalMs));
    const endPos = Math.min(startPos + defaultDuration, totalMs);

    handleAnnotationAdded({ start: startPos, end: endPos });
  }, [duration, currentTime, handleAnnotationAdded]);

  const handleAddBlur = useCallback(() => {
    if (!duration || duration === 0) return;
    const totalMs = Math.round(duration * 1000);
    const currentTimeMs = Math.round(currentTime * 1000);
    const defaultRegionDurationMs = Math.max(1000, Math.round(totalMs * 0.05));
    const defaultDuration = Math.min(defaultRegionDurationMs, totalMs);
    if (defaultDuration <= 0) return;

    const startPos = Math.max(0, Math.min(currentTimeMs, totalMs));
    const endPos = Math.min(startPos + defaultDuration, totalMs);

    handleBlurAdded({ start: startPos, end: endPos });
  }, [duration, currentTime, handleBlurAdded]);

  const handleAnnotationSpanChange = useCallback(
    (id: string, span: Span) => {
      pushState((prev) => {
        const editedAutoCaption =
          prev.annotationRegions.find((region) => region.id === id)?.annotationSource ===
          "auto-caption";
        const next = prev.annotationRegions.map((region) =>
          region.id === id
            ? {
                ...region,
                startMs: Math.round(span.start),
                endMs: Math.round(span.end),
              }
            : region,
        );
        return {
          annotationRegions: editedAutoCaption ? reconcileAutoCaptionTimelineGaps(next) : next,
        };
      });
    },
    [pushState],
  );

  const handleAnnotationDuplicate = useCallback(
    (id: string) => {
      const duplicateId = `annotation-${nextAnnotationIdRef.current++}`;
      const duplicateZIndex = nextAnnotationZIndexRef.current++;
      pushState((prev) => {
        const source = prev.annotationRegions.find((region) => region.id === id);
        if (!source) return {};

        const { annotationSource: _stripCaptionLink, ...sourceWithoutCaptionLink } = source;

        const duplicate: AnnotationRegion = {
          ...sourceWithoutCaptionLink,
          id: duplicateId,
          zIndex: duplicateZIndex,
          position: { x: source.position.x + 4, y: source.position.y + 4 },
          size: { ...source.size },
          style: { ...source.style },
          figureData: source.figureData ? { ...source.figureData } : undefined,
        };

        return { annotationRegions: [...prev.annotationRegions, duplicate] };
      });
      setSelectedAnnotationId(duplicateId);
      setSelectedZoomId(null);
      setSelectedTrimId(null);
      setSelectedSpeedId(null);
      setSelectedBlurId(null);
    },
    [pushState],
  );

  const handleAnnotationDelete = useCallback(
    (id: string) => {
      pushState((prev) => ({
        annotationRegions: prev.annotationRegions.filter((r) => r.id !== id),
      }));
      if (selectedAnnotationId === id) {
        setSelectedAnnotationId(null);
      }
      if (selectedBlurId === id) {
        setSelectedBlurId(null);
      }
    },
    [selectedAnnotationId, selectedBlurId, pushState],
  );

  const handleAnnotationContentChange = useCallback(
    (id: string, content: string) => {
      pushState((prev) => ({
        annotationRegions: prev.annotationRegions.map((region) => {
          if (region.id !== id) return region;
          if (region.type === "text") {
            return { ...region, content, textContent: content };
          } else if (region.type === "image") {
            return { ...region, content, imageContent: content };
          }
          return { ...region, content };
        }),
      }));
    },
    [pushState],
  );

  const handleAnnotationTypeChange = useCallback(
    (id: string, type: AnnotationRegion["type"]) => {
      pushState((prev) => ({
        annotationRegions: prev.annotationRegions.map((region) => {
          if (region.id !== id) return region;
          const updatedRegion = { ...region, type };
          if (type === "text") {
            updatedRegion.content = region.textContent || "Enter text...";
          } else if (type === "image") {
            updatedRegion.content = region.imageContent || "";
          } else if (type === "figure") {
            updatedRegion.content = "";
            if (!region.figureData) {
              updatedRegion.figureData = { ...DEFAULT_FIGURE_DATA };
            }
          } else if (type === "blur") {
            updatedRegion.content = "";
            if (!region.blurData) {
              updatedRegion.blurData = { ...DEFAULT_BLUR_DATA };
            }
          }
          return updatedRegion;
        }),
      }));

      if (type === "blur" && selectedAnnotationId === id) {
        setSelectedAnnotationId(null);
        setSelectedBlurId(id);
        setSelectedSpeedId(null);
      } else if (type !== "blur" && selectedBlurId === id) {
        setSelectedBlurId(null);
        setSelectedAnnotationId(id);
      }
    },
    [pushState, selectedAnnotationId, selectedBlurId],
  );

  const handleAnnotationStyleChange = useCallback(
    (id: string, style: Partial<AnnotationRegion["style"]>) => {
      pushState((prev) => {
        const touched = prev.annotationRegions.find((r) => r.id === id);
        const syncAutoCaptions = touched?.annotationSource === "auto-caption";
        return {
          annotationRegions: prev.annotationRegions.map((region) => {
            if (syncAutoCaptions && region.annotationSource === "auto-caption") {
              return { ...region, style: { ...region.style, ...style } };
            }
            return region.id === id ? { ...region, style: { ...region.style, ...style } } : region;
          }),
        };
      });
    },
    [pushState],
  );

  const handleAnnotationFigureDataChange = useCallback(
    (id: string, figureData: FigureData) => {
      pushState((prev) => ({
        annotationRegions: prev.annotationRegions.map((region) =>
          region.id === id ? { ...region, figureData } : region,
        ),
      }));
    },
    [pushState],
  );

  const handleBlurDataPreviewChange = useCallback(
    (id: string, blurData: BlurData) => {
      updateState((prev) => ({
        annotationRegions: prev.annotationRegions.map((region) =>
          region.id === id
            ? {
                ...region,
                blurData,
                // Freehand drawing area is the full video surface.
                ...(blurData.shape === "freehand"
                  ? {
                      position: { x: 0, y: 0 },
                      size: { width: 100, height: 100 },
                    }
                  : {}),
              }
            : region,
        ),
      }));
    },
    [updateState],
  );

  const handleBlurDataPanelChange = useCallback(
    (id: string, blurData: BlurData) => {
      pushState((prev) => ({
        annotationRegions: prev.annotationRegions.map((region) =>
          region.id === id
            ? {
                ...region,
                blurData,
                ...(blurData.shape === "freehand"
                  ? {
                      position: { x: 0, y: 0 },
                      size: { width: 100, height: 100 },
                    }
                  : {}),
              }
            : region,
        ),
      }));
    },
    [pushState],
  );

  const handleAnnotationPositionChange = useCallback(
    (id: string, position: { x: number; y: number }) => {
      pushState((prev) => {
        const moved = prev.annotationRegions.find((r) => r.id === id);
        const syncAutoCaptions = moved?.annotationSource === "auto-caption";
        return {
          annotationRegions: prev.annotationRegions.map((region) => {
            if (syncAutoCaptions && region.annotationSource === "auto-caption") {
              return { ...region, position };
            }
            return region.id === id ? { ...region, position } : region;
          }),
        };
      });
    },
    [pushState],
  );

  const handleAnnotationSizeChange = useCallback(
    (id: string, size: { width: number; height: number }) => {
      pushState((prev) => {
        const resized = prev.annotationRegions.find((r) => r.id === id);
        const syncAutoCaptions = resized?.annotationSource === "auto-caption";
        return {
          annotationRegions: prev.annotationRegions.map((region) => {
            if (syncAutoCaptions && region.annotationSource === "auto-caption") {
              return { ...region, size };
            }
            return region.id === id ? { ...region, size } : region;
          }),
        };
      });
    },
    [pushState],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        undo();
        return;
      }
      if (mod && (key === "y" || (key === "z" && e.shiftKey))) {
        e.preventDefault();
        e.stopPropagation();
        redo();
        return;
      }

      // Frame-step navigation (arrow keys, no modifiers)
      if (
        (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        !e.altKey
      ) {
        const target = e.target;
        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement ||
          (target instanceof HTMLElement &&
            (target.isContentEditable ||
              target.closest('[role="separator"], [role="slider"], [role="spinbutton"]')))
        ) {
          return;
        }
        e.preventDefault();
        const video = videoPlaybackRef.current?.video;
        if (!video) {
          return;
        }
        const direction = e.key === "ArrowLeft" ? "backward" : "forward";
        const newTime = computeFrameStepTime(
          video.currentTime,
          Number.isFinite(video.duration) ? video.duration : durationRef.current,
          direction,
        );
        video.currentTime = newTime;
        return;
      }

      const isInput =
        e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

      if (matchesShortcut(e, shortcuts.playPause, isMac)) {
        // Let space pass through inside inputs/textareas.
        if (isInput) {
          return;
        }
        e.preventDefault();
        const playback = videoPlaybackRef.current;
        if (playback?.video) {
          if (playback.video.paused) playback.play().catch(console.error);
          else playback.pause();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [undo, redo, shortcuts, isMac]);

  useEffect(() => {
    if (selectedZoomId && !zoomRegions.some((region) => region.id === selectedZoomId)) {
      setSelectedZoomId(null);
    }
  }, [selectedZoomId, zoomRegions]);

  useEffect(() => {
    if (selectedTrimId && !trimRegions.some((region) => region.id === selectedTrimId)) {
      setSelectedTrimId(null);
    }
  }, [selectedTrimId, trimRegions]);

  useEffect(() => {
    if (
      selectedAnnotationId &&
      !annotationOnlyRegions.some((region) => region.id === selectedAnnotationId)
    ) {
      setSelectedAnnotationId(null);
    }
    if (selectedBlurId && !blurRegions.some((region) => region.id === selectedBlurId)) {
      setSelectedBlurId(null);
    }
  }, [selectedAnnotationId, selectedBlurId, annotationOnlyRegions, blurRegions]);

  useEffect(() => {
    if (selectedSpeedId && !speedRegions.some((region) => region.id === selectedSpeedId)) {
      setSelectedSpeedId(null);
    }
  }, [selectedSpeedId, speedRegions]);

  const handleShowExportedFile = useCallback(async (filePath: string) => {
    try {
      const result = await window.electronAPI.revealInFolder(filePath);
      if (!result.success) {
        const errorMessage = result.error || result.message || "Failed to reveal item in folder.";
        console.error("Failed to reveal in folder:", errorMessage);
        toast.error(errorMessage);
      }
    } catch (error) {
      const errorMessage = String(error);
      console.error("Error calling revealInFolder IPC:", errorMessage);
      toast.error(`Error revealing in folder: ${errorMessage}`);
    }
  }, []);

  const handleExportSaved = useCallback(
    (formatLabel: "GIF" | "Video", filePath: string) => {
      setExportedFilePath(filePath);
      const folder = parentDirectoryOf(filePath);
      if (folder) {
        saveUserPreferences({ exportFolder: folder });
      }
      toast.success(
        t("export.exportedSuccessfully", {
          format: formatLabel,
        }),
        {
          description: filePath,
          action: {
            label: rawT("common.actions.showInFolder"),
            onClick: () => {
              void handleShowExportedFile(filePath);
            },
          },
        },
      );
    },
    [handleShowExportedFile, t, rawT],
  );

  const handleSaveUnsavedExport = useCallback(async () => {
    if (!unsavedExport) return;
    try {
      const pickResult = await window.electronAPI.pickExportSavePath(
        unsavedExport.fileName,
        await getExportFolder(),
      );
      if (pickResult.canceled || !pickResult.success || !pickResult.path) {
        toast.info("Export canceled");
        return;
      }
      const saveResult = await window.electronAPI.writeExportToPath(
        unsavedExport.arrayBuffer,
        pickResult.path,
      );
      if (saveResult.success && saveResult.path) {
        setUnsavedExport(null);
        handleExportSaved(unsavedExport.format === "gif" ? "GIF" : "Video", saveResult.path);
      } else {
        toast.error(
          buildSaveDiagnosticMessage(
            unsavedExport.format === "gif" ? "GIF" : "Video",
            saveResult.message || "Failed to save export",
          ),
        );
      }
    } catch (error) {
      console.error("Error saving unsaved export:", error);
      toast.error(
        buildSaveDiagnosticMessage(
          unsavedExport.format === "gif" ? "GIF" : "Video",
          error instanceof Error ? error.message : "Failed to save exported video",
        ),
      );
    }
  }, [unsavedExport, handleExportSaved]);

  const handleExport = useCallback(
    async (settings: ExportSettings) => {
      if (!videoPath) {
        toast.error("No video loaded");
        return;
      }

      const video = videoPlaybackRef.current?.video;
      if (!video) {
        toast.error("Video not ready");
        return;
      }
      if (isExportStartingRef.current) {
        return;
      }
      isExportStartingRef.current = true;

      // Pick the save path before exporting, otherwise the save dialog can end up
      // hidden behind other windows after a long-running export.
      const isGifFormat = settings.format === "gif";
      const fileExt = isGifFormat ? "gif" : settings.format === "webm" ? "webm" : "mp4";
      const targetFileName = `export-${Date.now()}.${fileExt}`;
      setIsPreparingExport(true);
      setExportError(null);
      setExportProgress(null);
      setExportedFilePath(null);
      setShowExportDialog(true);

      try {
        const pickResult = await window.electronAPI.pickExportSavePath(
          targetFileName,
          await getExportFolder(),
        );
        if (pickResult.canceled) {
          setShowExportDialog(false);
          return;
        }
        if (!pickResult.success || !pickResult.path) {
          throw new Error("Could not select an export destination. Please try again.");
        }
        const targetPath = pickResult.path;

        setIsPreparingExport(false);
        setIsExporting(true);
        setExportProgress(null);
        setExportError(null);
        setExportedFilePath(null);

        const wasPlaying = isPlaying;
        if (wasPlaying) {
          videoPlaybackRef.current?.pause();
        }

        const sourceWidth = video.videoWidth || DEFAULT_SOURCE_DIMENSIONS.width;
        const sourceHeight = video.videoHeight || DEFAULT_SOURCE_DIMENSIONS.height;
        const effectiveSourceDimensions = calculateEffectiveSourceDimensions(
          sourceWidth,
          sourceHeight,
          cropRegion,
        );
        const aspectRatioValue =
          aspectRatio === "native"
            ? getNativeAspectRatioValue(sourceWidth, sourceHeight, cropRegion)
            : getAspectRatioValue(aspectRatio);

        // Preview container dimensions, used for scaling.
        const playbackRef = videoPlaybackRef.current;
        const containerElement = playbackRef?.containerRef?.current;
        const previewWidth = containerElement?.clientWidth || DEFAULT_SOURCE_DIMENSIONS.width;
        const previewHeight = containerElement?.clientHeight || DEFAULT_SOURCE_DIMENSIONS.height;

        if (settings.format === "gif" && settings.gifConfig) {
          // GIF Export
          const gifExporter = new GifExporter({
            videoUrl: videoPath,
            webcamVideoUrl: webcamVideoPath || undefined,
            width: settings.gifConfig.width,
            height: settings.gifConfig.height,
            frameRate: settings.gifConfig.frameRate,
            loop: settings.gifConfig.loop,
            sizePreset: settings.gifConfig.sizePreset,
            wallpaper,
            backgroundOpacity,
            backgroundFit,
            frameBorderWidth,
            frameBorderColor,
            frameBorderOpacity,
            zoomRegions,
            trimRegions,
            speedRegions,
            showShadow: shadowIntensity > 0,
            shadowIntensity,
            showBlur,
            motionBlurAmount,
            borderRadius,
            padding,
            paddingEdges,
            videoPadding: padding,
            cropRegion,
            cursorRecordingData,
            cursorScale: effectiveShowCursor ? cursorSize : 0,
            cursorSmoothing,
            cursorMotionBlur,
            cursorClickBounce,
            cursorClipToBounds,
            cursorTheme,
            annotationRegions,
            loupeRegions,
            webcamLayoutPreset,
            webcamMaskShape,
            webcamMirrored,
            webcamColorGrading,
            webcamReactiveZoom,
      webcamFaceTrack,
            webcamSizePreset,
            webcamPosition,
            cameraLayoutRegions,
            threeDRotationPreset,
            threeDReflection,
            previewWidth,
            previewHeight,
            cursorTelemetry,
            cursorClickTimestamps,
            onProgress: (progress: ExportProgress) => {
              setExportProgress(progress);
            },
          });

          exporterRef.current = gifExporter as unknown as VideoExporter;
          const result = await gifExporter.export();

          if (result.success && result.blob) {
            setLastExportedBlob(result.blob);
            const arrayBuffer = await result.blob.arrayBuffer();

            if (result.warnings) {
              for (const warning of result.warnings) {
                toast.warning(warning);
              }
            }

            const saveResult = await window.electronAPI.writeExportToPath(arrayBuffer, targetPath);

            if (saveResult.success && saveResult.path) {
              setUnsavedExport(null);
              handleExportSaved("GIF", saveResult.path);
            } else {
              setUnsavedExport({ arrayBuffer, fileName: targetFileName, format: "gif" });
              const message = buildSaveDiagnosticMessage(
                "GIF",
                saveResult.message || "Failed to save GIF",
              );
              setExportError(message);
              toast.error(message);
            }
          } else {
            const message = buildExportDiagnosticMessage({
              formatLabel: "GIF",
              reason: result.error || "GIF export failed",
              sourcePath: videoSourcePath ?? videoPath,
              width: settings.gifConfig.width,
              height: settings.gifConfig.height,
              frameRate: settings.gifConfig.frameRate,
            });
            setExportError(message);
            toast.error(message);
          }
        } else {
          // MP4 Export
          const quality = settings.quality || exportQuality;
          const {
            width: exportWidth,
            height: exportHeight,
            bitrate,
            frameRate,
          } = calculateMp4ExportSettings({
            quality,
            sourceWidth: effectiveSourceDimensions.width,
            sourceHeight: effectiveSourceDimensions.height,
            aspectRatioValue,
          });

          const exporter = new VideoExporter({
            videoUrl: videoPath,
            webcamVideoUrl: webcamVideoPath || undefined,
            width: exportWidth,
            height: exportHeight,
            frameRate,
            bitrate,
            format: settings.format,
            codec: settings.format === "webm" ? "vp09.00.10.08" : "avc1.640033",
            wallpaper,
            backgroundOpacity,
            backgroundFit,
            frameBorderWidth,
            frameBorderColor,
            frameBorderOpacity,
            zoomRegions,
            trimRegions,
            speedRegions,
            showShadow: shadowIntensity > 0,
            shadowIntensity,
            showBlur,
            motionBlurAmount,
            borderRadius,
            padding,
            paddingEdges,
            cropRegion,
            cursorRecordingData,
            cursorScale: effectiveShowCursor ? cursorSize : 0,
            cursorSmoothing,
            cursorMotionBlur,
            cursorClickBounce,
            cursorClipToBounds,
            cursorTheme,
            annotationRegions,
            loupeRegions,
            webcamLayoutPreset,
            webcamMaskShape,
            webcamMirrored,
            webcamColorGrading,
            webcamReactiveZoom,
      webcamFaceTrack,
            webcamSizePreset,
            webcamPosition,
            cameraLayoutRegions,
            threeDRotationPreset,
            threeDReflection,
            previewWidth,
            previewHeight,
            cursorTelemetry,
            cursorClickTimestamps,
            soundtrack: soundtrack ?? undefined,
            noiseReduction: {
              enabled: noiseReductionEnabled,
              amount: noiseReductionAmount,
              mode: noiseReductionMode,
            },
            onProgress: (progress: ExportProgress) => {
              setExportProgress(progress);
            },
          });

          exporterRef.current = exporter;
          const result = await exporter.export();

          if (result.success && result.blob) {
            setLastExportedBlob(result.blob);
            const arrayBuffer = await result.blob.arrayBuffer();

            if (result.warnings) {
              for (const warning of result.warnings) {
                toast.warning(warning);
              }
            }

            const saveResult = await window.electronAPI.writeExportToPath(arrayBuffer, targetPath);

            if (saveResult.success && saveResult.path) {
              setUnsavedExport(null);
              handleExportSaved("Video", saveResult.path);
            } else {
              setUnsavedExport({ arrayBuffer, fileName: targetFileName, format: "mp4" });
              const message = buildSaveDiagnosticMessage(
                "Video",
                saveResult.message || "Failed to save video",
              );
              setExportError(message);
              toast.error(message);
            }
          } else {
            const message = buildExportDiagnosticMessage({
              formatLabel: "Video",
              reason: result.error || "Export failed",
              sourcePath: videoSourcePath ?? videoPath,
              width: exportWidth,
              height: exportHeight,
              frameRate,
              codec: "avc1.640033",
              bitrate,
            });
            setExportError(message);
            toast.error(message);
          }
        }

        if (wasPlaying) {
          videoPlaybackRef.current?.play();
        }
      } catch (error) {
        console.error("Export error:", error);
        if (error instanceof BackgroundLoadError) {
          const message = t("errors.exportBackgroundLoadFailed", { url: error.displayUrl });
          setExportError(message);
          toast.error(message);
        } else {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          const message = buildExportDiagnosticMessage({
            formatLabel: settings.format === "gif" ? "GIF" : "Video",
            reason: errorMessage,
            sourcePath: videoSourcePath ?? videoPath,
          });
          setExportError(message);
          toast.error(t("errors.exportFailedWithError", { error: message }));
        }
      } finally {
        isExportStartingRef.current = false;
        setIsPreparingExport(false);
        setIsExporting(false);
        exporterRef.current = null;
        // Keep the saved destination or error visible until the user dismisses it.
      }
    },
    [
      videoPath,
      videoSourcePath,
      webcamVideoPath,
      wallpaper,
      zoomRegions,
      trimRegions,
      speedRegions,
      shadowIntensity,
      showBlur,
      motionBlurAmount,
      borderRadius,
      padding,
      paddingEdges,
      cropRegion,
      cursorRecordingData,
      annotationRegions,
      cameraLayoutRegions,
      isPlaying,
      aspectRatio,
      webcamLayoutPreset,
      webcamMaskShape,
      webcamMirrored,
      webcamReactiveZoom,
      webcamFaceTrack,
      webcamColorGrading,
      webcamSizePreset,
      webcamPosition,
      threeDRotationPreset,
      threeDReflection,
      exportQuality,
      handleExportSaved,
      soundtrack,
      noiseReductionEnabled,
      noiseReductionAmount,
      cursorTelemetry,
      cursorClickTimestamps,
      effectiveShowCursor,
      cursorSize,
      cursorSmoothing,
      cursorMotionBlur,
      cursorClickBounce,
      cursorClipToBounds,
      cursorTheme,
      t,
    ],
  );

  const handleOpenExportDialog = useCallback(() => {
    if (!videoPath) {
      toast.error("No video loaded");
      return;
    }

    const video = videoPlaybackRef.current?.video;
    if (!video) {
      toast.error("Video not ready");
      return;
    }

    setShowExportDialog(true);
    setExportProgress(null);
    setExportError(null);
    setExportedFilePath(null);
  }, [videoPath]);

  const handleStartExport = useCallback(() => {
    if (!videoPath) {
      toast.error("No video loaded");
      return;
    }

    const video = videoPlaybackRef.current?.video;
    if (!video) {
      toast.error("Video not ready");
      return;
    }

    // Build export settings from current state
    const sourceWidth = video.videoWidth || DEFAULT_SOURCE_DIMENSIONS.width;
    const sourceHeight = video.videoHeight || DEFAULT_SOURCE_DIMENSIONS.height;
    const effectiveSourceDimensions = calculateEffectiveSourceDimensions(
      sourceWidth,
      sourceHeight,
      cropRegion,
    );
    const aspectRatioValue =
      aspectRatio === "native"
        ? getNativeAspectRatioValue(sourceWidth, sourceHeight, cropRegion)
        : getAspectRatioValue(aspectRatio);
    const gifDimensions = calculateOutputDimensions(
      effectiveSourceDimensions.width,
      effectiveSourceDimensions.height,
      gifSizePreset,
      GIF_SIZE_PRESETS,
      aspectRatioValue,
    );

    const settings: ExportSettings = {
      format: exportFormat,
      quality: exportFormat === "mp4" || exportFormat === "webm" ? exportQuality : undefined,
      gifConfig:
        exportFormat === "gif"
          ? {
              frameRate: gifFrameRate,
              loop: gifLoop,
              sizePreset: gifSizePreset,
              width: gifDimensions.width,
              height: gifDimensions.height,
            }
          : undefined,
    };

    handleExport(settings);
  }, [
    videoPath,
    exportFormat,
    exportQuality,
    gifFrameRate,
    gifLoop,
    gifSizePreset,
    aspectRatio,
    cropRegion,
    handleExport,
  ]);

  const handleCancelExport = useCallback(() => {
    if (exporterRef.current) {
      exporterRef.current.cancel();
      toast.info("Export canceled");
      setShowExportDialog(false);
      setIsExporting(false);
      setExportProgress(null);
      setExportError(null);
      setExportedFilePath(null);
    }
  }, []);

  const generateAutoCaptions = useCallback(
    async (minWords: number, maxWords: number) => {
      if (!videoPath) {
        toast.error(t("errors.noVideoLoaded"));
        return;
      }
      if (isAutoCaptioningRef.current) {
        toast.error(t("autoCaptions.busy"));
        return;
      }
      const minW = Math.max(1, Math.min(minWords, maxWords));
      const maxW = Math.max(minW, maxWords);

      isAutoCaptioningRef.current = true;
      captionAbortRef.current = new AbortController();
      setIsAutoCaptioning(true);
      toast.loading(t("autoCaptions.generating"), { id: AUTO_CAPTION_PROGRESS_TOAST_ID });
      try {
        const { samples, truncated, durationSec } = await extractMono16kFromVideoUrl(videoPath, captionAbortRef.current?.signal);
        if (captionAbortRef.current?.signal.aborted) throw new DOMException("Caption generation cancelled.", "AbortError");
        if (!Number.isFinite(durationSec) || durationSec <= 0 || samples.length < 800) {
          toast.dismiss(AUTO_CAPTION_PROGRESS_TOAST_ID);
          toast.error(t("autoCaptions.noAudio"));
          return;
        }

        const { samples: speechSamples, trimSec } = trimLeadingSilenceMono16k(samples);
        if (speechSamples.length < 800) {
          toast.dismiss(AUTO_CAPTION_PROGRESS_TOAST_ID);
          toast.error(t("autoCaptions.noAudio"));
          return;
        }

        const trimMs = Math.round(trimSec * 1000);
        const trimRegionsForTranscribe = shiftTrimRegionsMsForCaptionBuffer(trimRegions, trimMs);

        const transcribeOptions = {
          signal: captionAbortRef.current?.signal,
          onStatus: (phase: "model" | "transcribe") => {
            if (phase === "model") {
              toast.loading(t("autoCaptions.loadingModel"), {
                id: AUTO_CAPTION_PROGRESS_TOAST_ID,
              });
            } else {
              toast.loading(t("autoCaptions.transcribing"), {
                id: AUTO_CAPTION_PROGRESS_TOAST_ID,
              });
            }
          },
        };

        let { segments: segmentsRaw, granularity } = await transcribeMono16kToSegments(
          speechSamples,
          {
            trimRegions: trimRegionsForTranscribe,
            ...transcribeOptions,
          },
        );
        let transcribedFromTrimmedBuffer = true;

        // Leading-silence trimming can return empty even when the full source has
        // speech. Retry once against the untrimmed buffer before giving up.
        if (segmentsRaw.length === 0 && trimSec > 0) {
          ({ segments: segmentsRaw, granularity } = await transcribeMono16kToSegments(samples, {
            trimRegions,
            ...transcribeOptions,
          }));
          transcribedFromTrimmedBuffer = false;
        }

        const segments =
          transcribedFromTrimmedBuffer && trimSec > 0
            ? segmentsRaw.map((s) => ({
                ...s,
                startSec: s.startSec + trimSec,
                endSec: s.endSec + trimSec,
              }))
            : segmentsRaw;

        let { regions, nextNumericId, nextZIndex } = captionSegmentsToAnnotationRegions(
          segments,
          nextAnnotationIdRef.current,
          nextAnnotationZIndexRef.current,
          {
            minWordsPerCaption: minW,
            maxWordsPerCaption: maxW,
            timestampGranularity: granularity,
          },
        );

        if (regions.length === 0 && segments.length > 0) {
          ({ regions, nextNumericId, nextZIndex } = captionSegmentsToAnnotationRegions(
            segments,
            nextAnnotationIdRef.current,
            nextAnnotationZIndexRef.current,
            {
              minWordsPerCaption: 1,
              maxWordsPerCaption: Number.MAX_SAFE_INTEGER,
              timestampGranularity: granularity,
            },
          ));
        }

        if (regions.length === 0) {
          toast.dismiss(AUTO_CAPTION_PROGRESS_TOAST_ID);
          toast.info(t("autoCaptions.noneHeard"));
          return;
        }

        pushState((prev) => ({ annotationRegions: [...prev.annotationRegions, ...regions] }));
        nextAnnotationIdRef.current = nextNumericId;
        nextAnnotationZIndexRef.current = nextZIndex;

        toast.dismiss(AUTO_CAPTION_PROGRESS_TOAST_ID);
        const minutesTrunc = String(Math.round(MAX_CAPTION_AUDIO_SEC / 60));
        if (truncated) {
          toast.success(t("autoCaptions.done", { count: String(regions.length) }), {
            description: t("autoCaptions.truncated", { minutes: minutesTrunc }),
          });
        } else {
          toast.success(t("autoCaptions.done", { count: String(regions.length) }));
        }
      } catch (e) {
        console.error(e);
        toast.dismiss(AUTO_CAPTION_PROGRESS_TOAST_ID);
        const detail = e instanceof Error ? e.message : String(e);
        if (e instanceof DOMException && e.name === "AbortError") toast.info("Caption generation cancelled.");
        else toast.error(t("autoCaptions.failed"), { description: detail });
      } finally {
        isAutoCaptioningRef.current = false;
        captionAbortRef.current = null;
        setIsAutoCaptioning(false);
      }
    },
    [videoPath, trimRegions, pushState, t],
  );

  const handleRemoveSilence = useCallback(
    async (options: { action?: "trim" | "speed"; thresholdDb?: number; minSilenceSec?: number } = {}) => {
      if (!videoPath) {
        toast.error(t("errors.noVideoLoaded"));
        return;
      }
      if (isRemovingSilence) return;

      const action = options.action ?? "trim";
      const thresholdDb = options.thresholdDb ?? -38;
      const minSilenceDurationSec = options.minSilenceSec ?? 0.6;

      setIsRemovingSilence(true);
      const toastId = "silence-detection";
      toast.loading(t("silenceRemoval.analyzing"), { id: toastId });

      try {
        const { samples, durationSec } = await extractMono16kFromVideoUrl(videoPath);
        if (!Number.isFinite(durationSec) || durationSec <= 0 || samples.length < 800) {
          toast.dismiss(toastId);
          toast.error(t("silenceRemoval.noAudio"));
          return;
        }

        const detected = detectSilenceSegments(samples, 16000, {
          thresholdDb,
          minSilenceDurationSec,
          paddingSec: 0.12,
          totalDurationSec: durationSec,
        });

        if (detected.length === 0) {
          toast.dismiss(toastId);
          toast.info(t("silenceRemoval.noneFound", { duration: String(minSilenceDurationSec) }));
          return;
        }

        if (action === "speed") {
          const { newSpeeds, nextIdCounter } = createSpeedRegionsFromSilence(
            detected,
            3,
            speedRegions,
            nextSpeedIdRef.current,
          );
          if (newSpeeds.length === 0) {
            toast.dismiss(toastId);
            toast.info("All detected pauses already have speed regions.");
            return;
          }
          nextSpeedIdRef.current = nextIdCounter;
          pushState((prev) => ({
            speedRegions: [...prev.speedRegions, ...newSpeeds],
          }));
          toast.dismiss(toastId);
          toast.success(
            t("silenceRemoval.speedSuccess", { count: String(newSpeeds.length), speed: "3" }),
          );
        } else {
          const { newTrims, nextIdCounter } = createTrimRegionsFromSilence(
            detected,
            trimRegions,
            nextTrimIdRef.current,
          );
          if (newTrims.length === 0) {
            toast.dismiss(toastId);
            toast.info("All detected pauses already have trim regions.");
            return;
          }
          nextTrimIdRef.current = nextIdCounter;
          pushState((prev) => ({
            trimRegions: [...prev.trimRegions, ...newTrims],
          }));
          const totalSavedSec = (
            newTrims.reduce((sum, r) => sum + (r.endMs - r.startMs), 0) / 1000
          ).toFixed(1);
          toast.dismiss(toastId);
          toast.success(
            t("silenceRemoval.cutSuccess", {
              count: String(newTrims.length),
              seconds: totalSavedSec,
            }),
          );
        }
      } catch (error) {
        console.error("Silence removal failed:", error);
        toast.dismiss(toastId);
        toast.error(t("silenceRemoval.failed"));
      } finally {
        setIsRemovingSilence(false);
      }
    },
    [videoPath, isRemovingSilence, speedRegions, trimRegions, pushState, t],
  );

  const handleSaveDiagnostic = useCallback(async () => {
    const result = await window.electronAPI.saveDiagnostic({
      error: exportError ?? "Manual diagnostic export",
      projectState: editorState,
      logs: [],
    });
    if (result.success) {
      toast.success("Diagnostic file saved");
    } else if (!result.canceled) {
      toast.error("Failed to save diagnostic file");
    }
  }, [exportError, editorState]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <div className="text-foreground">{t("loadingVideo")}</div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="text-destructive">{error}</div>
          <button
            type="button"
            onClick={() => { setError(null); void handleLoadProject(); }}
            className="px-3 py-1.5 rounded-md bg-[#e4e4e7] text-[#0a0a0b] text-sm hover:bg-[#e4e4e7]/90"
          >
            {ts("project.load")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="foom-editor flex flex-col h-screen text-slate-200 overflow-hidden">
      <Dialog open={showAutoCaptionsDialog} onOpenChange={setShowAutoCaptionsDialog}>
        <DialogContent
          className="sm:max-w-md"
          style={{ WebkitAppRegion: "no-drag" } as CSSProperties}
        >
          <DialogHeader>
            <DialogTitle>{t("autoCaptions.dialogTitle")}</DialogTitle>
            <DialogDescription>{t("autoCaptions.dialogDescription")}</DialogDescription>
            <p className="text-xs text-zinc-400">{CAPTION_MODEL_NOTICE}</p>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="caption-min-words">{t("autoCaptions.minWords")}</Label>
              <Select
                value={String(captionWordsMin)}
                onValueChange={(v) => {
                  const n = Number.parseInt(v, 10);
                  setCaptionWordsMin(n);
                  if (n > captionWordsMax) setCaptionWordsMax(n);
                }}
              >
                <SelectTrigger id="caption-min-words" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAPTION_WORD_CHOICES.map((n) => (
                    <SelectItem key={`min-${n}`} value={String(n)}>
                      {t("autoCaptions.wordsCount", { count: String(n) })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="caption-max-words">{t("autoCaptions.maxWords")}</Label>
              <Select
                value={String(captionWordsMax)}
                onValueChange={(v) => {
                  const n = Number.parseInt(v, 10);
                  setCaptionWordsMax(n);
                  if (n < captionWordsMin) setCaptionWordsMin(n);
                }}
              >
                <SelectTrigger id="caption-max-words" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAPTION_WORD_CHOICES.map((n) => (
                    <SelectItem key={`max-${n}`} value={String(n)}>
                      {t("autoCaptions.wordsCount", { count: String(n) })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowAutoCaptionsDialog(false)}
              className="border-white/20 bg-transparent text-white hover:bg-white/10"
            >
              {t("autoCaptions.dialogCancel")}
            </Button>
            <Button
              type="button"
              disabled={isAutoCaptioning}
              onClick={() => {
                setShowAutoCaptionsDialog(false);
                void generateAutoCaptions(captionWordsMin, captionWordsMax);
              }}
              className="bg-[#e4e4e7] text-[#0a0a0b] hover:bg-[#e4e4e7]/90"
            >
              {t("autoCaptions.generate")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div
        className="studio-topbar flex-shrink-0 flex items-center justify-between z-50"
        style={{ WebkitAppRegion: "drag" } as CSSProperties}
      >
        <div
          className="flex items-center gap-1.5 pl-0.5"
          style={{ WebkitAppRegion: "no-drag" } as CSSProperties}
        >
          <img
            src="/app-icon.png"
            className="studio-brand-symbol object-contain mr-1"
            alt=""
            aria-hidden="true"
          />
          <span className="studio-wordmark mr-2">
            foOm<span>studio</span>
          </span>
          <button
            type="button"
            onClick={handleLoadProject}
            title={ts("project.load")}
            aria-label={ts("project.load")}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150"
          >
            <FolderOpen size={15} />
          </button>
          <button
            type="button"
            onClick={handleSaveProject}
            title={ts("project.save")}
            aria-label={ts("project.save")}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150"
          >
            <Save size={15} />
          </button>
          <button
            type="button"
            onClick={requestNewRecording}
            title={t("newRecording.title")}
            aria-label={t("newRecording.title")}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150"
          >
            <Video size={15} />
          </button>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                data-testid="recent-projects-trigger"
                className="flex h-7 items-center gap-1 rounded-[6px] px-2 text-[11px] font-medium text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150"
                title="Recent projects"
              >
                Recent
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-60 border border-[#303030] bg-[#171717] p-1.5 rounded-[10px] shadow-xl z-50" align="start">
              <div className="px-2 py-1 text-[11px] font-medium text-[#737373]">Recent projects</div>
              {recentProjects.length === 0 ? (
                <div className="px-2 py-2 text-[11px] text-[#737373]">No recent projects yet.</div>
              ) : (
                recentProjects.slice(0, 6).map((item, idx) => (
                  <button
                    key={item.path || idx}
                    type="button"
                    onClick={() => {
                      if (item.path) {
                        window.electronAPI?.loadProjectFile?.().catch(() => {});
                      }
                      setRecentProjects((prev) => prev);
                    }}
                    className="flex w-full items-center justify-between rounded-[6px] px-2 py-1.5 text-left text-[12px] text-[#d4d4d4] hover:bg-[#262626] hover:text-[#f5f5f5]"
                  >
                    <span className="truncate">{item.title || item.path.split(/[/\\]/).pop() || "Project"}</span>
                  </button>
                ))
              )}
            </PopoverContent>
          </Popover>
          <StylePresetsMenu
            currentStyle={{
              wallpaper,
              padding,
              borderRadius,
              shadowIntensity,
              showBlur,
              motionBlurAmount,
              aspectRatio,
              motionPreset,
              threeDRotationPreset,
              threeDReflection,
            }}
            onApplyPreset={(preset) => {
              pushState((prev) => ({
                ...prev,
                ...preset.style,
              }));
            }}
          />
          <div className="studio-document-label">
            {isEditingTitle ? (
              <input
                type="text"
                aria-label="Project title"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => {
                  const trimmed = titleDraft.trim();
                  if (trimmed) setCustomProjectTitle(trimmed);
                  setIsEditingTitle(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const trimmed = titleDraft.trim();
                    if (trimmed) setCustomProjectTitle(trimmed);
                    setIsEditingTitle(false);
                  } else if (e.key === "Escape") {
                    setIsEditingTitle(false);
                  }
                }}
                className="h-5 w-40 rounded bg-[#222222] px-1.5 text-[12px] font-semibold text-[#f5f5f5] outline-none ring-1 ring-white/25"
              />
            ) : (
              <button
                type="button"
                data-testid="inline-project-title"
                title="Click to rename project"
                onClick={() => {
                  const currentLabel =
                    customProjectTitle ||
                    (videoSourcePath && /^(blob:|indexeddb:)/.test(videoSourcePath)
                      ? "Imported video"
                      : videoSourcePath?.split(/[/\\]/).pop() || "Untitled recording");
                  setTitleDraft(currentLabel);
                  setIsEditingTitle(true);
                }}
                className="text-left hover:underline"
              >
                <strong>
                  {customProjectTitle ||
                    (videoSourcePath && /^(blob:|indexeddb:)/.test(videoSourcePath)
                      ? "Imported video"
                      : videoSourcePath?.split(/[/\\]/).pop() || "Untitled recording")}
                </strong>
              </button>
            )}
            <span>
              {hasUnsavedChanges
                ? "Unsaved changes"
                : videoPath
                  ? "Local project"
                  : "Ready to create"}
            </span>
          </div>
        </div>
        <div
          className="flex-1 flex items-center justify-end gap-1"
          style={{ WebkitAppRegion: "no-drag" } as CSSProperties}
        >
          <button
            type="button"
            data-testid="toggle-inspector-button"
            aria-pressed={!inspectorCollapsed}
            onClick={() => setInspectorCollapsed((prev) => !prev)}
            title={inspectorCollapsed ? "Show inspector" : "Hide inspector"}
            className="flex h-7 items-center gap-1 rounded-[6px] px-2 text-[11px] font-medium text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150"
          >
            {inspectorCollapsed ? "Show Inspector" : "Hide Inspector"}
          </button>
          <button
            type="button"
            onClick={undo}
            title="Undo"
            aria-label="Undo"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={redo}
            title="Redo"
            aria-label="Redo"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150"
          >
            <Redo2 size={14} />
          </button>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1.5 px-2.5 h-7 rounded-[6px] text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150 text-[12px] font-medium"
                aria-label="Presets"
              >
                <Sparkles size={13} />
                Presets
              </button>
            </PopoverTrigger>
            <PopoverContent
              className="w-56 border border-[#303030] bg-[#171717] p-1.5 rounded-[10px] shadow-xl z-50"
              align="end"
            >
              <div className="px-2 py-1 text-[11px] font-medium text-[#737373]">
                Composition presets
              </div>
              {[
                {
                  label: "Clean Presentation",
                  patch: { aspectRatio: "16:9" as const, padding: 36, borderRadius: 12, shadowIntensity: 0.55 },
                },
                {
                  label: "Minimal Dark",
                  patch: { aspectRatio: "16:9" as const, padding: 24, borderRadius: 8, shadowIntensity: 0.4, wallpaper: "#111111" },
                },
                {
                  label: "Product Demo",
                  patch: { aspectRatio: "16:9" as const, padding: 48, borderRadius: 16, shadowIntensity: 0.65 },
                },
                {
                  label: "Vertical Social (9:16)",
                  patch: { aspectRatio: "9:16" as const, padding: 20, borderRadius: 14, shadowIntensity: 0.5 },
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => pushState(preset.patch)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] text-[12px] text-[#f5f5f5] hover:bg-[#292929] transition-colors text-left"
                >
                  <span>{preset.label}</span>
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <div className="mx-1 h-4 w-px bg-[#262626]" />
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="studio-export-button flex items-center gap-2 rounded-lg transition-all text-xs font-semibold cursor-pointer"
              >
                <Share2 size={14} />
                Export
              </button>
            </PopoverTrigger>
            <PopoverContent
              className="studio-export-popover w-80 backdrop-blur-xl border p-4 rounded-xl shadow-2xl z-50"
              align="end"
            >
              <div className="space-y-4">
                {/* Format Selector */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExportFormat("mp4")}
                    data-active={exportFormat === "mp4"}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border transition-all text-xs font-medium cursor-pointer",
                      exportFormat === "mp4"
                        ? "bg-white/[0.08] border-white/30 text-white"
                        : "bg-white/5 border-transparent text-slate-400 hover:bg-white/10 hover:text-slate-200",
                    )}
                  >
                    <Film className="w-3.5 h-3.5" />
                    MP4
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportFormat("webm")}
                    data-active={exportFormat === "webm"}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border transition-all text-xs font-medium cursor-pointer",
                      exportFormat === "webm"
                        ? "bg-white/[0.08] border-white/30 text-white"
                        : "bg-white/5 border-transparent text-slate-400 hover:bg-white/10 hover:text-slate-200",
                    )}
                  >
                    <Film className="w-3.5 h-3.5" />
                    WebM
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportFormat("gif")}
                    data-active={exportFormat === "gif"}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border transition-all text-xs font-medium cursor-pointer",
                      exportFormat === "gif"
                        ? "bg-white/[0.08] border-white/30 text-white"
                        : "bg-white/5 border-transparent text-slate-400 hover:bg-white/10 hover:text-slate-200",
                    )}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    GIF
                  </button>
                </div>

                {/* Video options */}
                {(exportFormat === "mp4" || exportFormat === "webm") && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Resolution
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(["low", "medium", "good", "ultra", "source"] as ExportQuality[]).map(
                        (quality) => {
                          const dimensions = getMp4ExportDimensions(quality);
                          const isSelected = exportQuality === quality;
                          return (
                            <button
                              key={quality}
                              type="button"
                              onClick={() => setExportQuality(quality)}
                              data-active={isSelected}
                              className={cn(
                                "flex flex-col items-center justify-center py-2 px-2.5 rounded-lg border transition-all text-center cursor-pointer",
                                isSelected
                                  ? "bg-white/[0.08] border-white/30 text-white"
                                  : "bg-white/5 border-transparent text-slate-400 hover:bg-white/10 hover:text-slate-200",
                              )}
                            >
                              <span className="text-xs font-semibold uppercase tracking-wider">
                                {MP4_EXPORT_QUALITY_LABELS[quality]}
                              </span>
                              <span className="text-[9px] opacity-75 font-mono mt-0.5">
                                {dimensions.width} x {dimensions.height}
                              </span>
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>
                )}

                {/* GIF options */}
                {exportFormat === "gif" && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Output Size
                      </div>
                      <div className="flex bg-white/5 border border-white/5 p-0.5 grid grid-cols-3 h-7 rounded-lg">
                        {Object.entries(GIF_SIZE_PRESETS).map(([key, _preset]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setGifSizePreset(key as GifSizePreset)}
                            className={cn(
                              "rounded-md transition-all text-[10px] font-medium cursor-pointer",
                              gifSizePreset === key
                                ? "bg-white/20 text-white"
                                : "text-slate-400 hover:text-slate-200",
                            )}
                          >
                            {key === "original"
                              ? "Orig"
                              : key.charAt(0).toUpperCase() + key.slice(1, 3)}
                          </button>
                        ))}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {gifOutputDimensions.width} × {gifOutputDimensions.height}px
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Frame Rate
                      </div>
                      <div className="flex bg-white/5 border border-white/5 p-0.5 grid grid-cols-3 h-7 rounded-lg">
                        {GIF_FRAME_RATES.map((rate) => (
                          <button
                            key={rate.value}
                            type="button"
                            onClick={() => setGifFrameRate(rate.value)}
                            className={cn(
                              "rounded-md transition-all text-[10px] font-medium cursor-pointer",
                              gifFrameRate === rate.value
                                ? "bg-white/20 text-white"
                                : "text-slate-400 hover:text-slate-200",
                            )}
                          >
                            {rate.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between py-1 border-t border-white/5 pt-2">
                      <div>
                        <label className="text-xs font-semibold text-slate-200">
                          Loop Animation
                        </label>
                        <p className="text-[10px] text-slate-500">GIF will play continuously</p>
                      </div>
                      <Switch
                        checked={gifLoop}
                        onCheckedChange={setGifLoop}
                        className="data-[state=checked]:bg-[#e4e4e7] scale-90"
                      />
                    </div>
                  </div>
                )}

                {/* Action trigger button */}
                <Button
                  type="button"
                  size="lg"
                  onClick={handleOpenExportDialog}
                  className="studio-export-start w-full py-5 text-xs font-semibold flex items-center justify-center gap-2 rounded-xl hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {exportFormat === "gif" ? "Export GIF" : "Export Video"}
                </Button>
              </div>
            </PopoverContent>
          </Popover>
          <div className="mx-1 h-4 w-px bg-white/10" />
          <button
            type="button"
            title={ts("project.settings")}
            aria-label={ts("project.settings")}
            onClick={() => {
              void window.electronAPI?.switchToSettings?.();
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/45 hover:text-white/90 hover:bg-white/[0.08] transition-all duration-150"
          >
            <Settings2 size={14} />
          </button>
        </div>
      </div>

      {/* Empty state shown when no video is loaded */}
      {!videoPath && (
        <div className="studio-empty-workspace flex-1 min-h-0 relative">
          <EditorEmptyState
            onVideoImported={(path) => {
              setVideoPath(toFileUrl(path));
              setVideoSourcePath(path);
              setWebcamVideoPath(null);
              setWebcamVideoSourcePath(null);
            }}
            onProjectOpened={async (project, path) => {
              const restored = await applyLoadedProject(project, path);
              if (!restored) {
                toast.error(t("project.invalidFormat"));
              }
            }}
          />
        </div>
      )}

      {videoPath && (
        <div className="editor-workspace flex-1 min-h-0 relative">
          <PanelGroup orientation="vertical" className="h-full w-full min-h-0">
            <Panel defaultSize="70%" minSize="50%" maxSize="82%">
              <PanelGroup orientation="horizontal" className="h-full w-full">
                <Panel defaultSize="76%" minSize="62%" className="h-full min-w-0">
                  <div className="editor-main-deck h-full min-h-0 relative flex flex-col">
                    {!isFullscreen && (
                      <div className="studio-preview-heading">
                        <span>Canvas preview</span>
                        <span>{aspectRatio === "native" ? "Original ratio" : aspectRatio}</span>
                      </div>
                    )}
                    {!isFullscreen && motion && (
                      <div className="absolute top-1 right-4 z-10 flex items-center gap-2 rounded-md bg-[#15161b] px-2 py-1 text-xs text-white">
                        <label>
                          <span className="sr-only">Autozoom preset</span>
                          <select
                            className="bg-[#15161b]"
                            value={motionPreset}
                            onChange={event => {
                              const preset = event.target.value as keyof typeof MOTION_PRESETS;
                              pushState(prev => {
                                if (!autoZoomEnabled || duration <= 0) return { motionPreset: preset };
                                const manual = prev.zoomRegions.filter(region => region.source !== "auto");
                                return { motionPreset: preset, zoomRegions: [...manual, ...buildAutoZoomRegions(manual, preset)] };
                              });
                            }}
                          >
                            <option value="calm">Calm</option>
                            <option value="balanced">Balanced</option>
                            <option value="energetic">Energetic</option>
                          </select>
                        </label>
                        <button type="button" aria-pressed={showMotionDebug} onClick={() => setShowMotionDebug(value => !value)}>Debug</button>
                      </div>
                    )}
                    <div className="editor-preview-zone min-w-0 min-h-0 flex-1">
                      <div
                        ref={playerContainerRef}
                        className={
                          isFullscreen
                            ? "fixed inset-0 z-[99999] w-full h-full flex flex-col items-center justify-center bg-[#09090b]"
                            : "editor-preview-panel w-full h-full flex flex-col items-center justify-center overflow-hidden relative"
                        }
                      >
                        {/* Video preview */}
                        <div className="w-full min-h-0 flex justify-center items-center flex-auto px-2.5 pt-2 pb-1">
                          <div
                            className="relative flex justify-center items-center w-auto h-full max-w-full max-h-full box-border"
                            style={{
                              aspectRatio:
                                aspectRatio === "native"
                                  ? getNativeAspectRatioValue(
                                      videoPlaybackRef.current?.video?.videoWidth ||
                                        DEFAULT_SOURCE_DIMENSIONS.width,
                                      videoPlaybackRef.current?.video?.videoHeight ||
                                        DEFAULT_SOURCE_DIMENSIONS.height,
                                      cropRegion,
                                    )
                                  : getAspectRatioValue(aspectRatio),
                            }}
                          >
                            <VideoPlayback
                              key={`${videoPath || "no-video"}:${webcamVideoPath || "no-webcam"}`}
                              aspectRatio={aspectRatio}
                              ref={videoPlaybackRef}
                              videoPath={videoPath || ""}
                              webcamVideoPath={webcamVideoPath || undefined}
                              webcamLayoutPreset={webcamLayoutPreset}
                              webcamMaskShape={webcamMaskShape}
                              webcamMirrored={webcamMirrored}
                              webcamColorGrading={webcamColorGrading}
                              webcamFaceTrack={webcamFaceTrack}
                              webcamReactiveZoom={webcamReactiveZoom}
                              webcamSizePreset={webcamSizePreset}
                              webcamPosition={webcamPosition}
                              cameraLayoutRegions={cameraLayoutRegions}
                              threeDRotationPreset={threeDRotationPreset}
                              threeDReflection={threeDReflection}
                              onWebcamPositionChange={(pos) => updateState({ webcamPosition: pos })}
                              onWebcamPositionDragEnd={commitState}
                              onDurationChange={setDuration}
                              onTimeUpdate={setCurrentTime}
                              currentTime={currentTime}
                              onPlayStateChange={setIsPlaying}
                              onError={setError}
                              wallpaper={wallpaper}
                              backgroundOpacity={backgroundOpacity}
                              backgroundFit={backgroundFit}
                              frameBorderWidth={frameBorderWidth}
                              frameBorderColor={frameBorderColor}
                              frameBorderOpacity={frameBorderOpacity}
                              zoomRegions={zoomRegions}
                              selectedZoomId={selectedZoomId}
                              onSelectZoom={handleSelectZoom}
                              onZoomFocusChange={handleZoomFocusChange}
                              onZoomFocusDragEnd={commitState}
                              isPlaying={isPlaying}
                              showShadow={shadowIntensity > 0}
                              shadowIntensity={shadowIntensity}
                              showBlur={showBlur}
                              motionBlurAmount={motionBlurAmount}
                              borderRadius={borderRadius}
                              padding={padding}
                              paddingEdges={paddingEdges}
                              cropRegion={cropRegion}
                              cursorRecordingData={cursorRecordingData}
                              trimRegions={trimRegions}
                              speedRegions={speedRegions}
                              annotationRegions={annotationOnlyRegions}
                              loupeRegions={loupeRegions}
                              selectedAnnotationId={selectedAnnotationId}
                              onSelectAnnotation={handleSelectAnnotation}
                              onAnnotationPositionChange={handleAnnotationPositionChange}
                              onAnnotationSizeChange={handleAnnotationSizeChange}
                              blurRegions={blurRegions}
                              selectedBlurId={selectedBlurId}
                              onSelectBlur={handleSelectBlur}
                              onBlurPositionChange={handleAnnotationPositionChange}
                              onBlurSizeChange={handleAnnotationSizeChange}
                              onBlurDataChange={handleBlurDataPreviewChange}
                              onBlurDataCommit={commitState}
                              cursorTelemetry={cursorTelemetry}
                              cursorClickTimestamps={cursorClickTimestamps}
                              showCursor={effectiveShowCursor}
                              cursorSize={cursorSize}
                              cursorSmoothing={cursorSmoothing}
                              cursorMotionBlur={cursorMotionBlur}
                              cursorClickBounce={cursorClickBounce}
                              cursorClipToBounds={cursorClipToBounds}
                              cursorTheme={cursorTheme}
                              isPreviewingZoom={isPreviewingZoom}
                            />
                          </div>
                        </div>
                        {showMotionDebug && !isFullscreen && (
                          <div className="pointer-events-none absolute bottom-14 left-4 z-10 rounded bg-black/85 p-2 text-xs text-white">
                            <div>Zoom: {debugRegion?.motionReason ?? "idle"} · Event: {debugEvent?.type ?? "none"}</div>
                            {debugRegion && <div>Target: {debugRegion.focus.cx.toFixed(2)}, {debugRegion.focus.cy.toFixed(2)}</div>}
                            {debugPose && <div>Camera: {debugPose.cx.toFixed(2)}, {debugPose.cy.toFixed(2)} · {debugPose.scale.toFixed(2)}×</div>}
                            <div className="relative mt-1 h-14 w-24 border border-white/40" aria-hidden="true">
                              {debugPose && <div className="absolute border border-violet-400" style={{
                                left: `${(debugPose.cx - 0.5 / debugPose.scale) * 100}%`,
                                top: `${(debugPose.cy - 0.5 / debugPose.scale) * 100}%`,
                                width: `${100 / debugPose.scale}%`,
                                height: `${100 / debugPose.scale}%`,
                              }} />}
                              {debugRegion && <div className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300" style={{
                                left: `${debugRegion.focus.cx * 100}%`,
                                top: `${debugRegion.focus.cy * 100}%`,
                              }} />}
                            </div>
                          </div>
                        )}
                        {/* Playback controls */}
                        <div className="studio-playback-bar w-full flex-shrink-0 px-3 py-1.5">
                          <PlaybackControls
                            isPlaying={isPlaying}
                            currentTime={currentTime}
                            duration={duration}
                            isFullscreen={isFullscreen}
                            onToggleFullscreen={toggleFullscreen}
                            onTogglePlayPause={togglePlayPause}
                            onSeek={handleSeek}
                          />
                        </div>
                      </div>
                    </div>

                  </div>
                </Panel>
                {!inspectorCollapsed && (
                  <>
                    <PanelResizeHandle className="editor-resize-handle w-1 cursor-col-resize" />
                    <Panel defaultSize="24%" minSize="20%" maxSize="34%" className="h-full">
                      <div className="editor-settings-rail h-full">
                        <SettingsPanel
                          layoutControlsInPreview
                          layoutControls={webcamVideoPath ? (<LayoutControls preset={webcamLayoutPreset} size={webcamSizePreset} shape={webcamMaskShape}
                        faceTracking={Boolean(webcamFaceTrack?.length)}
                        analyzingFaces={analyzingCameraFaces}
                        onCancelFaceTracking={() => cameraFaceAnalysis.current?.abort()}
                        onFaceTracking={async enabled => {
                          if (analyzingCameraFaces) return;
                          if (!enabled) { pushState({ webcamFaceTrack: [] }); return; }
                          const controller = new AbortController();
                          cameraFaceAnalysis.current?.abort();
                          cameraFaceAnalysis.current = controller;
                          setAnalyzingCameraFaces(true);
                          try {
                            const api = window.electronAPI || window.foomNative;
                            const source = api?.resolveVideoPath ? await api.resolveVideoPath(webcamVideoPath) : webcamVideoPath;
                            const samples = await analyzeCameraFaces(source, controller.signal, duration);
                            if (!controller.signal.aborted) pushState({ webcamFaceTrack: samples });
                          } catch (error) {
                            if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : "Could not analyze the camera.");
                          } finally {
                            if (cameraFaceAnalysis.current === controller) setAnalyzingCameraFaces(false);
                          }
                        }}
                        hideDuringSilence={cameraLayoutRegions.some(region => region.id.startsWith("camera-quiet-") && region.source !== "manual")}
                        analyzingSilence={isRemovingSilence}
                        onHideDuringSilence={async enabled => {
                          if (isRemovingSilence) return;
                          if (!enabled) {
                            pushState(prev => ({ cameraLayoutRegions: prev.cameraLayoutRegions.filter(region => !region.id.startsWith("camera-quiet-") || region.source === "manual") }));
                            return;
                          }
                          setIsRemovingSilence(true);
                          const takePath = videoPath;
                          try {
                            const { samples, durationSec } = await extractMono16kFromVideoUrl(takePath);
                            if (samples.length < 800 || durationSec <= 0) throw new Error("No recorded audio is available for silence detection.");
                            const quiet = detectSilenceSegments(samples, 16000, { minSilenceDurationSec: 1.5, paddingSec: 0.25, totalDurationSec: durationSec });
                            if (cameraAnalysisTake.current !== takePath) return;
                            pushState(prev => {
                              const manual = prev.cameraLayoutRegions.filter(region => !region.id.startsWith("camera-quiet-") || region.source === "manual");
                              const generated = quiet.filter(segment => !manual.some(region => region.startMs < segment.trimEndMs && region.endMs > segment.trimStartMs))
                                .map((segment, index) => ({ id: `camera-quiet-${index}-${Date.now()}`, startMs: segment.trimStartMs,
                                  endMs: Math.min(Math.round(durationSec * 1000), segment.trimEndMs), layoutPreset: "no-webcam" as const, source: "silence" as const }));
                              return { cameraLayoutRegions: [...manual, ...generated] };
                            });
                            if (!quiet.length) toast.info("No long silent moments found.");
                          } catch (error) {
                            toast.error(error instanceof Error ? error.message : "Could not analyze camera silence.");
                          } finally { setIsRemovingSilence(false); }
                        }}
                        onPreset={value => pushState({ webcamLayoutPreset: value,
                          ...(value === "picture-in-picture" ? { webcamMaskShape: "circle" as const } : {}) })}
                        mirrored={webcamMirrored} reactive={webcamReactiveZoom} position={webcamPosition ?? null}
                        padding={padding} radius={borderRadius} background={wallpaper}
                        cameraLayoutRegions={cameraLayoutRegions}
                        currentTimeMs={Math.round(currentTime * 1000)}
                        durationMs={Math.round(duration * 1000)}
                        onAddLayoutSegment={(segmentPreset) => {
                          const totalMs = Math.round(duration * 1000);
                          if (totalMs < 100) return;
                          const startMs = Math.max(0, Math.min(totalMs - 100, Math.round(currentTime * 1000)));
                          const endMs = Math.min(totalMs, startMs + 3000);
                          pushState({
                            cameraLayoutRegions: [
                              ...cameraLayoutRegions,
                              {
                                id: `cam-layout-${Date.now()}`,
                                startMs,
                                endMs,
                                layoutPreset: segmentPreset,
                                webcamMaskShape: segmentPreset === "picture-in-picture" ? "circle" : undefined,
                                webcamSizePreset: segmentPreset === "split-screen" ? 30 : webcamSizePreset,
                              },
                            ],
                          });
                        }}
                        onRemoveLayoutSegment={(id) =>
                          pushState({
                            cameraLayoutRegions: cameraLayoutRegions.filter((r) => r.id !== id),
                          })
                        }
                        onUpdateLayoutSegment={(id, patch) => pushState(prev => ({ cameraLayoutRegions: prev.cameraLayoutRegions.map(region => {
                          if (region.id !== id) return region;
                          const total = Math.max(100, Math.round(duration * 1000));
                          const startMs = Number.isFinite(patch.startMs) ? Math.max(0, Math.min(region.endMs - 100, patch.startMs!)) : region.startMs;
                          const endMs = Number.isFinite(patch.endMs) ? Math.max(startMs + 100, Math.min(total, patch.endMs!)) : region.endMs;
                          return { ...region, startMs, endMs, source: "manual" as const };
                        }) }))}
                        onSeekMs={(timeMs) => handleSeek(timeMs / 1000)}
                        onSize={value => updateState({ webcamSizePreset: value })}
                        onShape={value => pushState({ webcamMaskShape: value })}
                        onMirror={value => pushState({ webcamMirrored: value })}
                        colorGrading={webcamColorGrading}
                        onColorGrading={value => updateState({ webcamColorGrading: value })}
                        onReactive={value => pushState({ webcamReactiveZoom: value })}
                        onPosition={value => pushState({ webcamPosition: value })}
                        onPadding={value => updateState({ padding: value, paddingEdges: undefined })}
                        onRadius={value => updateState({ borderRadius: value })}
                        onBackground={value => pushState({ wallpaper: value })} onCommit={commitState}
                        onReset={target => target === "camera"
                          ? pushState({ webcamColorGrading: { brightness: 1, contrast: 1, saturation: 1 }, webcamSizePreset: webcamLayoutPreset === "split-screen" ? 30 : 25,
                              webcamPosition: null, webcamMirrored: false, webcamReactiveZoom: true, webcamMaskShape: "rectangle" })
                          : pushState({ padding: 50, paddingEdges: undefined, borderRadius: 12, wallpaper: "#303238" })}
                      />) : null}
                          selected={wallpaper}
                          onWallpaperChange={(w) => pushState({ wallpaper: w })}
                          backgroundOpacity={backgroundOpacity}
                          onBackgroundOpacityChange={setBackgroundOpacity}
                          backgroundFit={backgroundFit}
                          onBackgroundFitChange={setBackgroundFit}
                          frameBorderWidth={frameBorderWidth}
                          onFrameBorderWidthChange={setFrameBorderWidth}
                          frameBorderColor={frameBorderColor}
                          onFrameBorderColorChange={setFrameBorderColor}
                          frameBorderOpacity={frameBorderOpacity}
                          onFrameBorderOpacityChange={setFrameBorderOpacity}
                      selectedZoomEasingCurve={
                        selectedZoomId
                          ? (zoomRegions.find((z) => z.id === selectedZoomId)?.easingCurve ?? "smooth")
                          : "smooth"
                      }
                      onZoomEasingCurveChange={(curve) => {
                        if (!selectedZoomId) return;
                        pushState((prev) => ({
                          zoomRegions: prev.zoomRegions.map((z) =>
                            z.id === selectedZoomId ? { ...z, easingCurve: curve } : z,
                          ),
                        }));
                      }}
                      selectedZoomDepth={
                        selectedZoomId
                          ? zoomRegions.find((z) => z.id === selectedZoomId)?.depth
                          : null
                      }
                      onZoomDepthChange={(depth) => selectedZoomId && handleZoomDepthChange(depth)}
                      selectedZoomCustomScale={
                        selectedZoomId
                          ? (zoomRegions.find((z) => z.id === selectedZoomId)?.customScale ?? null)
                          : null
                      }
                      onZoomCustomScaleChange={handleZoomCustomScaleChange}
                      onZoomCustomScaleCommit={handleZoomCustomScaleCommit}
                      onZoomPreviewStart={() => setIsPreviewingZoom(true)}
                      onZoomPreviewEnd={() => setIsPreviewingZoom(false)}
                      selectedZoomFocusMode={
                        selectedZoomId
                          ? (zoomRegions.find((z) => z.id === selectedZoomId)?.focusMode ??
                            "manual")
                          : null
                      }
                      onZoomFocusModeChange={(mode) =>
                        selectedZoomId && handleZoomFocusModeChange(mode)
                      }
                      focusModeLocked={autoFocusAll}
                      selectedZoomFocus={
                        selectedZoomId
                          ? (zoomRegions.find((z) => z.id === selectedZoomId)?.focus ?? null)
                          : null
                      }
                      onZoomFocusCoordinateChange={(focus) =>
                        selectedZoomId && handleZoomFocusChange(selectedZoomId, focus)
                      }
                      onZoomFocusCoordinateCommit={commitState}
                      hasCursorTelemetry={cursorTelemetry.length > 0}
                      selectedZoomId={selectedZoomId}
                      onZoomDelete={handleZoomDelete}
                      selectedZoomRotationPreset={
                        selectedZoomId
                          ? (zoomRegions.find((z) => z.id === selectedZoomId)?.rotationPreset ??
                            null)
                          : null
                      }
                      onZoomRotationPresetChange={handleZoomRotationPresetChange}
                      selectedTrimId={selectedTrimId}
                      onTrimDelete={handleTrimDelete}
                      shadowIntensity={shadowIntensity}
                      onShadowChange={(v) => updateState({ shadowIntensity: v })}
                      onShadowCommit={commitState}
                      showBlur={showBlur}
                      onBlurChange={(v) => pushState({ showBlur: v })}
                      showTrimWaveform={showTrimWaveform}
                      onTrimWaveformChange={(v) => pushState({ showTrimWaveform: v })}
                      motionBlurAmount={motionBlurAmount}
                      onMotionBlurChange={(v) => updateState({ motionBlurAmount: v })}
                      onMotionBlurCommit={commitState}
                      borderRadius={borderRadius}
                      onBorderRadiusChange={(v) => updateState({ borderRadius: v })}
                      onBorderRadiusCommit={commitState}
                      padding={padding}
                      paddingEdges={paddingEdges}
                      onPaddingChange={(v) => updateState({ padding: v, paddingEdges: undefined })}
                      onPaddingEdgesChange={(v) => updateState({ paddingEdges: v })}
                      onPaddingCommit={commitState}
                      cropRegion={cropRegion}
                      onCropChange={(r) => pushState({ cropRegion: r })}
                      aspectRatio={aspectRatio}
                      hasWebcam={Boolean(webcamVideoPath)}
                      webcamLayoutPreset={webcamLayoutPreset}
                      onWebcamLayoutPresetChange={(preset) =>
                        pushState({
                          webcamLayoutPreset: preset,
                          webcamSizePreset: preset === "split-screen" ? 30 : webcamSizePreset,
                          ...(preset === "split-screen" ? { padding: 0, paddingEdges: undefined } : {}),
                          webcamPosition: preset === "picture-in-picture" ? webcamPosition : null,
                        })
                      }
                      webcamMaskShape={webcamMaskShape}
                      onWebcamMaskShapeChange={(shape) => pushState({ webcamMaskShape: shape })}
                      webcamMirrored={webcamMirrored}
                      webcamReactiveZoom={webcamReactiveZoom}
                      onWebcamMirroredChange={(mirrored) => pushState({ webcamMirrored: mirrored })}
                      onWebcamReactiveZoomChange={(reactive) =>
                        pushState({ webcamReactiveZoom: reactive })
                      }
                      threeDRotationPreset={threeDRotationPreset}
                      onThreeDRotationPresetChange={(preset) =>
                        pushState({ threeDRotationPreset: preset })
                      }
                      threeDReflection={threeDReflection}
                      onThreeDReflectionChange={(v) => updateState({ threeDReflection: v })}
                      onThreeDReflectionCommit={commitState}
                      webcamSizePreset={webcamSizePreset}
                      onWebcamSizePresetChange={(v) => updateState({ webcamSizePreset: v })}
                      onWebcamSizePresetCommit={commitState}
                      videoElement={videoPlaybackRef.current?.video || null}
                      exportQuality={exportQuality}
                      onExportQualityChange={setExportQuality}
                      exportFormat={exportFormat}
                      onExportFormatChange={setExportFormat}
                      gifFrameRate={gifFrameRate}
                      onGifFrameRateChange={setGifFrameRate}
                      gifLoop={gifLoop}
                      onGifLoopChange={setGifLoop}
                      gifSizePreset={gifSizePreset}
                      onGifSizePresetChange={setGifSizePreset}
                      gifOutputDimensions={calculateOutputDimensions(
                        calculateEffectiveSourceDimensions(
                          videoPlaybackRef.current?.video?.videoWidth ||
                            DEFAULT_SOURCE_DIMENSIONS.width,
                          videoPlaybackRef.current?.video?.videoHeight ||
                            DEFAULT_SOURCE_DIMENSIONS.height,
                          cropRegion,
                        ).width,
                        calculateEffectiveSourceDimensions(
                          videoPlaybackRef.current?.video?.videoWidth ||
                            DEFAULT_SOURCE_DIMENSIONS.width,
                          videoPlaybackRef.current?.video?.videoHeight ||
                            DEFAULT_SOURCE_DIMENSIONS.height,
                          cropRegion,
                        ).height,
                        gifSizePreset,
                        GIF_SIZE_PRESETS,
                        aspectRatio === "native"
                          ? getNativeAspectRatioValue(
                              videoPlaybackRef.current?.video?.videoWidth ||
                                DEFAULT_SOURCE_DIMENSIONS.width,
                              videoPlaybackRef.current?.video?.videoHeight ||
                                DEFAULT_SOURCE_DIMENSIONS.height,
                              cropRegion,
                            )
                          : getAspectRatioValue(aspectRatio),
                      )}
                      onExport={handleStartExport}
                      onExportPanelOpen={() => {
                        setSelectedZoomId(null);
                        setSelectedTrimId(null);
                        setSelectedSpeedId(null);
                      }}
                      selectedAnnotationId={selectedAnnotationId}
                      annotationRegions={annotationOnlyRegions}
                      onAnnotationContentChange={handleAnnotationContentChange}
                      onAnnotationTypeChange={handleAnnotationTypeChange}
                      onAnnotationStyleChange={handleAnnotationStyleChange}
                      onAnnotationFigureDataChange={handleAnnotationFigureDataChange}
                      onAnnotationDuplicate={handleAnnotationDuplicate}
                      onAnnotationDelete={handleAnnotationDelete}
                      selectedBlurId={selectedBlurId}
                      blurRegions={blurRegions}
                      onBlurDataChange={handleBlurDataPanelChange}
                      onBlurDataCommit={commitState}
                      onBlurDelete={handleAnnotationDelete}
                      selectedSpeedId={selectedSpeedId}
                      selectedSpeedValue={
                        selectedSpeedId
                          ? (speedRegions.find((r) => r.id === selectedSpeedId)?.speed ?? null)
                          : null
                      }
                      onSpeedChange={handleSpeedChange}
                      onSpeedDelete={handleSpeedDelete}
                      unsavedExport={unsavedExport}
                      onSaveUnsavedExport={handleSaveUnsavedExport}
                      onSaveDiagnostic={handleSaveDiagnostic}
                      showCursor={showCursor}
                      onShowCursorChange={setShowCursor}
                      cursorSize={cursorSize}
                      onCursorSizeChange={setCursorSize}
                      cursorSmoothing={cursorSmoothing}
                      onCursorSmoothingChange={setCursorSmoothing}
                      cursorMotionBlur={cursorMotionBlur}
                      onCursorMotionBlurChange={setCursorMotionBlur}
                      cursorClickBounce={cursorClickBounce}
                      onCursorClickBounceChange={setCursorClickBounce}
                      cursorClipToBounds={cursorClipToBounds}
                      onCursorClipToBoundsChange={setCursorClipToBounds}
                      cursorStyle={cursorTheme}
                      onCursorStyleChange={setCursorTheme}
                      hasCursorData={
                        cursorTelemetry.length > 0 ||
                        hasNativeCursorRecordingData(cursorRecordingData)
                      }
                      showCursorSettings={showCursorSettings}
                      noiseReductionEnabled={noiseReductionEnabled}
                      onNoiseReductionEnabledChange={setNoiseReductionEnabled}
                      noiseReductionAmount={noiseReductionAmount}
                      onNoiseReductionAmountChange={setNoiseReductionAmount}
                      noiseReductionMode={noiseReductionMode}
                      onNoiseReductionModeChange={setNoiseReductionMode}
                      onAddZoom={handleAddZoom}
                      loupeRegions={loupeRegions}
                      selectedLoupeId={selectedLoupeId}
                      onSelectLoupe={setSelectedLoupeId}
                      onAddLoupe={() => {
                        const totalMs = Math.max(1000, Math.round(duration * 1000));
                        const startMs = Math.min(Math.max(0, Math.round(currentTime * 1000)), Math.max(0, totalMs - 1000));
                        const endMs = Math.min(totalMs, startMs + 3000);
                        const id = `loupe-${Date.now()}`;
                        const next: LoupeRegion = {
                          id,
                          startMs,
                          endMs,
                          cx: 0.5,
                          cy: 0.5,
                          sizePercent: 22,
                          magnification: 2,
                          shape: "circle",
                        };
                        setLoupeRegions((prev) => [...prev, next]);
                        setSelectedLoupeId(id);
                      }}
                      onUpdateLoupe={(id, patch) => {
                        setLoupeRegions((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
                      }}
                      onDeleteLoupe={(id) => {
                        setLoupeRegions((prev) => prev.filter((l) => l.id !== id));
                        if (selectedLoupeId === id) setSelectedLoupeId(null);
                      }}
                      soundtrack={soundtrack}
                      onSoundtrackChange={setSoundtrack}
                      onGenerateCaptions={() => setShowAutoCaptionsDialog(true)}
                      isGeneratingCaptions={isAutoCaptioning}
                      onRemoveSilence={handleRemoveSilence}
                      isRemovingSilence={isRemovingSilence}
                      onAddCaption={handleAddCaption}
                      durationMs={Math.round(duration * 1000)}
                      onCutTranscriptSelection={(cuts) => {
                        if (cuts.length === 0) return;
                        const totalMs = Math.round(duration * 1000);
                        const added = cuts.map((cut) => ({
                          id: `trim-${nextTrimIdRef.current++}`,
                          startMs: cut.startMs,
                          endMs: cut.endMs,
                        }));
                        pushState((prev) => ({
                          trimRegions: normalizeTrimRegions([...prev.trimRegions, ...added], totalMs),
                        }));
                        toast.success(`Added ${added.length} non-destructive trim cut${added.length === 1 ? "" : "s"} from transcript.`);
                      }}
                      onExportCaptions={async () => {
                        try {
                        const captions = annotationRegions.filter(region => region.type === "text")
                          .map(region => ({ startSec: region.startMs / 1000, endSec: region.endMs / 1000, text: region.textContent || region.content }));
                        const text = captionsToSrt(retimeCaptions(captions, duration * 1000, trimRegions, speedRegions));
                        if (!text) { toast.info("No captions remain in the exported timeline."); return; }
                        const nativeApi = window.electronAPI || window.foomNative;
                        if (nativeApi?.pickExportSavePath && nativeApi?.writeExportToPath) {
                          const destination = await nativeApi.pickExportSavePath("foOm-captions.srt");
                          if (destination.canceled) return;
                          if (!destination.success || !destination.path) throw new Error("Could not select a captions destination.");
                          const result = await nativeApi.writeExportToPath(new TextEncoder().encode(text).buffer, destination.path);
                          if (!result.success) throw new Error("Could not save captions. Check free disk space and destination access.");
                          toast.success("Captions saved.");
                        } else {
                          const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = "foOm-captions.srt";
                          a.click();
                          URL.revokeObjectURL(url);
                          toast.success("Captions exported.");
                        }
                        } catch (error) { toast.error(String(error)); }
                      }}
                      onAddBlur={handleAddBlur}
                      onSelectZoom={handleSelectZoom}
                      onSelectTrim={handleSelectTrim}
                      onSelectSpeed={handleSelectSpeed}
                      onSelectAnnotation={handleSelectAnnotation}
                      onSelectBlur={handleSelectBlur}
                    />
                  </div>
                </Panel>
                  </>
                )}
              </PanelGroup>
            </Panel>
            <PanelResizeHandle className="editor-resize-handle h-1 cursor-row-resize" />
            <Panel defaultSize="26%" minSize="16%" maxSize="50%">
              <div className="editor-timeline-panel h-full overflow-hidden flex flex-col">
                <TimelineEditor
                  videoDuration={duration}
                  currentTime={currentTime}
                  onSeek={handleSeek}
                  zoomRegions={zoomRegions}
                  onZoomAdded={handleZoomAdded}
                  autoZoomEnabled={autoZoomEnabled}
                  onToggleAutoZoom={handleToggleAutoZoom}
                  autoFocusAll={autoFocusAll}
                  onToggleAutoFocusAll={handleToggleAutoFocusAll}
                  onZoomSpanChange={handleZoomSpanChange}
                  onZoomDelete={handleZoomDelete}
                  selectedZoomId={selectedZoomId}
                  onSelectZoom={handleSelectZoom}
                  trimRegions={trimRegions}
                  onTrimAdded={handleTrimAdded}
                  onTrimSpanChange={handleTrimSpanChange}
                  onTrimDelete={handleTrimDelete}
                  selectedTrimId={selectedTrimId}
                  onSelectTrim={handleSelectTrim}
                  onRemoveSilence={() => void handleRemoveSilence({ action: "trim" })}
                  isRemovingSilence={isRemovingSilence}
                  speedRegions={speedRegions}
                  onSpeedAdded={handleSpeedAdded}
                  onSpeedSpanChange={handleSpeedSpanChange}
                  onSpeedDelete={handleSpeedDelete}
                  selectedSpeedId={selectedSpeedId}
                  onSelectSpeed={handleSelectSpeed}
                  annotationRegions={annotationOnlyRegions}
                  onAnnotationAdded={handleAnnotationAdded}
                  onAnnotationSpanChange={handleAnnotationSpanChange}
                  onAnnotationDelete={handleAnnotationDelete}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={handleSelectAnnotation}
                  blurRegions={blurRegions}
                  onBlurAdded={handleBlurAdded}
                  onBlurSpanChange={handleAnnotationSpanChange}
                  onBlurDelete={handleAnnotationDelete}
                  selectedBlurId={selectedBlurId}
                  onSelectBlur={handleSelectBlur}
                  loupeRegions={loupeRegions}
                  selectedLoupeId={selectedLoupeId}
                  onSelectLoupe={setSelectedLoupeId}
                  onLoupeSpanChange={(id, span) => {
                    setLoupeRegions((prev) =>
                      prev.map((l) =>
                        l.id === id
                          ? { ...l, startMs: Math.round(span.start), endMs: Math.round(span.end) }
                          : l,
                      ),
                    );
                  }}
                  aspectRatio={aspectRatio}
                  onAspectRatioChange={(ar) =>
                    pushState({
                      aspectRatio: ar,
                      webcamLayoutPreset:
                        (isPortraitAspectRatio(ar) && webcamLayoutPreset === "dual-frame") ||
                        (!isPortraitAspectRatio(ar) && webcamLayoutPreset === "vertical-stack")
                          ? "picture-in-picture"
                          : webcamLayoutPreset,
                    })
                  }
                  videoUrl={resolvedVideoPath || undefined}
                  hasVideoSource={Boolean(videoPath)}
                  showTrimWaveform={showTrimWaveform}
                  onToggleTrimWaveform={(v) => pushState({ showTrimWaveform: v })}
                  rippleEdit={rippleEdit}
                  onRippleEditChange={setRippleEdit}
                  captionsLabel={t("autoCaptions.button")}
                  isGeneratingCaptions={isAutoCaptioning}
                  onGenerateCaptions={() => {
                    if (!videoPath) {
                      toast.error(t("errors.noVideoLoaded"));
                      return;
                    }
                    if (isAutoCaptioningRef.current) {
                      toast.error(t("autoCaptions.busy"));
                      return;
                    }
                    setShowAutoCaptionsDialog(true);
                  }}
                />
              </div>
            </Panel>
          </PanelGroup>
        </div>
      )}

      <SoundtrackPreview video={videoPlaybackRef.current?.video ?? null} track={soundtrack} />
      {isAutoCaptioning && <Button className="fixed bottom-5 left-5 z-50" variant="secondary" onClick={() => captionAbortRef.current?.abort()}>Cancel captions</Button>}
      <NoiseReductionPreview video={videoPlaybackRef.current?.video ?? null} enabled={noiseReductionEnabled} amount={noiseReductionAmount} mode={noiseReductionMode} />
      <ExportDialog
        isOpen={showExportDialog}
        onClose={() => setShowExportDialog(false)}
        progress={exportProgress}
        isExporting={isExporting}
        isPreparingExport={isPreparingExport}
        error={exportError}
        onCancel={handleCancelExport}
        exportFormat={exportFormat}
        onExportFormatChange={setExportFormat}
        exportQuality={exportQuality}
        onExportQualityChange={setExportQuality}
        onStartExport={handleStartExport}
        exportedFilePath={exportedFilePath || undefined}
        exportedBlob={lastExportedBlob}
        onShowInFolder={
          exportedFilePath ? () => void handleShowExportedFile(exportedFilePath) : undefined
        }
      />

      <UnsavedChangesDialog
        isOpen={showCloseConfirmDialog}
        onSaveAndClose={handleCloseConfirmSave}
        onDiscardAndClose={handleCloseConfirmDiscard}
        onCancel={handleCloseConfirmCancel}
      />

      <UnsavedChangesDialog
        isOpen={confirmDialogVariant !== null}
        variant={confirmDialogVariant ?? "newProject"}
        onSaveAndClose={
          confirmDialogVariant === "loadProject"
            ? handleLoadProjectConfirmSave
            : handleNewProjectConfirmSave
        }
        onDiscardAndClose={
          confirmDialogVariant === "loadProject"
            ? handleLoadProjectConfirmDiscard
            : handleNewProjectConfirmDiscard
        }
        onCancel={() => setConfirmDialogVariant(null)}
      />
    </div>
  );
}
