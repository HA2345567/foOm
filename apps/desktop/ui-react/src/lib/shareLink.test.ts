import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	getShareEndpoint,
	isValidShareEndpoint,
	setShareEndpoint,
	uploadShareableVideo,
} from "./shareLink";

function createMemoryStorage() {
	const store = new Map<string, string>();
	return {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value);
		},
		removeItem: (key: string) => {
			store.delete(key);
		},
		clear: () => {
			store.clear();
		},
	};
}

describe("shareLink", () => {
	beforeEach(() => {
		vi.stubGlobal("localStorage", createMemoryStorage());
		vi.restoreAllMocks();
	});

	it("validates http(s) endpoints", () => {
		expect(isValidShareEndpoint("https://share.example.com/upload")).toBe(true);
		expect(isValidShareEndpoint("http://localhost:8787/upload")).toBe(true);
		expect(isValidShareEndpoint("ftp://invalid")).toBe(false);
		expect(isValidShareEndpoint("not-a-url")).toBe(false);
	});

	it("persists and clears the configured endpoint", () => {
		expect(getShareEndpoint()).toBeNull();
		setShareEndpoint("https://share.example.com/upload");
		expect(getShareEndpoint()).toBe("https://share.example.com/upload");
		setShareEndpoint("");
		expect(getShareEndpoint()).toBeNull();
	});

	it("fails clearly when no endpoint is configured", async () => {
		await expect(
			uploadShareableVideo(new Blob(["video"]), "demo.mp4"),
		).rejects.toThrow(/No share upload endpoint configured/i);
	});

	it("uploads and returns shareUrl when endpoint succeeds", async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			status: 200,
			statusText: "OK",
			json: async () => ({ shareUrl: "https://share.example.com/v/abc123" }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await uploadShareableVideo(new Blob(["video"]), "demo.mp4", {
			endpoint: "https://share.example.com/upload",
		});
		expect(result.shareUrl).toBe("https://share.example.com/v/abc123");
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
