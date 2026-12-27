import { expect, it } from 'vitest';

for (const bframes of [0, 2]) for (const scale of [1, 1.5, 3]) {
  it.runIf(import.meta.env.VITE_TEST_TIMESTAMP_REPAIR === '1')(`loads, seeks and plays timestamp-repaired H264 b${bframes} x${scale} in Chromium`, async () => {
    const video = document.createElement('video');
    video.muted = true; video.preload = 'auto';
    const waitFor = (event: string, action: () => void) => new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error(`Timed out waiting for ${event}`)), 15000);
      const done = () => finish();
      const failed = () => finish(new Error(video.error?.message ?? 'Video decode failed'));
      const finish = (error?: Error) => { clearTimeout(timer); video.removeEventListener(event, done); video.removeEventListener('error', failed); error ? reject(error) : resolve(); };
      video.addEventListener(event, done, { once: true }); video.addEventListener('error', failed, { once: true }); action();
    });
    document.body.append(video);
    try {
      await waitFor('loadeddata', () => { video.src = `/@fs/D:/Documents/foOm/target/timestamp-repair/repaired-b${bframes}-x${scale}.mp4`; });
      expect(Math.abs(video.duration - 4 * scale)).toBeLessThan(.15);
      const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 18;
      for (const time of [video.duration / 2, video.duration - .1, .1]) {
        await waitFor('seeked', () => { video.currentTime = time; });
        canvas.getContext('2d')!.drawImage(video, 0, 0, 32, 18);
        expect(canvas.getContext('2d')!.getImageData(16, 9, 1, 1).data[3]).toBe(255);
      }
      await video.play();
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('No decoded playback frame')), 5000);
        video.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
      });
      expect(video.error).toBeNull();
    } finally { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); }
  }, 30000);
}
