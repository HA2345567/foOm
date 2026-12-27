import { isPanelWebcamLayout } from "@/lib/compositeLayout";
import {
	layoutWithPadding,
	resolveCameraLayoutWithPadding,
	type PaddingEdges,
} from "@/lib/canvasPadding";
import { Application, Graphics, Sprite } from "pixi.js";
import {
	type RenderRect,
	type Size,
	type StyledRenderRect,
	type WebcamLayoutPreset,
	type WebcamSizePreset,
} from "@/lib/compositeLayout";
import type { CameraLayoutRegion, CropRegion, WebcamMaskShape } from "../types";

interface LayoutParams {
	container: HTMLDivElement;
	app: Application;
	videoSprite: Sprite;
	maskGraphics: Graphics;
	videoElement: HTMLVideoElement;
	cropRegion?: CropRegion;
	lockedVideoDimensions?: { width: number; height: number } | null;
	borderRadius?: number;
	padding?: number;
	paddingEdges?: PaddingEdges;
	webcamDimensions?: Size | null;
	webcamLayoutPreset?: WebcamLayoutPreset;
	webcamSizePreset?: WebcamSizePreset;
	webcamPosition?: { cx: number; cy: number } | null;
	webcamMaskShape?: WebcamMaskShape;
	cameraLayoutRegions?: readonly CameraLayoutRegion[];
	timeMs?: number;
}

interface LayoutResult {
	stageSize: { width: number; height: number };
	videoSize: { width: number; height: number };
	baseScale: number;
	baseOffset: { x: number; y: number };
	maskRect: RenderRect;
	maskBorderRadius: number;
	webcamRect: StyledRenderRect | null;
	screenVisible: boolean;
	webcamCutout: boolean;
	activeLayoutPreset?: WebcamLayoutPreset;
	cropBounds: { startX: number; endX: number; startY: number; endY: number };
}

export function layoutVideoContent(params: LayoutParams): LayoutResult | null {
	const {
		container,
		app,
		videoSprite,
		maskGraphics,
		videoElement,
		cropRegion,
		lockedVideoDimensions,
		borderRadius = 0,
		padding = 0,
		webcamDimensions,
		webcamLayoutPreset,
		webcamSizePreset,
		webcamPosition,
		webcamMaskShape,
	} = params;

	const videoWidth = lockedVideoDimensions?.width || videoElement.videoWidth;
	const videoHeight = lockedVideoDimensions?.height || videoElement.videoHeight;

	if (!videoWidth || !videoHeight) {
		return null;
	}

	const width = container.clientWidth;
	const height = container.clientHeight;

	if (!width || !height) {
		return null;
	}

	app.renderer.resize(width, height);
	app.canvas.style.width = "100%";
	app.canvas.style.height = "100%";

	const crop = cropRegion || { x: 0, y: 0, width: 1, height: 1 };

	const croppedVideoWidth = videoWidth * crop.width;
	const croppedVideoHeight = videoHeight * crop.height;

	const cropStartX = crop.x * videoWidth;
	const cropStartY = crop.y * videoHeight;
	const cropEndX = cropStartX + croppedVideoWidth;
	const cropEndY = cropStartY + croppedVideoHeight;

	const resolvedLayout = params.cameraLayoutRegions?.length
		? resolveCameraLayoutWithPadding({
				regions: params.cameraLayoutRegions,
				timeMs: params.timeMs ?? 0,
				fallback: {
					layoutPreset: webcamLayoutPreset ?? "picture-in-picture",
					webcamMaskShape: webcamMaskShape ?? "rectangle",
					webcamSizePreset: webcamSizePreset ?? 17,
					webcamPosition: webcamPosition ?? null,
				},
				canvasSize: { width, height },
				screenSize: { width: croppedVideoWidth, height: croppedVideoHeight },
				webcamSize: webcamDimensions,
				padding,
				edges: params.paddingEdges,
			})
		: null;

	const compositeLayout = resolvedLayout
		? resolvedLayout.layout
		: layoutWithPadding(
				{
					canvasSize: { width, height },
					screenSize: { width: croppedVideoWidth, height: croppedVideoHeight },
					webcamSize: webcamDimensions,
					layoutPreset: webcamLayoutPreset,
					webcamSizePreset,
					webcamPosition,
					webcamMaskShape,
				},
				padding,
				params.paddingEdges,
			);
	const activeLayoutPreset = resolvedLayout?.activeConfig.layoutPreset ?? webcamLayoutPreset;

	if (!compositeLayout) {
		return null;
	}

	const screenRect = compositeLayout.screenRect;

	// Split screen fills its panel; framed presets preserve the whole screen.
	let scale: number;
	if (compositeLayout.screenCover) {
		scale = Math.max(screenRect.width / croppedVideoWidth, screenRect.height / croppedVideoHeight);
	} else {
		scale = Math.min(screenRect.width / croppedVideoWidth, screenRect.height / croppedVideoHeight);
	}

	videoSprite.scale.set(scale);

	const fullVideoDisplayWidth = videoWidth * scale;
	const fullVideoDisplayHeight = videoHeight * scale;

	// Position the video so the cropped region is centered within screenRect.
	const croppedDisplayWidth = croppedVideoWidth * scale;
	const croppedDisplayHeight = croppedVideoHeight * scale;
	const offsetX = screenRect.x + (screenRect.width - croppedDisplayWidth) / 2;
	const offsetY = screenRect.y + (screenRect.height - croppedDisplayHeight) / 2;
	const spriteX = offsetX - crop.x * fullVideoDisplayWidth;
	const spriteY = offsetY - crop.y * fullVideoDisplayHeight;

	videoSprite.position.set(spriteX, spriteY);

	// Mask clips the video to screenRect, with border radius.
	maskGraphics.clear();
	maskGraphics.roundRect(
		screenRect.x,
		screenRect.y,
		screenRect.width,
		screenRect.height,
		compositeLayout.screenCover ? 0 : borderRadius,
	);
	maskGraphics.fill({ color: 0xffffff });

	const panel = isPanelWebcamLayout(activeLayoutPreset) && compositeLayout.webcamRect;
	container.style.clipPath = panel
		? `inset(${screenRect.y}px ${width - screenRect.x - screenRect.width}px ${height - screenRect.y - screenRect.height}px ${screenRect.x}px round ${compositeLayout.screenCover ? 0 : borderRadius}px)`
		: "";

	return {
		stageSize: { width, height },
		videoSize: { width: croppedVideoWidth, height: croppedVideoHeight },
		baseScale: scale,
		baseOffset: { x: spriteX, y: spriteY },
		maskRect: compositeLayout.screenRect,
		maskBorderRadius:
			compositeLayout.screenCover ? 0 : borderRadius,
		webcamRect: compositeLayout.webcamRect,
		screenVisible: compositeLayout.screenVisible !== false,
		webcamCutout: compositeLayout.webcamCutout === true,
		activeLayoutPreset,
		cropBounds: { startX: cropStartX, endX: cropEndX, startY: cropStartY, endY: cropEndY },
	};
}
