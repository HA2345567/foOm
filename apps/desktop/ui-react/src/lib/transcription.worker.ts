import { env, pipeline } from "@huggingface/transformers";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import wasmModuleUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";

// Ship the runtime with the app. Only model files are downloaded on first use.
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm!.numThreads = 1;
env.backends.onnx.wasm!.proxy = false;
env.backends.onnx.wasm!.wasmPaths = { wasm: wasmUrl, mjs: wasmModuleUrl };

self.onmessage = async (event: MessageEvent<{ samples: Float32Array; offline?: boolean }>) => {
  try {
    if (event.data.offline) {
      const fetchLocal = self.fetch.bind(self);
      self.fetch = (input, init) => {
        const url = new URL(input instanceof Request ? input.url : String(input), self.location.href);
        if (url.origin !== self.location.origin) return Promise.reject(new Error("Offline captions require a cached model. Download it once while online."));
        return fetchLocal(input, init);
      };
    }
    self.postMessage({ type: "status", phase: "model" });
    const transcriber = await pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", {
      device: "wasm",
      dtype: "q8",
      progress_callback: (progress) => self.postMessage({ type: "download", progress }),
    });
    try {
      self.postMessage({ type: "status", phase: "transcribe" });
      const output = await transcriber(event.data.samples, {
        return_timestamps: true,
        chunk_length_s: 30,
        stride_length_s: 5,
        task: "transcribe",
      });
      const result = Array.isArray(output) ? output[0] : output;
      self.postMessage({ type: "result", chunks: result.chunks ?? [] });
    } finally {
      await transcriber.dispose();
    }
  } catch (error) {
    self.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
