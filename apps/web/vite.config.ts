import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const root = path.resolve(__dirname, "../..");

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@northstar/contracts": path.resolve(root, "packages/contracts/src/index.ts"),
      "@northstar/evidence-core": path.resolve(root, "packages/evidence-core/src/index.ts"),
      "@northstar/policy-engine": path.resolve(root, "packages/policy-engine/src/index.ts"),
      "@northstar/test-fixtures": path.resolve(root, "packages/test-fixtures/src/index.ts"),
    },
  },
  server: { host: "0.0.0.0", allowedHosts: true },
  preview: { host: "0.0.0.0", allowedHosts: true },
});
