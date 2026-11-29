import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  use: { baseURL: "http://localhost:3100" },
  webServer: {
    command: "docker compose --project-name mini-promptwatch-e2e up --build",
    env: {
      APP_PORT: "3100",
      DB_PORT: "5433",
      MODELS: "fake",
      ANTHROPIC_API_KEY: "",
      AI_GATEWAY_API_KEY: "",
    },
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 30_000 },
  },
});
