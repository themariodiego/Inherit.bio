import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const REPO_ROOT = path.resolve(__dirname, "../..");

export default defineConfig({
  base: "./",
  plugins: [react()],
  css: {
    postcss: {
      plugins: [],
    },
  },
  resolve: {
    alias: {
      "@engine": path.resolve(REPO_ROOT, "src/lib/local-engine"),
      "@genome": path.resolve(REPO_ROOT, "src/lib/genome"),
    },
  },
  worker: {
    format: "es",
  },
  server: {
    port: 1420,
    strictPort: true,
    fs: {
      allow: [REPO_ROOT],
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    target: "es2022",
  },
});
