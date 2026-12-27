import type { LoupeRegion } from "@/components/vedio-editor/types";

export function getActiveLoupeRegions(loupes: LoupeRegion[] = [], timeMs: number): LoupeRegion[] {
  if (!Array.isArray(loupes) || loupes.length === 0) return [];
  return loupes.filter(
    (l) =>
      Number.isFinite(l.startMs) &&
      Number.isFinite(l.endMs) &&
      timeMs >= l.startMs &&
      timeMs < l.endMs,
  );
}

export function computeLoupeGeometry(
  loupe: LoupeRegion,
  canvasWidth: number,
  canvasHeight: number,
) {
  const minDim = Math.max(1, Math.min(canvasWidth, canvasHeight));
  const sizePercent = Number.isFinite(loupe.sizePercent)
    ? Math.max(8, Math.min(45, loupe.sizePercent))
    : 22;
  const magnification = Number.isFinite(loupe.magnification)
    ? Math.max(1.2, Math.min(4.0, loupe.magnification))
    : 2.0;
  const diameter = (sizePercent / 100) * minDim;
  const radius = diameter / 2;
  const cx = Number.isFinite(loupe.cx) ? Math.max(0, Math.min(1, loupe.cx)) : 0.5;
  const cy = Number.isFinite(loupe.cy) ? Math.max(0, Math.min(1, loupe.cy)) : 0.5;
  const centerX = cx * canvasWidth;
  const centerY = cy * canvasHeight;

  const sourceSize = diameter / magnification;
  const sourceHalf = sourceSize / 2;
  const sourceX = Math.max(0, Math.min(canvasWidth - sourceSize, centerX - sourceHalf));
  const sourceY = Math.max(0, Math.min(canvasHeight - sourceSize, centerY - sourceHalf));

  return {
    centerX,
    centerY,
    diameter,
    radius,
    magnification,
    sourceX,
    sourceY,
    sourceSize,
  };
}

export function renderLoupeRegions(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  loupes: LoupeRegion[],
  timeMs: number,
): void {
  const active = getActiveLoupeRegions(loupes, timeMs);
  if (active.length === 0 || sourceCanvas.width <= 0 || sourceCanvas.height <= 0) return;

  for (const loupe of active) {
    const geom = computeLoupeGeometry(loupe, sourceCanvas.width, sourceCanvas.height);
    const left = geom.centerX - geom.radius;
    const top = geom.centerY - geom.radius;

    ctx.save();
    // Outer drop shadow
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = Math.max(8, geom.diameter * 0.08);
    ctx.shadowOffsetY = Math.max(2, geom.diameter * 0.025);

    ctx.beginPath();
    if (loupe.shape === "rounded") {
      const cornerRadius = Math.max(8, geom.diameter * 0.18);
      ctx.roundRect(left, top, geom.diameter, geom.diameter, cornerRadius);
    } else {
      ctx.arc(geom.centerX, geom.centerY, geom.radius, 0, Math.PI * 2);
    }
    ctx.fillStyle = "rgba(15, 15, 18, 0.9)";
    ctx.fill();

    // Clip to lens shape and draw magnified region
    ctx.shadowColor = "transparent";
    ctx.clip();
    ctx.drawImage(
      sourceCanvas,
      geom.sourceX,
      geom.sourceY,
      geom.sourceSize,
      geom.sourceSize,
      left,
      top,
      geom.diameter,
      geom.diameter,
    );

    // Subtle glass specular highlight
    const gradient = ctx.createLinearGradient(left, top, left, top + geom.diameter * 0.45);
    gradient.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(left, top, geom.diameter, geom.diameter * 0.45);
    ctx.restore();

    // Glass rim stroke
    ctx.save();
    ctx.beginPath();
    if (loupe.shape === "rounded") {
      const cornerRadius = Math.max(8, geom.diameter * 0.18);
      ctx.roundRect(left, top, geom.diameter, geom.diameter, cornerRadius);
    } else {
      ctx.arc(geom.centerX, geom.centerY, geom.radius, 0, Math.PI * 2);
    }
    ctx.lineWidth = Math.max(1.5, geom.diameter * 0.015);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.stroke();
    ctx.restore();
  }
}
