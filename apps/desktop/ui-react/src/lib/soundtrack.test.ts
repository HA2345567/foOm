import { describe, expect, it } from "vitest";
import { computeSoundtrackGain, followSoundtrack, normalizeSoundtrack } from "./soundtrack";

it("loops shorter music while following source seeks and playback speed", () => {
  const clock = Object.assign(new EventTarget(), { currentTime: 25, playbackRate: 2, muted: false, paused: true, ended: false, seeking: false });
  const track = Object.assign(new EventTarget(), { readyState: 1, duration: 10, currentTime: 0, playbackRate: 1, muted: false, paused: true, loop: false, pause() {}, play: async () => {} });
  const stop = followSoundtrack(clock as unknown as HTMLMediaElement, track as unknown as HTMLAudioElement, error => { throw error; });
  expect(track.currentTime).toBe(5);
  expect(track.playbackRate).toBe(2);
  expect(track.loop).toBe(true);
  clock.currentTime = 31;
  clock.dispatchEvent(new Event("seeked"));
  expect(track.currentTime).toBe(1);
  stop();
  clock.currentTime = 35;
  clock.dispatchEvent(new Event("seeked"));
  expect(track.currentTime).toBe(1);
});

describe("soundtrack fade envelopes", () => {
  it("computes linear fade-in and fade-out gain scaled by track volume", () => {
    expect(computeSoundtrackGain({ volume: 0.8, fadeInMs: 2000, fadeOutMs: 2000, currentTimeMs: 0, durationMs: 10000 })).toBe(0);
    expect(computeSoundtrackGain({ volume: 0.8, fadeInMs: 2000, fadeOutMs: 2000, currentTimeMs: 1000, durationMs: 10000 })).toBeCloseTo(0.4);
    expect(computeSoundtrackGain({ volume: 0.8, fadeInMs: 2000, fadeOutMs: 2000, currentTimeMs: 5000, durationMs: 10000 })).toBeCloseTo(0.8);
    expect(computeSoundtrackGain({ volume: 0.8, fadeInMs: 2000, fadeOutMs: 2000, currentTimeMs: 9000, durationMs: 10000 })).toBeCloseTo(0.4);
    expect(computeSoundtrackGain({ volume: 0.8, fadeInMs: 2000, fadeOutMs: 2000, currentTimeMs: 10000, durationMs: 10000 })).toBe(0);
  });

  it("normalizes fadeInMs and fadeOutMs safely", () => {
    expect(normalizeSoundtrack({ path: "C:\\music.mp3", volume: 0.5, fadeInMs: 1500, fadeOutMs: -200 })).toEqual({
      path: "C:\\music.mp3",
      name: "music.mp3",
      volume: 0.5,
      fadeInMs: 1500,
    });
  });

  it("ducks soundtrack gain smoothly during speech ranges", () => {
    const speech = [{ startMs: 2000, endMs: 4000 }];
    expect(
      computeSoundtrackGain({ volume: 1, currentTimeMs: 1000, durationMs: 6000, speechRanges: speech }),
    ).toBe(1);
    expect(
      computeSoundtrackGain({ volume: 1, currentTimeMs: 3000, durationMs: 6000, speechRanges: speech }),
    ).toBeCloseTo(0.35);
    expect(
      computeSoundtrackGain({ volume: 1, currentTimeMs: 5000, durationMs: 6000, speechRanges: speech }),
    ).toBe(1);
  });
});
