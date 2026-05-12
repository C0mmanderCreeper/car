import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// The frontend Docker image sets NODE_ENV=production for the runtime stage.
// When tests run via `docker compose exec`, that env is inherited and Vite
// resolves React's production build, which makes Testing Library's act()
// throw. Pin the env here so tests behave the same regardless of how the
// command was launched.
process.env.NODE_ENV = "test";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", ".next", "e2e/**"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    // Force Vite to pick React's development export (act() lives there).
    // Without this, NODE_ENV=production still wins during package.json
    // exports resolution.
    conditions: ["development", "browser", "module", "import", "default"],
  },
});
