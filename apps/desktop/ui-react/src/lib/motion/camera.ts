import { CAMERA_TUNING } from "./config";

export interface CameraTarget { timeMs: number; cx: number; cy: number; scale: number }
export interface CameraPose { cx: number; cy: number; scale: number }
export interface CameraConfig { timestepMs: number; frequencyHz: number; maxScale: number }

/** Replays a fixed-step critically damped camera, independent of caller frame rate and seek history. */
export function cameraAt(targets: readonly CameraTarget[], timeMs: number, config: CameraConfig): CameraPose {
  if (!Number.isFinite(timeMs) || timeMs <= 0 || targets.length === 0) return { cx: 0.5, cy: 0.5, scale: 1 };
  if (!(config.timestepMs > 0 && config.frequencyHz > 0 && config.maxScale >= 1)) throw new Error("Invalid camera configuration");
  const ordered = [...targets].filter(t => [t.timeMs, t.cx, t.cy, t.scale].every(Number.isFinite)).sort((a, b) => a.timeMs - b.timeMs);
  let cx = 0.5, cy = 0.5, logScale = 0, vx = 0, vy = 0, vs = 0, index = 0;
  const omega = 2 * Math.PI * config.frequencyHz;
  const advance = (position: number, velocity: number, target: number, dt: number): [number, number] => {
    const displacement = position - target;
    const c = velocity + omega * displacement;
    const decay = Math.exp(-omega * dt);
    return [target + (displacement + c * dt) * decay, (velocity - omega * c * dt) * decay];
  };
  for (let elapsed = 0; elapsed < timeMs;) {
    while (index + 1 < ordered.length && ordered[index + 1].timeMs <= elapsed) index++;
    const target = ordered[index]?.timeMs <= elapsed ? ordered[index] : { cx: 0.5, cy: 0.5, scale: 1 };
    const nextEvent = ordered[index]?.timeMs > elapsed ? ordered[index].timeMs : ordered[index + 1]?.timeMs ?? Infinity;
    const nextGrid = (Math.floor((elapsed + 1e-7) / config.timestepMs) + 1) * config.timestepMs;
    const next = Math.min(timeMs, nextGrid, nextEvent);
    const dt = (next - elapsed) / 1000;
    [cx, vx] = advance(cx, vx, Math.max(0, Math.min(1, target.cx)), dt);
    [cy, vy] = advance(cy, vy, Math.max(0, Math.min(1, target.cy)), dt);
    [logScale, vs] = advance(logScale, vs, Math.log(Math.max(1, Math.min(config.maxScale, target.scale))), dt);
    elapsed = next;
  }
  const scale = Math.max(1, Math.min(config.maxScale, Math.exp(logScale)));
  const half = 0.5 / scale;
  return { cx: Math.max(half, Math.min(1 - half, cx)), cy: Math.max(half, Math.min(1 - half, cy)), scale };
}

type Region = {
  startMs: number; endMs: number; focus: { cx: number; cy: number };
  customScale?: number; motionReason?: string; followCursor?: boolean;
  motionPans?: readonly { offsetMs: number; cx: number; cy: number }[];
};
const cache = new WeakMap<readonly Region[], ReturnType<typeof compileCamera>>();
const fullFrame: CameraPose = { cx: 0.5, cy: 0.5, scale: 1 };

