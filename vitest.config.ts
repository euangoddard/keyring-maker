import { defineConfig } from "vitest/config";

// Kept apart from vite.config.ts, as these tests don't need the Qwik plugins.
export default defineConfig({ test: { include: ["src/**/*.test.ts"] } });
