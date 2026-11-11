import { mergeConfig } from "vite";
import { configDefaults, defineConfig } from "vitest/config";
import viteConfig from "./vite.config";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      globals: true,
      environment: "node",
      pool: "forks",
      forks: {
        execArgv: [],
        maxForks: 4,
        minForks: 1,
      },
      testTimeout: 60000,
      hookTimeout: 60000,
      exclude: [...configDefaults.exclude, "**/*.browser.test.ts"],
    },
  }),
);
