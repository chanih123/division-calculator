import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    // The default pool fails with "failed to find the current suite" when several
    // test files run together on this machine; forks is stable.
    pool: "forks",
  },
});
