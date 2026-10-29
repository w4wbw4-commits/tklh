import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Review-only unit tests for the P0 identity-domain package.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: "/tmp/review-p0-vite-cache",
  test: { environment: "node", include: ["tests/unit/**/*.test.ts"], passWithNoTests: false },
});
