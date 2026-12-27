import { mergeConfig } from "vite";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import viteConfig from "./vite.config";

export default mergeConfig(
  viteConfig,
  defineConfig({
    cacheDir: "node_modules/.vite-browser-tests",
    // Prebundle component-test dependencies together so React is shared and
    // late dependency discovery cannot reload a running browser test.
    optimizeDeps: {
      include: [
        "@huggingface/transformers", "react", "react-dom/client", "react/jsx-runtime",
        "react/jsx-dev-runtime", "@testing-library/react", "sonner", "lucide-react", "react-rnd",
        "@radix-ui/react-tooltip", "@radix-ui/react-dialog", "@radix-ui/react-slot",
        "class-variance-authority", "clsx", "tailwind-merge",
        "@tauri-apps/api/event", "@tauri-apps/api/path",
      ],
    },
    test: {
      include: ["src/**/*.browser.test.ts"],
      browser: {
        enabled: true,
        provider: playwright(),
        instances: [{ browser: "chromium" }],
      },
      testTimeout: 120_000,
    },
  }),
);
