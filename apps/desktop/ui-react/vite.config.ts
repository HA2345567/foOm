import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const workspaceRoot = path.resolve(__dirname, "../../..");

function desktopBundleSizeGuardPlugin(): Plugin {
  return {
    name: "desktop-bundle-size-guard",
    closeBundle() {
      const distDir = path.resolve(process.cwd(), "dist");
      const excludedPaths = [path.join(distDir, "downloads"), path.join(distDir, "__caption-test-speech.wav")];
      for (const name of fs.existsSync(distDir) ? fs.readdirSync(distDir) : []) {
        if (name.startsWith("__autozoom-")) excludedPaths.push(path.join(distDir, name));
      }

      for (const excludedPath of excludedPaths) {
        fs.rmSync(excludedPath, { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  resolve: {
    alias: {
      react: path.resolve(workspaceRoot, "node_modules/react"),
      "react-dom": path.resolve(workspaceRoot, "node_modules/react-dom"),
      "react/jsx-runtime": path.resolve(workspaceRoot, "node_modules/react/jsx-runtime.js"),
      "react/jsx-dev-runtime": path.resolve(workspaceRoot, "node_modules/react/jsx-dev-runtime.js"),
      "@/components/video-editor": path.resolve(__dirname, "src/components/vedio-editor"),
      "@": path.resolve(__dirname, "src"),
    },
    dedupe: ["react", "react-dom"],
  },
  plugins: [
    tanstackRouter(),
    react(),
    tailwindcss(),
    tsconfigPaths(),
    desktopBundleSizeGuardPlugin(),
  ],
  server: {
    port: 5174,
    strictPort: true,
    headers: {
      "Cross-Origin-Embedder-Policy": "credentialless",
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
  },
  optimizeDeps: {
    exclude: ["@ffmpeg/ffmpeg", "@ffmpeg/util"],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("pixi.js") || id.includes("pixi-filters")) return "vendor-pixi";
          if (id.includes("recharts") || id.includes("d3-")) return "vendor-charts";
          if (id.includes("@huggingface/transformers") || id.includes("onnxruntime")) return "vendor-ai";
          if (id.includes("@radix-ui")) return "vendor-radix";
          if (id.includes("lucide-react") || id.includes("react-icons")) return "vendor-icons";
          if (id.includes("framer-motion") || id.includes("node_modules/motion/")) return "vendor-motion";
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("@tanstack/react-router")
          ) {
            return "vendor-react";
          }
        },
      },
    },
  },
});
