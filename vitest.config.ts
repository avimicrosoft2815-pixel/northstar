import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@northstar/contracts": path.resolve(__dirname, "packages/contracts/src/index.ts"),
      "@northstar/evidence-core": path.resolve(__dirname, "packages/evidence-core/src/index.ts"),
      "@northstar/policy-engine": path.resolve(__dirname, "packages/policy-engine/src/index.ts"),
      "@northstar/test-fixtures": path.resolve(__dirname, "packages/test-fixtures/src/index.ts"),
    },
  },
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/web/src/**/*.test.ts"],
    environment: "node",
  },
});
