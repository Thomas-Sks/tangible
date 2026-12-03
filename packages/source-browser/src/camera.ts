import { intrinsicsFromFov, type DetectionFrame, type DetectionInput, type Intrinsics, type Unsubscribe } from "@tangible/core"
import type { FromWorker, ToWorker } from "./protocol.js"

export interface BrowserCameraOptions {
  /** "environment" (rear) by default. "user" is the front camera: displayed mirrored, detected unmirrored. */
  readonly facingMode?: "environment" | "user"
  readonly width?: number
  readonly height?: number
  readonly dictionary?: string
  /** Calibrated intrinsics for this resolution. Otherwise estimated from `hfovDeg` (lower confidence, R13.2). */
  readonly intrinsics?: Intrinsics
  /** Horizontal field of view used when no calibration is given. Default 65 degrees (typical phone main camera). */
  readonly hfovDeg?: number
  /** Supply your own video element (for example to display it). One is created otherwise. */
  readonly video?: HTMLVideoElement
  /** Time source in ms; defaults to performance.now. */
  readonly now?: () => number
  /**
   * Use this video stream instead of the local camera, for example a phone camera received over WebRTC,
   * a canvas capture or a video file. Called on start().
   */
  readonly stream?: () => Promise<MediaStream>
  /** Called when the video size changes (for example a phone turned from portrait to landscape). */
  readonly onResize?: (k: Intrinsics) => void
  /** Called with detection timing, for devtools. */
  readonly onStats?: (s: { readonly detectMs: number; readonly fps: number }) => void
}

export interface BrowserCamera extends DetectionInput {
  readonly video: HTMLVideoElement
  /** True for the front camera: the display should be mirrored; detections are never mirrored. */
  readonly mirrored: boolean
  intrinsics(): Intrinsics | null
}

/**
 * DetectionInput adapter: camera frames -> OpenCV.js ArucoDetector in a Web Worker -> corner detections.
 * Keeps at most one frame in flight so latency stays bounded on slow devices (frames are dropped, not queued).
 */
export function browserCamera(opts: BrowserCameraOptions = {}): BrowserCamera {
  const listeners = new Set<(f: DetectionFrame) => void>()
  const video = opts.video ?? document.createElement("video")
  video.playsInline = true
  video.muted = true
  video.setAttribute("playsinline", "")
  const now = opts.now ?? (() => performance.now())
  let worker: Worker | null = null
  let stream: MediaStream | null = null
  let running = false
  let inFlight: { seq: number; t: number; k: Intrinsics } | null = null
  let seq = 0
  let k: Intrinsics | null = null
  let canvas: OffscreenCanvas | HTMLCanvasElement | null = null
  let ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null
  let frames = 0
  let fpsT = 0

  const loop = () => {
    if (!running) return
    if (k && video.videoWidth && video.videoHeight && (video.videoWidth !== k.width || video.videoHeight !== k.height)) setSize()
    if (!inFlight && video.readyState >= 2 && worker && k && ctx) {
      const w = video.videoWidth, h = video.videoHeight
      ctx.drawImage(video, 0, 0, w, h)
      const img = ctx.getImageData(0, 0, w, h)
      inFlight = { seq: ++seq, t: now(), k }
      const msg: ToWorker = { type: "frame", seq: inFlight.seq, width: w, height: h, buffer: img.data.buffer }
      worker.postMessage(msg, [img.data.buffer])
    }
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(loop)
    else requestAnimationFrame(loop)
  }

  /** (Re)compute intrinsics and the capture canvas for the current video size. */
  function setSize() {
    const w = video.videoWidth, h = video.videoHeight
    if (opts.intrinsics && opts.intrinsics.width === w && opts.intrinsics.height === h) k = opts.intrinsics
    else {
      // The field of view belongs to the long side of the sensor, whatever the orientation.
      const est = intrinsicsFromFov(Math.max(w, h), Math.min(w, h), opts.hfovDeg ?? 65)
      k = { ...est, width: w, height: h, cx: w / 2, cy: h / 2 }
    }
    canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h })
    ctx = canvas.getContext("2d", { willReadFrequently: true }) as typeof ctx
    inFlight = null
    opts.onResize?.(k)
  }

  return {
    video,
    mirrored: opts.facingMode === "user",
    intrinsics: () => k,
    subscribe(cb): Unsubscribe { listeners.add(cb); return () => { listeners.delete(cb) } },
    async start() {
      if (running) return
      if (opts.stream) stream = await opts.stream()
      else {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera API unavailable: use HTTPS (or localhost) and a recent browser.")
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: opts.facingMode ?? "environment", width: { ideal: opts.width ?? 1280 }, height: { ideal: opts.height ?? 720 } },
        })
      }
      video.srcObject = stream
      await video.play()
      // A remote stream may need a moment before its first frame gives the size.
      for (let i = 0; i < 100 && (!video.videoWidth || !video.videoHeight); i++) await new Promise((r) => setTimeout(r, 50))
      setSize()
      worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
      await new Promise<void>((resolve, reject) => {
        worker!.onmessage = (ev: MessageEvent<FromWorker>) => {
          const m = ev.data
          if (m.type === "ready") resolve()
          else if (m.type === "error") reject(new Error(m.message))
          else if (m.type === "detections" && inFlight && m.seq === inFlight.seq) {
            const frame: DetectionFrame = { t: inFlight.t, intrinsics: inFlight.k, markers: m.markers }
            inFlight = null
            frames++
            const tNow = now()
            if (tNow - fpsT >= 1000) { opts.onStats?.({ detectMs: m.ms, fps: (frames * 1000) / (tNow - fpsT) }); frames = 0; fpsT = tNow }
            for (const cb of [...listeners]) cb(frame)
          }
        }
        const init: ToWorker = { type: "init", dictionary: opts.dictionary ?? "DICT_4X4_50" }
        worker!.postMessage(init)
      })
      running = true
      fpsT = now()
      loop()
    },
    stop() {
      running = false
      worker?.terminate(); worker = null
      stream?.getTracks().forEach((t) => t.stop()); stream = null
      inFlight = null
    },
  }
}
