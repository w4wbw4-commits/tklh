import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Real-PostgreSQL integration tests. ONLY against an isolated, disposable local server
// (REVIEW_DB_URL must be loopback — enforced in harness/db.ts).
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: "/tmp/review-decor-vite-cache",
  test: { environment: "node", include: ["tests/integration/**/*.test.ts"], passWithNoTests: false, testTimeout: 60_000, hookTimeout: 120_000, fileParallelism: false },
});
