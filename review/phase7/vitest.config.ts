import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  cacheDir: "/tmp/review-phase7-vite-cache",
  test: { environment: "node", include: ["phase7/tests/**/*.test.ts"], passWithNoTests: false },
});
