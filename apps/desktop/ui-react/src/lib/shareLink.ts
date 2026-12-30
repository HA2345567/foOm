const SHARE_ENDPOINT_KEY = "foom_share_endpoint_v1";

export interface ShareUploadResult {
	shareUrl: string;
	expiresAt?: string;
}

export function getShareEndpoint(): string | null {
	try {
		const stored = localStorage.getItem(SHARE_ENDPOINT_KEY)?.trim();
		if (stored) return stored;
	} catch {
		// localStorage unavailable
	}
	const envEndpoint = (import.meta as { env?: Record<string, string | undefined> }).env
		?.VITE_FOOM_SHARE_ENDPOINT?.trim();
	return envEndpoint || null;
}

export function setShareEndpoint(url: string): void {
	const trimmed = url.trim();
	try {
		if (!trimmed) {
			localStorage.removeItem(SHARE_ENDPOINT_KEY);
			return;
		}
		if (!isValidShareEndpoint(trimmed)) {
			throw new Error("Share endpoint must be a valid http(s) URL.");
		}
		localStorage.setItem(SHARE_ENDPOINT_KEY, trimmed);
	} catch (err) {
		if (err instanceof Error && err.message.includes("http(s)")) throw err;
	}
}

export function isValidShareEndpoint(url: string): boolean {
	try {
		const parsed = new URL(url.trim());
		return parsed.protocol === "https:" || parsed.protocol === "http:";
	} catch {
		return false;
	}
}

export async function uploadShareableVideo(
	file: Blob,
	fileName: string,
	options?: { endpoint?: string; signal?: AbortSignal },
): Promise<ShareUploadResult> {
	const endpoint = options?.endpoint?.trim() || getShareEndpoint();
	if (!endpoint) {
		throw new Error(
			"No share upload endpoint configured. Set a server URL in Export → Share link settings.",
		);
	}
	if (!isValidShareEndpoint(endpoint)) {
		throw new Error("Share upload endpoint must be a valid http(s) URL.");
	}

	const form = new FormData();
	form.append("file", file, fileName);

	const response = await fetch(endpoint, {
		method: "POST",
		body: form,
		signal: options?.signal,
	});
	if (!response.ok) {
		throw new Error(`Share upload failed (${response.status} ${response.statusText}).`);
	}
	const payload = (await response.json()) as Partial<ShareUploadResult>;
	if (!payload.shareUrl || !isValidShareEndpoint(payload.shareUrl)) {
		throw new Error("Share server returned an invalid shareUrl.");
	}
	return { shareUrl: payload.shareUrl, expiresAt: payload.expiresAt };
}
