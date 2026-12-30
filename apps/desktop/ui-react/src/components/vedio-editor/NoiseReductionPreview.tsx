import { useEffect } from "react";
import { toast } from "sonner";
import { createVoiceCleanupGraph, type VoiceCleanupSettings } from "@/lib/voiceCleanup";

// An HTMLMediaElement can only be connected to one MediaElementAudioSourceNode.
// Reuse the source across toggles and StrictMode remounts, and bypass on cleanup.
let previewContext: AudioContext | undefined;
const routes = new WeakMap<HTMLVideoElement, ReturnType<typeof createVoiceCleanupGraph>>();

export function NoiseReductionPreview({ video, enabled, amount, mode = "standard" }: {
	video: HTMLVideoElement | null;
} & VoiceCleanupSettings) {
	useEffect(() => {
		if (!video) return;
		let disposed = false;
		let warned = false;
		const apply = async () => {
			try {
				let route = routes.get(video);
				if (!enabled && !route) return;
				previewContext ??= new AudioContext();
				if (previewContext.state === "suspended") await previewContext.resume();
				if (disposed) return;
				if (!route) {
					route = createVoiceCleanupGraph(previewContext);
					previewContext.createMediaElementSource(video).connect(route.input);
					route.output.connect(previewContext.destination);
					routes.set(video, route);
				}
				route.update({ enabled, amount, mode });
			} catch (error) {
				if (!disposed && !warned) {
					warned = true;
					toast.error(`Voice cleanup preview unavailable: ${String(error)}`);
				}
			}
		};
		void apply();
		video.addEventListener("play", apply);
		return () => {
			disposed = true;
			video.removeEventListener("play", apply);
			routes.get(video)?.update({ enabled: false, amount: 0, mode });
		};
	}, [video, enabled, amount, mode]);
	return null;
}
