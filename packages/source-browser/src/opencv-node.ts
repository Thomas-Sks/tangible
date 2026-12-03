import { createRequire } from "node:module"
import type { CV } from "./opencv.js"

let loading: Promise<{ readonly cv: CV }> | null = null

/**
 * Load OpenCV.js under Node (tests, MCP tools). Uses require() on purpose: the Emscripten module exports a
 * `then` function, so any ESM import path that awaits the module namespace fails.
 */
export function loadOpenCvNode(): Promise<{ readonly cv: CV }> {
  loading ??= new Promise((resolve) => {
    const m = createRequire(import.meta.url)("@techstark/opencv-js") as CV & { onRuntimeInitialized?: () => void; then?: (cb: () => void) => void }
    const ready = (cv: CV) => typeof cv.DICT_4X4_50 === "number"
    if (ready(m)) return resolve({ cv: m })
    if (m instanceof Promise) return void (m as unknown as Promise<CV>).then((cv) => resolve({ cv }))
    m.onRuntimeInitialized = () => resolve({ cv: m })
  })
  return loading
}
