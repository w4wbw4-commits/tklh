import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Real auth server + real PostgreSQL + local mail sink. Loopback, disposable only.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: "/tmp/review-p0-e2e-vite-cache",
  test: {
    environment: "node",
    include: ["tests/e2e/**/*.test.ts"],
    passWithNoTests: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
