import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Real auth-server + real PostgreSQL e2e tests. Loopback, disposable only
// (see harness/start-local-gotrue.sh). Never point these at a hosted project.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: "/tmp/review-phase1b-vite-cache",
  test: {
    environment: "node",
    include: ["tests/e2e/**/*.test.ts"],
    passWithNoTests: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
