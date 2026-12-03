import { defineConfig } from "vite"

export default defineConfig({
  root: "app",
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@techstark/opencv-js"] },
  build: { outDir: "../dist", emptyOutDir: true, target: "es2022" },
  server: { port: 5173, strictPort: false },
})
