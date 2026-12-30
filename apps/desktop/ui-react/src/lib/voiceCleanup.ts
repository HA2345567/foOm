/** Local voice cleanup graph. Supports rumble/hiss filtering and vocal-focus EQ + compression. */
export type VoiceCleanupMode = "standard" | "vocal-focus";

export interface VoiceCleanupSettings {
	enabled: boolean;
	amount: number;
	mode?: VoiceCleanupMode;
}

export function voiceCleanupAmount(settings?: VoiceCleanupSettings): number {
	return settings?.enabled && Number.isFinite(settings.amount)
		? Math.max(0, Math.min(1, settings.amount))
		: 0;
}

/** Shared graph for listening and export; leaves original media unchanged. */
export function createVoiceCleanupGraph(context: BaseAudioContext) {
	const input = context.createGain();
	const output = context.createGain();
	const dry = context.createGain();
	const wet = context.createGain();

	const rumble = context.createBiquadFilter();
	rumble.type = "highpass";
	rumble.frequency.value = 120;
	rumble.Q.value = Math.SQRT1_2;

	const mudCut = context.createBiquadFilter();
	mudCut.type = "peaking";
	mudCut.frequency.value = 320;
	mudCut.Q.value = 1.2;
	mudCut.gain.value = 0;

	const presence = context.createBiquadFilter();
	presence.type = "peaking";
	presence.frequency.value = 2800;
	presence.Q.value = 1.1;
	presence.gain.value = 0;

	const hiss = context.createBiquadFilter();
	hiss.type = "lowpass";
	hiss.frequency.value = Math.min(8_000, context.sampleRate * 0.4);
	hiss.Q.value = Math.SQRT1_2;

	const compressor = context.createDynamicsCompressor();
	compressor.threshold.value = -24;
	compressor.knee.value = 12;
	compressor.ratio.value = 1;
	compressor.attack.value = 0.008;
	compressor.release.value = 0.18;

	input.connect(dry).connect(output);
	input
		.connect(rumble)
		.connect(mudCut)
		.connect(presence)
		.connect(hiss)
		.connect(compressor)
		.connect(wet)
		.connect(output);

	const update = (settings?: VoiceCleanupSettings) => {
		const amount = voiceCleanupAmount(settings);
		const isVocalFocus = (settings?.mode ?? "standard") === "vocal-focus";
		dry.gain.setTargetAtTime(1 - amount, context.currentTime, 0.015);
		wet.gain.setTargetAtTime(amount, context.currentTime, 0.015);
		mudCut.gain.setTargetAtTime(isVocalFocus ? -2.5 * amount : 0, context.currentTime, 0.02);
		presence.gain.setTargetAtTime(isVocalFocus ? 3.0 * amount : 0, context.currentTime, 0.02);
		compressor.ratio.value = isVocalFocus ? 1 + 2 * amount : 1;
	};

	dry.gain.value = 1;
	wet.gain.value = 0;

	return {
		input,
		output,
		update,
		disconnect() {
			for (const node of [input, output, dry, wet, rumble, mudCut, presence, hiss, compressor]) {
				node.disconnect();
			}
		},
	};
}
