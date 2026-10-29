import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for the review-only decor candidates. Independent of the app config.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: "/tmp/review-decor-vite-cache",
  test: { environment: "node", include: ["tests/unit/**/*.test.ts"], passWithNoTests: false },
});
