import { defineConfig } from "vitest/config";

// Database tests run against the demo Supabase project (needs .env.local).
// They are kept out of `npm test` so builds without secrets (Netlify, CI) still pass.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.js"],
    testTimeout: 30000,
    fileParallelism: false,
  },
});