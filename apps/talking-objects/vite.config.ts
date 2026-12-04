import { resolve } from "node:path"
import { defineConfig } from "vite"
import { offlinePlugin } from "@tangible/source-browser/offline-plugin"

export default defineConfig({
  base: "./", // served from /talking-objects/ next to the card game
  plugins: [offlinePlugin({ cacheName: "talking-objects", pages: ["index.html", "helper.html"] })],
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@techstark/opencv-js"] },
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, "index.html"), helper: resolve(import.meta.dirname, "helper.html") } } },
})
