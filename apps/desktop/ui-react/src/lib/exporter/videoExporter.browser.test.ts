import { describe, expect, it } from "vitest";
const sampleVideoUrl = "/foom-demovedio.mp4";
import { BackgroundLoadError } from "../wallpaper";
import type { ExportProgress } from "./types";
import { VideoExporter } from "./videoExporter";

async function inspectPlayableVideo(url: string) {
	const video = document.createElement("video");
	video.muted = true;
	video.preload = "auto";
	try {
		await new Promise<void>((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error("Video decode timed out")), 15_000);
			video.onloadeddata = () => { clearTimeout(timer); resolve(); };
			video.onerror = () => { clearTimeout(timer); reject(new Error(video.error?.message || "Video cannot be decoded")); };
			video.src = url;
			video.load();
		});
		const metadata = { width: video.videoWidth, height: video.videoHeight, duration: video.duration };
		await video.play();
		expect(video.paused).toBe(false);
		return metadata;
	} finally {
		video.pause();
		video.removeAttribute("src");
		video.load();
	}
}

describe("VideoExporter (real browser)", () => {
	it("exports a valid MP4 blob from a real video", async () => {
		const progressEvents: ExportProgress[] = [];

		const exporter = new VideoExporter({
			videoUrl: sampleVideoUrl,
			width: 320,
			height: 180,
			frameRate: 15,
			bitrate: 1_000_000,
			wallpaper: "#1a1a2e",
			zoomRegions: [
				{
					id: "autozoom-browser-smoke",
					startMs: 500,
					endMs: 2_500,
					depth: 2,
					focus: { cx: 0.68, cy: 0.42 },
					source: "auto",
				},
			],
			showShadow: false,
			shadowIntensity: 0,
			showBlur: false,
			cropRegion: { x: 0, y: 0, width: 1, height: 1 },
			onProgress: (p) => progressEvents.push(p),
		});

		const result = await exporter.export();

		expect(result.success, result.error).toBe(true);
		expect(result.blob).toBeInstanceOf(Blob);

		const buf = await result.blob!.arrayBuffer();
		const bytes = new Uint8Array(buf);
		const ftyp = new TextDecoder().decode(bytes.slice(4, 8));
		expect(ftyp).toBe("ftyp");

		expect(result.blob!.size).toBeGreaterThan(1024);
		const outputUrl = URL.createObjectURL(result.blob!);
		try {
			const source = await inspectPlayableVideo(sampleVideoUrl);
			const output = await inspectPlayableVideo(outputUrl);
			expect(output.width).toBe(320);
			expect(output.height).toBe(180);
			expect(output.duration).toBeGreaterThan(0);
			expect(Math.abs(output.duration - source.duration)).toBeLessThan(2 / 15);
		} finally {
			URL.revokeObjectURL(outputUrl);
		}

		expect(progressEvents.length).toBeGreaterThan(0);

		const finalizing = progressEvents.filter((p) => p.phase === "finalizing");
		expect(finalizing.length).toBeGreaterThan(0);
		expect(finalizing.at(-1)!.percentage).toBe(100);
	});

	it("exports successfully with an image wallpaper (served by Vite dev server)", async () => {
		const exporter = new VideoExporter({
			videoUrl: sampleVideoUrl,
			width: 320,
			height: 180,
			frameRate: 15,
			bitrate: 1_000_000,
			wallpaper: "/wallp/01.jpg",
			zoomRegions: [],
			showShadow: false,
			shadowIntensity: 0,
			showBlur: false,
			cropRegion: { x: 0, y: 0, width: 1, height: 1 },
		});

		const result = await exporter.export();
		expect(result.success, result.error).toBe(true);
		expect(result.blob!.size).toBeGreaterThan(1024);
	});

	it("throws BackgroundLoadError when wallpaper fails to load (no silent black fallback)", async () => {
		const exporter = new VideoExporter({
			videoUrl: sampleVideoUrl,
			width: 320,
			height: 180,
			frameRate: 15,
			bitrate: 1_000_000,
			wallpaper: "/wallpapers/does-not-exist.jpg",
			zoomRegions: [],
			showShadow: false,
			shadowIntensity: 0,
			showBlur: false,
			cropRegion: { x: 0, y: 0, width: 1, height: 1 },
		});

		const rejection = exporter.export();
		await expect(rejection).rejects.toBeInstanceOf(BackgroundLoadError);
		await expect(rejection).rejects.toMatchObject({
			url: expect.stringContaining("does-not-exist"),
		});
	});
});
