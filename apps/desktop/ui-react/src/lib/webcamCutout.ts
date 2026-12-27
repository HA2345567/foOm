import type { ImageSegmenter, MPMask } from "@mediapipe/tasks-vision";

export async function createWebcamCutoutSegmenter(): Promise<ImageSegmenter> {
  const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
  const wasmFileset = await FilesetResolver.forVisionTasks(
    new URL("mediapipe/wasm/", document.baseURI).toString(),
  );
  return ImageSegmenter.createFromOptions(wasmFileset, {
    baseOptions: {
      modelAssetPath: new URL(
        "models/selfie_segmenter_landscape.tflite",
        document.baseURI,
      ).toString(),
    },
    runningMode: "VIDEO",
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
}

export function copyForegroundMask(mask: MPMask): ImageData {
  const values = mask.getAsFloat32Array();
  const pixels = new Uint8ClampedArray(mask.width * mask.height * 4);
  for (let index = 0; index < values.length; index += 1) {
    const alpha = Math.round(Math.min(1, Math.max(0, values[index])) * 255);
    const pixel = index * 4;
    pixels[pixel] = 255;
    pixels[pixel + 1] = 255;
    pixels[pixel + 2] = 255;
    pixels[pixel + 3] = alpha;
  }
  return new ImageData(pixels, mask.width, mask.height);
}

export function applyForegroundMask(
  frameCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement,
  frame: CanvasImageSource,
  mask: ImageData,
): void {
  const source = frame as CanvasImageSource & {
    displayWidth?: number;
    displayHeight?: number;
    codedWidth?: number;
    codedHeight?: number;
    videoWidth?: number;
    videoHeight?: number;
    naturalWidth?: number;
    naturalHeight?: number;
  };
  const width =
    source.displayWidth ||
    source.videoWidth ||
    source.naturalWidth ||
    source.codedWidth ||
    mask.width;
  const height =
    source.displayHeight ||
    source.videoHeight ||
    source.naturalHeight ||
    source.codedHeight ||
    mask.height;
  if (frameCanvas.width !== width || frameCanvas.height !== height) {
    frameCanvas.width = width;
    frameCanvas.height = height;
  }
  if (maskCanvas.width !== mask.width || maskCanvas.height !== mask.height) {
    maskCanvas.width = mask.width;
    maskCanvas.height = mask.height;
  }
  const frameContext = frameCanvas.getContext("2d", { alpha: true });
  const maskContext = maskCanvas.getContext("2d", { alpha: true });
  if (!frameContext || !maskContext) throw new Error("Camera cutout canvas is unavailable.");
  frameContext.clearRect(0, 0, width, height);
  frameContext.drawImage(frame, 0, 0, width, height);
  maskContext.putImageData(mask, 0, 0);
  frameContext.save();
  frameContext.globalCompositeOperation = "destination-in";
  frameContext.filter = "blur(0.7px)";
  frameContext.drawImage(maskCanvas, 0, 0, width, height);
  frameContext.restore();
}

/**
 * Composites a sharp foreground person over a softly blurred copy of the same
 * webcam frame (Portrait Mode / bokeh blur), reusing the MediaPipe foreground mask.
 */
export function applyBackgroundBlur(
  frameCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement,
  frame: CanvasImageSource,
  mask: ImageData,
  blurPx: number,
): void {
  const safeBlur = Math.max(0, Math.min(32, blurPx));
  if (safeBlur < 0.5) {
    applyForegroundMask(frameCanvas, maskCanvas, frame, mask);
    return;
  }
  const source = frame as CanvasImageSource & {
    displayWidth?: number;
    displayHeight?: number;
    codedWidth?: number;
    codedHeight?: number;
    videoWidth?: number;
    videoHeight?: number;
    naturalWidth?: number;
    naturalHeight?: number;
  };
  const width =
    source.displayWidth ||
    source.videoWidth ||
    source.naturalWidth ||
    source.codedWidth ||
    mask.width;
  const height =
    source.displayHeight ||
    source.videoHeight ||
    source.naturalHeight ||
    source.codedHeight ||
    mask.height;

  // Build sharp foreground cutout first.
  applyForegroundMask(frameCanvas, maskCanvas, frame, mask);
  const frameContext = frameCanvas.getContext("2d", { alpha: true });
  if (!frameContext) throw new Error("Camera cutout canvas is unavailable.");

  // Draw blurred full frame BEHIND the sharp foreground person.
  frameContext.save();
  frameContext.globalCompositeOperation = "destination-over";
  frameContext.filter = `blur(${safeBlur.toFixed(1)}px)`;
  frameContext.drawImage(frame, 0, 0, width, height);
  frameContext.restore();
}
