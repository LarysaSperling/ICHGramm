import { defineConfig } from "vitest/config";

export default defineConfig({
  // Vite reads .env by default and passes VITE_* on to the tests. The
  // tests must not depend on local secrets: tests/setup.js sets every
  // variable they need.
  envDir: false,

  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    globalSetup: "./tests/globalSetup.js",
    setupFiles: "./tests/setup.js",
    // Plenty for a busy machine or a cold CI runner (normally ~5 s in all).
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
