import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for the review-only candidates. Independent of the app config.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: "/tmp/review-phase1-auth-vite-cache", // keep generated cache out of the project
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    passWithNoTests: false,
  },
});
