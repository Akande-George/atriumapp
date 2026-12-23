import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));
const serverOnlyStub = fileURLToPath(
  new URL("./tests/stubs/server-only.ts", import.meta.url),
);

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": src, "server-only": serverOnlyStub } },
  test: {
    // Each rule test file has its own small Postgres, which needs memory.
    maxWorkers: 4,
    // Two projects, so rules run in plain Node and only component tests pay for jsdom.
    projects: [
      {
        extends: true,
        test: {
          name: "rules",
          environment: "node",
          include: ["tests/unit/**/*.test.ts"],
          globalSetup: ["tests/support/prepare.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "components",
          environment: "jsdom",
          include: ["tests/components/**/*.test.tsx"],
          setupFiles: ["tests/setup-dom.ts"],
        },
      },
    ],
  },
});
