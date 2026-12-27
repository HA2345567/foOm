import type { AnnotationRegion, SpeedRegion, TrimRegion } from "@/components/vedio-editor/types";
import { normalizeTrimRegions } from "./exporter/trimRegions";
import type { CaptionSegment } from "./captioning";

/** Map source captions to the same retained, speed-adjusted timeline as video. */
export function retimeCaptions(
  captions: CaptionSegment[],
  durationMs: number,
  trims: TrimRegion[] = [],
  speeds: SpeedRegion[] = [],
): CaptionSegment[] {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return [];
  const cuts = normalizeTrimRegions(trims, durationMs);
  const validSpeeds = speeds.filter(s => Number.isFinite(s.startMs) && Number.isFinite(s.endMs) && Number.isFinite(s.speed) && s.speed > 0 && s.endMs > s.startMs);
  const boundaries = [...new Set([0, durationMs, ...cuts.flatMap(c => [c.startMs, c.endMs]), ...validSpeeds.flatMap(s => [Math.max(0, Math.min(durationMs, s.startMs)), Math.max(0, Math.min(durationMs, s.endMs))])])].sort((a, b) => a - b);
  let outputMs = 0;
  const retained = boundaries.slice(0, -1).flatMap((start, i) => {
    const end = boundaries[i + 1];
    if (cuts.some(c => c.startMs <= start && c.endMs >= end)) return [];
    const speed = validSpeeds.find(s => s.startMs <= start && s.endMs > start)?.speed ?? 1;
    const segment = { start, end, speed, outputMs };
    outputMs += (end - start) / speed;
    return [segment];
  });
  return captions.flatMap(caption => {
    if (!caption.text.trim() || !Number.isFinite(caption.startSec) || !Number.isFinite(caption.endSec)) return [];
    const pieces = retained.flatMap(segment => {
      const start = Math.max(segment.start, caption.startSec * 1000);
      const end = Math.min(segment.end, caption.endSec * 1000);
      return end > start ? [{ startSec: (segment.outputMs + (start - segment.start) / segment.speed) / 1000, endSec: (segment.outputMs + (end - segment.start) / segment.speed) / 1000, text: caption.text.trim() }] : [];
    });
    // A caption crossing a cut should remain a single readable cue in output.
    return pieces.length ? [{ startSec: pieces[0].startSec, endSec: pieces[pieces.length - 1].endSec, text: caption.text.trim() }] : [];
  }).sort((a, b) => a.startSec - b.startSec);
}

function timestamp(seconds: number, decimalSep: "," | "." = ","): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  return `${String(Math.floor(ms / 3600000)).padStart(2, "0")}:${String(Math.floor(ms / 60000) % 60).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}${decimalSep}${String(ms % 1000).padStart(3, "0")}`;
}

function cleanCueText(text: string): string {
  return text.trim().replace(/\r\n?/g, "\n").replace(/\n\s*\n/g, "\n");
}

export function captionsToSrt(captions: CaptionSegment[]): string {
  return captions
    .filter((c) => Number.isFinite(c.startSec) && Number.isFinite(c.endSec) && c.endSec > c.startSec && c.text.trim())
    .sort((a, b) => a.startSec - b.startSec)
    .map((c, i) => `${i + 1}\n${timestamp(c.startSec, ",")} --> ${timestamp(c.endSec, ",")}\n${cleanCueText(c.text)}\n`)
    .join("\n");
}

export function captionsToVtt(captions: CaptionSegment[]): string {
  const cues = captions
    .filter((c) => Number.isFinite(c.startSec) && Number.isFinite(c.endSec) && c.endSec > c.startSec && c.text.trim())
    .sort((a, b) => a.startSec - b.startSec)
    .map((c) => `${timestamp(c.startSec, ".")} --> ${timestamp(c.endSec, ".")}\n${cleanCueText(c.text)}\n`)
    .join("\n");
  return cues ? `WEBVTT\n\n${cues}` : "";
}

const FILLER_CUE_RE = /^(?:um+|uh+|er+|erm+|ah+|hmm+)[.,!?]*$/i;

/** Identify standalone filler cues for user-reviewed non-destructive removal. */
export function detectFillerCaptions(captions: CaptionSegment[]): CaptionSegment[] {
  return captions.filter((c) => {
    if (!Number.isFinite(c.startSec) || !Number.isFinite(c.endSec) || c.endSec <= c.startSec) return false;
    const tokens = c.text.trim().split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every((tok) => FILLER_CUE_RE.test(tok));
  });
}

export function captionAnnotationsToSegments(regions: AnnotationRegion[]): CaptionSegment[] {
  return regions.filter(r => r.type === "text" && r.annotationSource === "auto-caption")
    .map(r => ({ startSec: r.startMs / 1000, endSec: r.endMs / 1000, text: r.textContent ?? r.content }));
}

/** Previewable cut ranges for explicitly selected transcript cues, in source time. */
export function transcriptSelectionToCuts(captions: CaptionSegment[], durationMs: number): TrimRegion[] {
  return normalizeTrimRegions(captions.filter(c => Number.isFinite(c.startSec) && Number.isFinite(c.endSec))
    .map((c, i) => ({ id: `transcript-cut-${i}`, startMs: Math.round(c.startSec * 1000), endMs: Math.round(c.endSec * 1000) })), durationMs);
}
