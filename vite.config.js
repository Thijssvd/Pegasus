import { defineConfig } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Stamps a unique build id into the service worker, so every deploy
// automatically refreshes installed apps (no more manual cache-version bumps).
function stampServiceWorker() {
  let outDir;
  return {
    name: "pegasus-stamp-sw",
    apply: "build",
    configResolved(cfg) { outDir = cfg.build.outDir; },
    closeBundle() {
      const file = resolve(outDir, "sw.js");
      const id = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
      writeFileSync(file, readFileSync(file, "utf8").replace("__BUILD_ID__", id));
    },
  };
}

export default defineConfig({
  base: "./",
  build: { outDir: "dist", emptyOutDir: true },
  plugins: [stampServiceWorker()],
});