function compileCamera(regions: readonly Region[]) {
  const tuning = CAMERA_TUNING;
  const ordered = regions.filter(region => region.motionReason && !region.followCursor).sort((a, b) => a.startMs - b.startMs);
  const origin = Math.floor((ordered[0]?.startMs ?? 0) / tuning.timestepMs);
  const ticks: CameraPose[] = [fullFrame];
  const step = tuning.timestepMs / 1000;
  const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
  const advance = (value: number, velocity: number, target: number, speed: number, acceleration: number, frequencyHz: number) => {
    const omega = 2 * Math.PI * frequencyHz;
    const distance = target - value;
    const springVelocity = velocity + (omega * omega * distance - 2 * omega * velocity) * step;
    // Reserve enough distance to brake when the spring is acceleration-limited.
    const stoppingTerm = acceleration * step;
    // Solve distance = v*dt + v²/(2a). Subtracting a*dt from
    // sqrt(2a*distance) leaves a finite dead band and strands the camera
    // slightly zoomed; this stable form remains positive down to zero.
    const brakingSpeed = 2 * acceleration * Math.abs(distance) /
      (Math.sqrt(stoppingTerm * stoppingTerm + 2 * acceleration * Math.abs(distance)) + stoppingTerm);
    const desiredVelocity = clamp(springVelocity, Math.min(speed, brakingSpeed));
    const nextVelocity = clamp(velocity + clamp(desiredVelocity - velocity, acceleration * step), speed);
    return [value + nextVelocity * step, nextVelocity] as const;
  };
  let x = 0.5, y = 0.5, logScale = 0, vx = 0, vy = 0, vs = 0, index = 0;
  let panIndex = -1;
  const endMs = ordered.reduce((end, region) => Math.max(end, region.endMs), 0) + tuning.springRunwayMs * 4;

  return (timeMs: number): CameraPose | null => {
    if (!ordered.length || !Number.isFinite(timeMs)) return null;
    if (timeMs < ordered[0].startMs || timeMs > endMs) return fullFrame;
    const fractionalTick = timeMs / tuning.timestepMs - origin;
    const tick = Math.floor(fractionalTick);
    while (ticks.length <= tick + 1) {
      const time = (origin + ticks.length - 1) * tuning.timestepMs;
      while (index + 1 < ordered.length && ordered[index + 1].startMs <= time) {
        index++;
        panIndex = -1;
      }
      const region = ordered[index];
      const active = time >= region.startMs && time < region.endMs;
      const pans = region.motionPans ?? [];
      while (panIndex + 1 < pans.length && region.startMs + pans[panIndex + 1].offsetMs <= time) panIndex++;
      const focus = pans[panIndex] ?? region.focus;
      const targetScale = active ? Math.min(tuning.maxScale, Math.max(1, region.customScale ?? 1)) : 1;
      // Aim at the actual target. Clamp the resulting viewport against the
      // current scale so a target on a source edge remains reachable as we zoom.
      const targetX = active ? Math.max(0, Math.min(1, focus.cx)) : 0.5;
      const targetY = active ? Math.max(0, Math.min(1, focus.cy)) : 0.5;
      const targetLogScale = Math.log(targetScale);
      const zoomingOut = targetLogScale < logScale;
      const frequencyHz = zoomingOut ? tuning.zoomOutFrequencyHz : tuning.frequencyHz;
      [x, vx] = advance(x, vx, targetX, tuning.maxCenterSpeed, tuning.maxCenterAcceleration, frequencyHz);
      [y, vy] = advance(y, vy, targetY, tuning.maxCenterSpeed, tuning.maxCenterAcceleration, frequencyHz);
      [logScale, vs] = advance(
        logScale,
        vs,
        targetLogScale,
        zoomingOut ? tuning.maxZoomOutLogSpeed : tuning.maxLogSpeed,
        zoomingOut ? tuning.maxZoomOutLogAcceleration : tuning.maxLogAcceleration,
        frequencyHz,
      );
      const scale = Math.max(1, Math.min(tuning.maxScale, Math.exp(logScale)));
      const half = 0.5 / scale;
      ticks.push({ cx: Math.max(half, Math.min(1 - half, x)), cy: Math.max(half, Math.min(1 - half, y)), scale });
    }
    const a = ticks[tick];
    const b = ticks[tick + 1];
    const fraction = fractionalTick - tick;
    const scale = Math.exp(Math.log(a.scale) * (1 - fraction) + Math.log(b.scale) * fraction);
    const half = 0.5 / scale;
    return {
      cx: Math.max(half, Math.min(1 - half, a.cx + (b.cx - a.cx) * fraction)),
      cy: Math.max(half, Math.min(1 - half, a.cy + (b.cy - a.cy) * fraction)),
      scale,
    };
  };
}

/** Shared camera sampling for preview, scrubbing and export. Legacy regions retain their existing animation. */
export function samplePlannedCamera(regions: readonly Region[], timeMs: number, activeRegion?: Region | null) {
  if (activeRegion && (!activeRegion.motionReason || activeRegion.followCursor)) return null;
  let sample = cache.get(regions);
  if (!sample) {
    sample = compileCamera(regions);
    cache.set(regions, sample);
  }
  return sample(timeMs);
}
