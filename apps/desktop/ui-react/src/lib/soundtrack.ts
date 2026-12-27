export interface Soundtrack {
  path: string;
  name: string;
  volume: number;
  fadeInMs?: number;
  fadeOutMs?: number;
  duckingEnabled?: boolean;
}

export function normalizeSoundtrack(input: unknown): Soundtrack | null {
  if (!input || typeof input !== "object") return null;
  const track = input as Partial<Soundtrack>;
  if (typeof track.path !== "string" || !/^(?:[A-Za-z]:[\\/]|\/(?!\/)|indexeddb:\/\/)/.test(track.path)) return null;
  const fadeInMs = typeof track.fadeInMs === "number" && Number.isFinite(track.fadeInMs) ? Math.max(0, Math.round(track.fadeInMs)) : 0;
  const fadeOutMs = typeof track.fadeOutMs === "number" && Number.isFinite(track.fadeOutMs) ? Math.max(0, Math.round(track.fadeOutMs)) : 0;
  return {
    path: track.path,
    name: typeof track.name === "string" && track.name ? track.name : track.path.split(/[\\/]/).pop() || "Audio",
    volume: typeof track.volume === "number" && Number.isFinite(track.volume) ? Math.max(0, Math.min(1, track.volume)) : 0.5,
    ...(fadeInMs > 0 ? { fadeInMs } : {}),
    ...(fadeOutMs > 0 ? { fadeOutMs } : {}),
  };
}

/** Compute effective soundtrack gain at `currentTimeMs` with fade-in/out envelopes and speech ducking. */
export function computeSoundtrackGain({
  volume,
  fadeInMs = 0,
  fadeOutMs = 0,
  currentTimeMs,
  durationMs,
  speechRanges = [],
  duckingAmount = 0.65,
}: {
  volume: number;
  fadeInMs?: number;
  fadeOutMs?: number;
  currentTimeMs: number;
  durationMs: number;
  speechRanges?: Array<{ startMs: number; endMs: number }>;
  duckingAmount?: number;
}): number {
  const baseVolume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.5;
  if (baseVolume === 0) return 0;
  const safeTime = Number.isFinite(currentTimeMs) ? Math.max(0, currentTimeMs) : 0;
  const safeDuration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
  let multiplier = 1;
  if (fadeInMs > 0 && safeTime < fadeInMs) {
    multiplier = Math.min(multiplier, safeTime / fadeInMs);
  }
  if (fadeOutMs > 0 && safeDuration > 0 && safeTime > safeDuration - fadeOutMs) {
    multiplier = Math.min(multiplier, Math.max(0, (safeDuration - safeTime) / fadeOutMs));
  }
  if (speechRanges.length > 0 && duckingAmount > 0) {
    const rampMs = 150;
    const minDuck = Math.max(0, 1 - Math.min(1, duckingAmount));
    let duckMultiplier = 1;
    for (const range of speechRanges) {
      if (safeTime >= range.startMs && safeTime <= range.endMs) {
        duckMultiplier = minDuck;
        break;
      }
      if (safeTime >= range.startMs - rampMs && safeTime < range.startMs) {
        const t = (safeTime - (range.startMs - rampMs)) / rampMs;
        duckMultiplier = Math.min(duckMultiplier, 1 - (1 - minDuck) * t);
      } else if (safeTime > range.endMs && safeTime <= range.endMs + rampMs) {
        const t = (safeTime - range.endMs) / rampMs;
        duckMultiplier = Math.min(duckMultiplier, minDuck + (1 - minDuck) * t);
      }
    }
    multiplier *= duckMultiplier;
  }
  return baseVolume * Math.max(0, Math.min(1, multiplier));
}

/** Follow the source timeline so a seek, trim or speed change also affects imported audio. */
export function followSoundtrack(clock: HTMLMediaElement, track: HTMLAudioElement, onError: (error: Error) => void) {
  let disposed = false;
  const sync = () => {
    if (track.readyState < 1) return;
    // Imported music repeats for the full source timeline. Deriving the loop
    // position from the source clock keeps preview and speed/trim export aligned.
    const position = Number.isFinite(track.duration) && track.duration > 0
      ? clock.currentTime % track.duration
      : 0;
    if (Number.isFinite(position) && Math.abs(track.currentTime - position) > 0.12) track.currentTime = position;
    track.playbackRate = clock.playbackRate;
    track.muted = clock.muted;
    if (clock.paused || clock.ended || clock.seeking) {
      track.pause();
    } else if (track.paused) {
      void track.play().catch(error => { if (!disposed && error.name !== "AbortError") onError(error); });
    }
  };
  const events = ["playing", "pause", "ended", "seeking", "seeked", "timeupdate", "ratechange", "volumechange"];
  events.forEach(event => clock.addEventListener(event, sync));
  track.loop = true;
  track.addEventListener("loadedmetadata", sync);
  sync();
  return () => {
    disposed = true;
    events.forEach(event => clock.removeEventListener(event, sync));
    track.removeEventListener("loadedmetadata", sync);
    track.pause();
  };
}

/** A local blob URL keeps Web Audio readable across WebView asset origins. Caller revokes it. */
export async function loadSoundtrack(track: Soundtrack): Promise<string> {
  const result = await window.electronAPI.readBinaryFile(track.path);
  if (!result.success || !result.data) throw new Error("Could not read the imported audio. Locate the file and import it again.");
  return URL.createObjectURL(new Blob([result.data]));
}
