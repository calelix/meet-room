import babelParser from "@babel/eslint-parser"
import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"

export default defineConfig(
  globalIgnores([".agents/", ".codex/", ".pnpm-store/", "coverage/", "dist/", "**/vendor/**/*.css"]),
  {
    files: ["**/*.{js,mjs,cjs,ts,mts}"],
    extends: [js.configs.recommended],
  },
  {
    files: ["**/*.{ts,mts}"],
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          babelrc: false,
          configFile: false,
          parserOpts: { plugins: ["typescript", "decorators-legacy"] },
        },
      },
    },
    rules: {
      "no-undef": "off",
      "no-unused-vars": "off",
    },
  }
)
