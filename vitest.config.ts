import { defineConfig } from "vitest/config";

// Integration tests: feature logic against a real Postgres, with models replaced by fakes.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    globalSetup: "test/global-setup.ts",
    setupFiles: "test/setup.ts",
    restoreMocks: true,
  },
});
