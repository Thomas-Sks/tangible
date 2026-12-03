import { resolve } from "node:path"
import { defineConfig } from "vite"
import { offlinePlugin } from "@tangible/source-browser/offline-plugin"

export default defineConfig({
  plugins: [offlinePlugin({ cacheName: "monster-mash", pages: ["index.html", "phone.html"] })],
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@techstark/opencv-js"] },
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, "index.html"), phone: resolve(import.meta.dirname, "phone.html") } } },
})
