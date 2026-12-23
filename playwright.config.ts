import { defineConfig } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results",
  // Every test shares one mock store, so they run one after another.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    env: {
      ALLOW_DEMO_MODE: "true",
      ATRIUM_DATA_DIR: ".data-e2e",
      SESSION_SECRET: "e2e-only-secret-e2e-only-secret-e2e",
    },
  },
});
