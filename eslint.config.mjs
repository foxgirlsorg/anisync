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
    // Generated Prisma client, not hand-written code.
    "src/generated/**",
    // Static landing-page kit and local check artifacts.
    "public/assets/**",
    ".taste-skill/**",
    "olegpt/**",
    ".claude/**",
  ]),
  {
    // Plain CommonJS build script, run directly with `node`.
    files: ["scripts/**/*.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    // The landing page loads the static kit stylesheets, module scripts and SVG icons directly.
    files: ["src/app/(landing)/**/*.tsx"],
    rules: {
      "@next/next/no-css-tags": "off",
      "@next/next/no-sync-scripts": "off",
      "@next/next/no-img-element": "off",
      "@next/next/no-page-custom-font": "off",
    },
  },
]);

export default eslintConfig;
