import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Every integration test drives a real git repository through a real
    // filter-repo pass, so they must not share a working directory.
    fileParallelism: false,
    testTimeout: 120000,
    hookTimeout: 120000,
    coverage: {
      include: ["src/**/*.ts"],
      reportsDirectory: "coverage",
    },
  },
});
