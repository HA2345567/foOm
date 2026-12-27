export interface CameraFaceSample { timeMs: number; cx: number; cy: number }

export function cameraFaceFocus(samples: readonly CameraFaceSample[] | undefined, timeMs: number) {
  if (!samples?.length) return { cx: .5, cy: .5 };
  let low = 0, high = samples.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (samples[mid].timeMs < timeMs) low = mid + 1; else high = mid;
  }
  const b = samples[low], a = samples[Math.max(0, low - 1)];
  const t = a === b ? 1 : Math.max(0, Math.min(1, (timeMs - a.timeMs) / Math.max(1, b.timeMs - a.timeMs)));
  return { cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t };
}

export function cameraFaceCrop(width: number, height: number, targetWidth: number, targetHeight: number,
  samples: readonly CameraFaceSample[] | undefined, timeMs: number) {
  if (width <= 0 || height <= 0 || targetWidth <= 0 || targetHeight <= 0) return { x: 0, y: 0, width, height };
  const focus = cameraFaceFocus(samples, timeMs);
  const aspect = targetWidth / Math.max(1, targetHeight);
  const cropWidth = Math.min(width, height * aspect), cropHeight = Math.min(height, width / aspect);
  return { x: Math.max(0, Math.min(width - cropWidth, focus.cx * width - cropWidth / 2)),
    y: Math.max(0, Math.min(height - cropHeight, focus.cy * height - cropHeight / 2)), width: cropWidth, height: cropHeight };
}

export async function analyzeCameraFaces(url: string, signal?: AbortSignal, durationHint?: number): Promise<CameraFaceSample[]> {
  const worker = new Worker(new URL('camera-face-worker.js', document.baseURI));
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous'; video.muted = true; video.preload = 'auto';
  const canvas = document.createElement('canvas');
  const waitFor = (event: string, action: () => void) => new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('Camera analysis timed out.')), 20000);
    const done = () => finish();
    const failed = () => finish(new Error('Could not decode the camera recording.'));
    const aborted = () => finish(new DOMException('Camera analysis cancelled', 'AbortError'));
    const finish = (error?: Error) => {
      clearTimeout(timer); video.removeEventListener(event, done); video.removeEventListener('error', failed);
      signal?.removeEventListener('abort', aborted); error ? reject(error) : resolve();
    };
    video.addEventListener(event, done, { once: true }); video.addEventListener('error', failed, { once: true });
    signal?.addEventListener('abort', aborted, { once: true });
    if (signal?.aborted) aborted(); else action();
  });
  try {
    await waitFor('loadeddata', () => { video.src = url; video.load(); });
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : durationHint;
    if (!duration || !Number.isFinite(duration) || duration <= 0) throw new Error('Camera duration is unavailable.');
    canvas.width = 320; canvas.height = Math.max(1, Math.round(320 * video.videoHeight / video.videoWidth));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Camera analysis canvas is unavailable.');
    const samples: CameraFaceSample[] = [];
    let previous = { cx: .5, cy: .5 };
    let detectedFaces = 0;
    for (let time = 0; time < duration; time += .25) {
      if (signal?.aborted) throw new DOMException('Camera analysis cancelled', 'AbortError');
      if (Math.abs(video.currentTime - time) > .001) await waitFor('seeked', () => { video.currentTime = time; });
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const bitmap = await createImageBitmap(canvas);
      const focus = await new Promise<{ cx: number; cy: number } | null>((resolve, reject) => {
        const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); };
        const abort = () => { cleanup(); reject(new DOMException('Camera analysis cancelled', 'AbortError')); };
        const timer = setTimeout(() => { cleanup(); reject(new Error('Face detection timed out.')); }, 30000);
        signal?.addEventListener('abort', abort, { once: true });
        worker.onmessage = event => { cleanup(); event.data.error ? reject(new Error(event.data.error)) : resolve(event.data.focus); };
        worker.onerror = event => { cleanup(); reject(new Error(event.message || 'Face detection failed.')); };
        if (signal?.aborted) { bitmap.close(); abort(); return; }
        worker.postMessage({ bitmap }, [bitmap]);
      });
      if (focus) {
        detectedFaces++;
        const step = samples.length ? .035 : 1;
        const move = (from: number, to: number) => Math.abs(to - from) < .025 ? from : from + Math.max(-step, Math.min(step, to - from));
        previous = { cx: move(previous.cx, focus.cx), cy: move(previous.cy, focus.cy) };
      }
      samples.push({ timeMs: Math.round(time * 1000), ...previous });
    }
    if (!detectedFaces) throw new Error('No face found in this camera recording.');
    return samples;
  } finally { worker.terminate(); video.removeAttribute('src'); video.load(); }
}
