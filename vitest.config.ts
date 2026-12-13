import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // Next keeps JSX for its compiler; Vitest needs runnable JSX for component
  // render regressions. This affects tests only.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // Threads avoid a ~170ms process fork for each of the 110 test files.
    // Each file still gets its own isolated worker. No test changes cwd or
    // relies on sharing env with another file.
    pool: "threads",
  },
});
