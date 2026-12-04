import { defineConfig } from "@playwright/test"
import { resolve } from "node:path"
import { makeVideo } from "./e2e/make-video.js"

const video = makeVideo(resolve(import.meta.dirname, "test-results/fake-camera.y4m"))

export default defineConfig({
  testDir: "e2e",
  timeout: 150_000,
  use: {
    baseURL: "http://localhost:4174",
    channel: "chrome",
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`, "--use-gl=angle", "--use-angle=swiftshader", "--autoplay-policy=no-user-gesture-required"] },
  },
  webServer: [
    { command: "VITE_E2E=1 npx vite build && npx vite preview --port 4174 --strictPort --bypass-lock", url: "http://localhost:4174", timeout: 120_000, reuseExistingServer: false },
    { command: "pnpm --filter @tangible/source-phone signaling", port: 8787, timeout: 30_000, reuseExistingServer: true },
  ],
})
