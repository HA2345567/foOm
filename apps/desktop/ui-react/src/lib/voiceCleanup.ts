/** Local rumble/hiss filtering. This does not separate speech from other voices. */
export interface VoiceCleanupSettings {
	enabled: boolean;
	amount: number;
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
	const hiss = context.createBiquadFilter();
	hiss.type = "lowpass";
	hiss.frequency.value = Math.min(8_000, context.sampleRate * 0.4);
	hiss.Q.value = Math.SQRT1_2;
	input.connect(dry).connect(output);
	input.connect(rumble).connect(hiss).connect(wet).connect(output);
	const update = (settings?: VoiceCleanupSettings) => {
		const amount = voiceCleanupAmount(settings);
		dry.gain.setTargetAtTime(1 - amount, context.currentTime, 0.015);
		wet.gain.setTargetAtTime(amount, context.currentTime, 0.015);
	};
	dry.gain.value = 1;
	wet.gain.value = 0;
	return {
		input,
		output,
		update,
		disconnect() {
			for (const node of [input, output, dry, wet, rumble, hiss]) node.disconnect();
		},
	};
}
