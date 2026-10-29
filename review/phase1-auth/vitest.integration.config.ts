import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Real-PostgreSQL integration tests. Run ONLY against an isolated, disposable
// local server: REVIEW_DB_URL must point at loopback (see harness/guard.ts).
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: "/tmp/review-phase1-auth-vite-cache", // keep generated cache out of the project
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    passWithNoTests: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
