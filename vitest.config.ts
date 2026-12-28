import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/*.test.ts"],
    globalSetup: "tests/setup.ts",
    testTimeout: 20_000,
  },
});
