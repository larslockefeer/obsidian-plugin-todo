import { defineConfig } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  ...obsidianmd.configs.recommended,
  {
    files: ["package.json"],
    rules: {
      "depend/ban-dependencies": [
        "error",
        {
          presets: ["native", "microutilities", "preferred"],
          allowed: ["lint-staged"],
        },
      ],
    },
  },
  {
    ignores: [
      "node_modules/**",
      "main.js",
      "coverage/**",
      ".prettierrc.js",
      "jest.config.js",
      "rollup.config.js",
    ],
  },
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
  },
  {
    files: ["wdio.conf.mjs"],
    languageOptions: {
      globals: {
        process: "readonly",
      },
    },
  },
  {
    // CI benchmarks run in Node.js and are not part of the Obsidian plugin.
    files: ["benchmarks/**/*.mjs"],
    rules: {
      "obsidianmd/no-nodejs-modules": "off",
    },
  },
  {
    // Visual fixtures inject a controlled theme into the disposable Obsidian app.
    files: ["e2e/step-definitions/appearance.steps.mjs"],
    rules: {
      "obsidianmd/no-nodejs-modules": "off",
      "obsidianmd/no-forbidden-elements": "off",
    },
  },
  {
    // Theme downloads run in Node.js before launching Obsidian.
    files: ["e2e/visual-themes.mjs"],
    rules: {
      "obsidianmd/no-nodejs-modules": "off",
      "no-restricted-globals": "off",
    },
  },
  {
    files: ["**/*.test.ts"],
    languageOptions: {
      globals: {
        beforeEach: "readonly",
        expect: "readonly",
        jest: "readonly",
        test: "readonly",
      },
    },
  },
]);
