import { defineConfig } from "@playwright/test";

// The tests run against the same `docker compose up` that a reviewer runs.
// Locally an already running stack is reused; CI always starts a fresh one.
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:3000" },
  webServer: {
    command: "docker compose up --build",
    // Overrides MODELS from .env, so the tests never call a real model.
    env: { MODELS: "fake" },
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 30_000 },
  },
});
