import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Worktrees the Claude app makes for side sessions, with builds of their own.
    ".claude/**",
    // The Android app: Java, and a copy of the export it carries.
    "android/**",
    // The iOS app: Swift, and the copy of the export it carries.
    "ios/**",
    // The ear's worker, bundled and minified from src/lib/recite (npm run build:ear).
    "public/recite/hear.worker.js",
  ]),
]);

export default eslintConfig;
