// Desktop build: normal asset files (no inlining) so the strict CSP applies.
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(root, "src") } },
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: { outDir: "dist-tauri", emptyOutDir: true },
});
