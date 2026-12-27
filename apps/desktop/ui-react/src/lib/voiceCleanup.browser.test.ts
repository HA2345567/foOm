import { describe, expect, it } from "vitest";
import { createVoiceCleanupGraph } from "./voiceCleanup";

async function renderTone(frequency: number, enabled: boolean) {
	const context = new OfflineAudioContext(1, 48_000, 48_000);
	const source = context.createOscillator();
	source.frequency.value = frequency;
	const cleanup = createVoiceCleanupGraph(context);
	cleanup.update({ enabled, amount: 1 });
	source.connect(cleanup.input);
	cleanup.output.connect(context.destination);
	source.start();
	const rendered = await context.startRendering();
	const samples = rendered.getChannelData(0).slice(12_000);
	cleanup.disconnect();
	return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
}

describe("local voice cleanup signal processing", () => {
	it("attenuates low rumble and high hiss while preserving the speech band", async () => {
		const rumble = await renderTone(30, true);
		const speech = await renderTone(1_000, true);
		const hiss = await renderTone(16_000, true);
		expect(rumble).toBeLessThan(0.08);
		expect(hiss).toBeLessThan(0.15);
		expect(speech).toBeGreaterThan(0.67);
	});

	it("bypasses filtering when disabled", async () => {
		const original = await renderTone(30, false);
		expect(original).toBeCloseTo(Math.SQRT1_2, 2);
	});
});
