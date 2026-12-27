export interface SensitivePrivacyFinding {
  id: string;
  kind: "email" | "secret" | "ipv4" | "card";
  label: string;
  startMs: number;
  endMs: number;
  match: string;
}

const SENSITIVE_PATTERNS: Array<{
  kind: SensitivePrivacyFinding["kind"];
  label: string;
  regex: RegExp;
}> = [
  {
    kind: "email",
    label: "Email address",
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    kind: "secret",
    label: "API key or token",
    regex: /\b(?:sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|Bearer\s+[A-Za-z0-9._-]{16,})\b/g,
  },
  {
    kind: "ipv4",
    label: "IPv4 address",
    regex: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
  },
  {
    kind: "card",
    label: "Card-like number",
    regex: /\b(?:\d[ -]*?){13,16}\b/g,
  },
];

/** Scan timed text/OCR cues locally for emails, tokens, IPs, and card-like numbers. */
export function detectSensitiveTextFindings(
  cues: Array<{ id?: string; startMs: number; endMs: number; text: string }>,
): SensitivePrivacyFinding[] {
  const findings: SensitivePrivacyFinding[] = [];
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (!cue?.text) continue;
    for (const pattern of SENSITIVE_PATTERNS) {
      pattern.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.regex.exec(cue.text)) !== null) {
        findings.push({
          id: `${cue.id ?? i}-${pattern.kind}-${match.index}`,
          kind: pattern.kind,
          label: pattern.label,
          startMs: cue.startMs,
          endMs: cue.endMs,
          match: match[0],
        });
      }
    }
  }
  return findings;
}

/** Optional browser FaceDetector pass; returns normalized (0-100) bounding boxes when supported. */
export async function detectFacesNormalized(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<Array<{ x: number; y: number; width: number; height: number }>> {
  if (width <= 0 || height <= 0) return [];
  const FaceDetectorCtor = (
    globalThis as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean }) => {
        detect: (img: CanvasImageSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
      };
    }
  ).FaceDetector;
  if (typeof FaceDetectorCtor !== "function") return [];
  try {
    const detector = new FaceDetectorCtor({ fastMode: true });
    const faces = await detector.detect(source);
    return faces.map((f) => ({
      x: Math.max(0, Math.min(100, ((f.boundingBox.x + f.boundingBox.width / 2) / width) * 100)),
      y: Math.max(0, Math.min(100, ((f.boundingBox.y + f.boundingBox.height / 2) / height) * 100)),
      width: Math.max(4, Math.min(100, (f.boundingBox.width / width) * 100)),
      height: Math.max(4, Math.min(100, (f.boundingBox.height / height) * 100)),
    }));
  } catch {
    return [];
  }
}
