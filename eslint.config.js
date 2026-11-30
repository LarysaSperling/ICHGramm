import js from "@eslint/js";
import globals from "globals";
import { defineConfig, globalIgnores } from "eslint/config";

// Server only. The client has its own config and its own plugins
// (client/eslint.config.js); without the ignore ESLint would load that
// config from here and fail on the plugins.
export default defineConfig([
  globalIgnores(["client/"]),

  {
    files: ["**/*.js"],

    extends: [js.configs.recommended],

    languageOptions: {
      globals: globals.node,
    },

    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },

    rules: {
      // "_next" in the Express error handler
      "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],

      eqeqeq: "error",
      "no-duplicate-imports": "error",
      "no-promise-executor-return": "error",
      "no-shadow": "error",
      "no-throw-literal": "error",
      "no-var": "error",
      "object-shorthand": "error",
      "prefer-const": "error",
      "require-await": "error",
    },
  },
]);
