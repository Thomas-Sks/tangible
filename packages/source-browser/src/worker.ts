/// <reference lib="webworker" />
import { createMarkerDetector, type MarkerDetector } from "./detector.js"
import { loadOpenCv } from "./opencv.js"
import type { FromWorker, ToWorker } from "./protocol.js"

const post = (m: FromWorker) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m)
let detector: MarkerDetector | null = null

self.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const msg = ev.data
  try {
    if (msg.type === "init") {
      const { cv } = await loadOpenCv()
      detector = createMarkerDetector(cv, { dictionary: msg.dictionary })
      post({ type: "ready" })
    } else if (msg.type === "frame" && detector) {
      const t0 = performance.now()
      const markers = detector.detect({ data: new Uint8ClampedArray(msg.buffer), width: msg.width, height: msg.height })
      post({ type: "detections", seq: msg.seq, markers, ms: performance.now() - t0 })
    }
  } catch (e) {
    post({ type: "error", message: e instanceof Error ? e.message : String(e) })
  }
}
