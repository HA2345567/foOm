import { useEffect, useState } from "react";
import type { CursorRecordingData } from "@/native/contracts";
import { nativeBridgeClient } from "../client";

interface UseCursorRecordingDataResult {
  data: CursorRecordingData | null;
  loading: boolean;
  error: string | null;
}

export function useCursorRecordingData(videoPath: string | null): UseCursorRecordingDataResult {
  const [result, setResult] = useState<{ path: string; data: CursorRecordingData | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadCursorRecordingData() {
      if (!videoPath) {
        setResult(null);
        setLoading(false);
        setError(null);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const nextData = await nativeBridgeClient.cursor.getRecordingData(videoPath);
        if (!cancelled) {
          setResult({ path: videoPath, data: nextData });
        }
      } catch (nextError) {
        if (!cancelled) {
          setResult({ path: videoPath, data: null });
          setError(
            nextError instanceof Error ? nextError.message : "Failed to load cursor recording data",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadCursorRecordingData();

    return () => {
      cancelled = true;
    };
  }, [videoPath]);

  return {
    data: result?.path === videoPath ? result.data : null,
    loading: Boolean(videoPath) && (loading || result?.path !== videoPath),
    error,
  };
}
