import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Atomic design: imports only go downward, and components never touch data directly.
const noData = {
  group: ["@/data", "@/data/index", "@/data/server/*", "@/data/server"],
  message: "Components receive data through props. Only pages and server actions use repositories.",
};
const noServerFeatures = {
  group: ["@/features/*/actions", "@/features/*/queries"],
  message: "Server actions reach components as props from the page.",
};
const above = (...levels) => ({
  group: levels.flatMap((level) => [`@/components/${level}/*`, `../${level}/*`]),
  message: "Atomic imports only go downward.",
});
const layer = (name, levels, extra = []) => ({
  files: [`src/components/${name}/**/*.{ts,tsx}`],
  rules: {
    "no-restricted-imports": [
      "error",
      { patterns: [noData, noServerFeatures, ...(levels.length ? [above(...levels)] : []), ...extra] },
    ],
  },
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  layer("ui", ["atoms", "molecules", "organisms", "templates"]),
  layer("atoms", ["molecules", "organisms", "templates"]),
  layer("molecules", ["organisms", "templates"]),
  layer("organisms", ["templates"]),
  layer("templates", []),
  {
    files: ["src/app/**/*.{ts,tsx}", "src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@/data/server/*", "@/data/server"], message: "Import from @/data, never from the files behind it." }] },
      ],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "test-results/**", "playwright-report/**"]),
]);

export default eslintConfig;
