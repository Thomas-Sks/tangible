import { resolve } from "node:path"
import { defineConfig } from "vite"

export default defineConfig({
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@techstark/opencv-js"] },
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, "index.html"), phone: resolve(import.meta.dirname, "phone.html") } } },
})
