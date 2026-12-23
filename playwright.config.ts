import { defineConfig } from "@playwright/test";

const FIRST_PORT = 3100;
const FIRST_SUPABASE_PORT = 3200;
/** Each worker has its own app server and stand-in for Supabase, so tests can run side by side. */
const WORKERS = 3;

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results/browser",
  workers: WORKERS,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [["list"]],
  use: {
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `tsx --conditions=react-server tests/support/fake-supabase.ts ${FIRST_SUPABASE_PORT} ${WORKERS}`,
      url: `http://localhost:${FIRST_SUPABASE_PORT}/ready`,
      reuseExistingServer: false,
    },
    ...Array.from({ length: WORKERS }, (_, index) => ({
      command: `npm run start -- -p ${FIRST_PORT + index}`,
      url: `http://localhost:${FIRST_PORT + index}/login`,
      reuseExistingServer: false,
      // These come before .env.local, so the tests can never reach the real project or send real email.
      env: {
        SUPABASE_URL: `http://localhost:${FIRST_SUPABASE_PORT + index}`,
        SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
        SUPABASE_SECRET_KEY: "test-secret-key",
        RESEND_URL: `http://localhost:${FIRST_SUPABASE_PORT + index}`,
        RESEND_API_KEY: "test-resend-key",
        EMAIL_FROM: "Atrium <atrium@example.com>",
        APP_URL: `http://localhost:${FIRST_PORT + index}`,
      },
    })),
  ],
});
