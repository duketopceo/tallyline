import { defineConfig } from "vitest/config";

// React kit tests (test/react/*.test.tsx) opt into jsdom with a `@vitest-environment` docblock.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  test: { include: ["test/**/*.test.ts", "test/**/*.test.tsx", "src/**/*.test.ts"] },
});
