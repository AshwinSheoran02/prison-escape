import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
// `vite build --mode single` makes one self-contained page for sharing.
export default defineConfig(({ mode }) => ({
  base: "./", // works in a subfolder such as ashwin.top/prison-escape
  plugins: mode === "single" ? [viteSingleFile()] : [],
  build: { rollupOptions: mode === "single" ? {} : { input: { game: "index.html", city: "city/index.html" } }, outDir: mode === "single" ? "dist-single" : "dist", chunkSizeWarningLimit: 900 },
}));
