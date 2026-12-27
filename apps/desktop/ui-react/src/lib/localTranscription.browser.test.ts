import { describe, expect, it } from "vitest";
import { runLocalTranscription } from "./localTranscription";

// Opt-in integration: generate /__caption-test-speech.wav with local TTS first.
// This downloads actual model weights; the deterministic worker tests run separately.
describe.runIf(import.meta.env.VITE_TEST_LOCAL_ASR === "1")("local Whisper inference", () => {
  it("recognizes locally synthesized speech using actual model weights", async () => {
    const response = await fetch("/__caption-test-speech.wav");
    expect(response.ok).toBe(true);
    const audioContext = new AudioContext({ sampleRate: 16000 });
    try {
      const buffer = await audioContext.decodeAudioData(await response.arrayBuffer());
      const result = await runLocalTranscription(buffer.getChannelData(0), { onStatus: phase => console.info("ASR integration phase", phase) });
      const transcript = result.segments.map(segment => segment.text).join(" ");
      console.info("ASR integration transcript", transcript);
      expect(transcript.toLowerCase()).toContain("hello");
      expect(transcript.toLowerCase()).toContain("test");
      expect(result.segments.every(segment => segment.endSec > segment.startSec)).toBe(true);
      const cached = await runLocalTranscription(buffer.getChannelData(0), { offline: true });
      expect(cached.segments.map(segment => segment.text).join(" ").toLowerCase()).toContain("hello");
    } finally {
      await audioContext.close();
    }
  }, 600_000);
});
