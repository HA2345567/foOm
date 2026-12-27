import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { computeSoundtrackGain, followSoundtrack, loadSoundtrack, type Soundtrack } from "@/lib/soundtrack";

export function SoundtrackPreview({ video, track }: { video: HTMLVideoElement | null; track?: Soundtrack | null }) {
  const mediaRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const trackSettingsRef = useRef({
    volume: track?.volume ?? 0.5,
    fadeInMs: track?.fadeInMs ?? 0,
    fadeOutMs: track?.fadeOutMs ?? 0,
  });
  trackSettingsRef.current = {
    volume: track?.volume ?? 0.5,
    fadeInMs: track?.fadeInMs ?? 0,
    fadeOutMs: track?.fadeOutMs ?? 0,
  };

  const applyEnvelopeGain = useCallback(() => {
    const media = mediaRef.current;
    if (!media) return;
    const currentTimeMs = (video?.currentTime ?? 0) * 1000;
    const durationMs = Number.isFinite(video?.duration) && (video?.duration ?? 0) > 0 ? (video?.duration ?? 0) * 1000 : 0;
    const targetGain = computeSoundtrackGain({
      volume: trackSettingsRef.current.volume,
      fadeInMs: trackSettingsRef.current.fadeInMs,
      fadeOutMs: trackSettingsRef.current.fadeOutMs,
      currentTimeMs,
      durationMs,
    });
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = targetGain;
    } else {
      media.volume = targetGain;
    }
  }, [video]);

  useEffect(() => {
    applyEnvelopeGain();
  }, [applyEnvelopeGain, track?.volume, track?.fadeInMs, track?.fadeOutMs]);

  const path = track?.path;
  useEffect(() => {
    if (!video || !path) return;
    const media = new Audio();
    mediaRef.current = media;
    let disposed = false;
    let url: string | undefined;
    let stop: (() => void) | undefined;
    let audioCtx: AudioContext | null = null;
    let sourceNode: MediaElementAudioSourceNode | null = null;
    let gainNode: GainNode | null = null;

    if (typeof AudioContext !== "undefined") {
      try {
        audioCtx = new AudioContext();
        sourceNode = audioCtx.createMediaElementSource(media);
        gainNode = audioCtx.createGain();
        sourceNode.connect(gainNode).connect(audioCtx.destination);
        audioCtxRef.current = audioCtx;
        gainNodeRef.current = gainNode;
      } catch {
        audioCtx = null;
        gainNode = null;
      }
    }

    const onSyncGain = () => {
      if (audioCtx && audioCtx.state === "suspended" && !video.paused) {
        void audioCtx.resume().catch(() => {});
      }
      applyEnvelopeGain();
    };
    const syncEvents = ["playing", "seeking", "seeked", "timeupdate", "loadedmetadata"];
    syncEvents.forEach((event) => video.addEventListener(event, onSyncGain));

    const report = () => { if (!disposed) toast.error("Unable to preview imported audio. Check that the file is available and playable.", { id: "soundtrack-error" }); };
    media.addEventListener("error", report);
    void loadSoundtrack({ path, name: "", volume: 1 }).then(src => {
      if (disposed) { URL.revokeObjectURL(src); return; }
      url = src;
      media.volume = gainNode ? 1 : trackSettingsRef.current.volume;
      media.src = url;
      applyEnvelopeGain();
      stop = followSoundtrack(video, media, report);
    }).catch(report);
    return () => {
      disposed = true;
      stop?.();
      syncEvents.forEach((event) => video.removeEventListener(event, onSyncGain));
      media.removeEventListener("error", report);
      media.removeAttribute("src");
      media.load();
      if (url) URL.revokeObjectURL(url);
      if (sourceNode) {
        try { sourceNode.disconnect(); } catch {}
      }
      if (gainNode) {
        try { gainNode.disconnect(); } catch {}
      }
      if (audioCtx && audioCtx.state !== "closed") {
        void audioCtx.close().catch(() => {});
      }
      audioCtxRef.current = null;
      gainNodeRef.current = null;
      mediaRef.current = null;
    };
  }, [video, path, applyEnvelopeGain]);
  return null;
}
