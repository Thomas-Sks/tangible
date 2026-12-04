import { defineConfig } from "@playwright/test"
import { resolve } from "node:path"
import { makeVideo } from "./e2e/make-video.js"

const video = makeVideo(resolve(import.meta.dirname, "test-results/fake-camera.y4m"))
export default defineConfig({
  testDir: "e2e",
  timeout: 150_000,
  use: {
    baseURL: "http://localhost:4176", channel: "chrome",
    launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`] },
  },
  webServer: { command: "VITE_E2E=1 npx vite build && npx vite preview --port 4176 --strictPort --bypass-lock", url: "http://localhost:4176", timeout: 120_000, reuseExistingServer: false },
})
