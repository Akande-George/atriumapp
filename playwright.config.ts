import { defineConfig } from "@playwright/test";

const FIRST_PORT = 3100;
/** Each worker has its own app server and data folder, so tests can run side by side. */
const WORKERS = 3;

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results",
  workers: WORKERS,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [["list"]],
  use: {
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: Array.from({ length: WORKERS }, (_, index) => {
    const folder = `.data-e2e/${index}`;
    return {
      // The starting data is kept in start.json and put back before every test.
      command: `npm run mock:reset && cp ${folder}/db.json ${folder}/start.json && npm run start -- -p ${FIRST_PORT + index}`,
      url: `http://localhost:${FIRST_PORT + index}/login`,
      reuseExistingServer: false,
      env: {
        ALLOW_DEMO_MODE: "true",
        ATRIUM_DATA_DIR: folder,
        SESSION_SECRET: "e2e-only-secret-e2e-only-secret-e2e",
      },
    };
  }),
});
