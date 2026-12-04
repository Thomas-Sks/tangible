import { intrinsicsFromFov, type DetectionFrame, type DetectionInput, type Intrinsics, type MarkerDetection, type Pt, type Unsubscribe } from "@tangible/core"
import type { FromWorker, ToWorker } from "./protocol.js"

export type CameraStatus = "idle" | "starting" | "running" | "paused" | "recovering" | "stopped" | "failed"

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
  /**
   * Width of the image given to the detector, pixels (default 640). The camera image is scaled down before
   * detection, then corners are scaled back to full resolution. Lower is faster; markers must stay above ~20 px.
   */
  readonly detectWidth?: number
  /** Called when the video size changes (for example a phone turned from portrait to landscape). */
  readonly onResize?: (k: Intrinsics) => void
  /** Called with detection timing, for devtools. */
  readonly onStats?: (s: { readonly detectMs: number; readonly fps: number }) => void
  /** Every state change, including recoveries. The app should tell the user when the status is not "running". */
  readonly onStatus?: (s: CameraStatus, detail?: string) => void
  /** Load timeout of the detector (OpenCV.js is large), ms. Default 45 000. */
  readonly initTimeoutMs?: number
}

export interface BrowserCamera extends DetectionInput {
  readonly video: HTMLVideoElement
  /**
   * True for the front camera: the display should be mirrored; detections are never mirrored.
   * Taken from the camera actually opened (track settings, then label) once started; before that, from the requested facingMode.
   */
  readonly mirrored: boolean
  intrinsics(): Intrinsics | null
  status(): CameraStatus
  /** Test hook: kill the detector worker to check that the camera recovers. */
  crashDetectorForTest(): void
}

const REPLY_TIMEOUT_MS = 1500
/** An image that does not advance for this long, while the track looks live, means a frozen camera: reopen it. */
const FROZEN_MS = 3000
/** Fallback tick when requestVideoFrameCallback does not call back (video hidden, throttled or paused). */
const FALLBACK_MS = 120
const MAX_RESTARTS = 3

/**
 * DetectionInput adapter: camera frames -> OpenCV.js ArucoDetector in a Web Worker -> corner detections.
 * - At most one frame in flight: on slow devices frames are dropped, not queued (bounded latency).
 * - Detection runs on a downscaled image (`detectWidth`); corners are returned in full-resolution pixels.
 * - start() is idempotent and stop() is safe at any time, including during start: the camera never stays on.
 * - Failures are never silent: worker errors and stalls restart the detector (up to 3 times), lost camera
 *   tracks and background/foreground changes are handled, and every change is reported through onStatus.
 */
export function browserCamera(opts: BrowserCameraOptions = {}): BrowserCamera {
  const listeners = new Set<(f: DetectionFrame) => void>()
  const video = opts.video ?? document.createElement("video")
  video.playsInline = true
  video.muted = true
  video.setAttribute("playsinline", "")
  const now = opts.now ?? (() => performance.now())
  const detectWidth = opts.detectWidth ?? 640
  let worker: Worker | null = null
  let stream: MediaStream | null = null
  let state: CameraStatus = "idle"
  let starting: Promise<void> | null = null
  let generation = 0 // bumps on stop(): any async work from an older generation cleans up after itself
  let inFlight: { seq: number; t: number; k: Intrinsics; scale: number; sentAt: number } | null = null
  let seq = 0
  let restarts = 0
  let stalls = 0
  let k: Intrinsics | null = null
  let scale = 1
  let canvas: OffscreenCanvas | HTMLCanvasElement | null = null
  let ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null
  let frames = 0
  let fpsT = 0
  let mirrored = opts.facingMode === "user"
  let muted = false // the video track is temporarily muted (camera taken by another app, phone call, ...)

  const setState = (s: CameraStatus, detail?: string) => { state = s; opts.onStatus?.(s, detail) }

  function setSize(): void {
    const w = video.videoWidth, h = video.videoHeight
    if (opts.intrinsics && opts.intrinsics.width === w && opts.intrinsics.height === h) k = opts.intrinsics
    else {
      // The field of view belongs to the long side of the sensor, whatever the orientation.
      const est = intrinsicsFromFov(Math.max(w, h), Math.min(w, h), opts.hfovDeg ?? 65)
      k = { ...est, width: w, height: h, cx: w / 2, cy: h / 2 }
    }
    scale = Math.min(1, detectWidth / Math.max(w, h))
    const dw = Math.round(w * scale), dh = Math.round(h * scale)
    canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(dw, dh) : Object.assign(document.createElement("canvas"), { width: dw, height: dh })
    ctx = canvas.getContext("2d", { willReadFrequently: true }) as typeof ctx
    inFlight = null
    opts.onResize?.(k)
  }

  function spawnWorker(gen: number): Promise<void> {
    worker?.terminate()
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
    worker = w
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The marker detector did not load in time (slow network?).")), opts.initTimeoutMs ?? 45_000)
      let ready = false
      const fail = (message: string) => {
        if (!ready) { clearTimeout(timer); reject(new Error(message)); return }
        void recover(gen, message)
      }
      w.onerror = (e) => { e.preventDefault?.(); fail(`Detector error: ${e.message || "worker failed to load"}`) }
      w.onmessageerror = () => fail("Detector sent an unreadable message")
      w.onmessage = (ev: MessageEvent<FromWorker>) => {
        const m = ev.data
        if (m.type === "ready") { ready = true; clearTimeout(timer); resolve(); return }
        if (m.type === "error") { fail(m.message); return }
        if (m.type === "detections" && inFlight && m.seq === inFlight.seq && gen === generation) {
          const f = inFlight
          inFlight = null
          stalls = 0
          const markers: MarkerDetection[] = f.scale === 1 ? m.markers : m.markers.map((d) => ({
            ...d, corners: d.corners.map(([x, y]) => [(x + 0.5) / f.scale - 0.5, (y + 0.5) / f.scale - 0.5] as Pt) as unknown as MarkerDetection["corners"],
          }))
          frames++
          const tNow = now()
          if (tNow - fpsT >= 1000) { opts.onStats?.({ detectMs: m.ms, fps: (frames * 1000) / (tNow - fpsT) }); frames = 0; fpsT = tNow }
          const frame: DetectionFrame = { t: f.t, intrinsics: f.k, markers }
          for (const cb of [...listeners]) cb(frame)
        }
      }
      const init: ToWorker = { type: "init", dictionary: opts.dictionary ?? "DICT_4X4_50" }
      w.postMessage(init)
    })
  }

  async function recover(gen: number, why: string): Promise<void> {
    if (gen !== generation || state === "recovering" || state === "stopped") return
    inFlight = null
    if (restarts >= MAX_RESTARTS) { setState("failed", `Detection stopped: ${why}`); return }
    restarts++
    setState("recovering", why)
    try {
      await spawnWorker(gen)
      if (gen === generation) setState(document.visibilityState === "hidden" || muted ? "paused" : "running", muted ? "Camera muted" : undefined)
    } catch (e) {
      if (gen === generation) setState("failed", (e as Error).message)
    }
  }

  async function acquire(): Promise<MediaStream> {
    if (opts.stream) return opts.stream()
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera API unavailable: use HTTPS (or localhost) and a recent browser.")
    return navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: opts.facingMode ?? "environment", width: { ideal: opts.width ?? 1280 }, height: { ideal: opts.height ?? 720 } },
    })
  }

  /** The camera that was really opened decides, not the one we asked for (the browser may fall back, a stream may come from elsewhere). */
  function detectMirrored(s: MediaStream): void {
    const track = s.getVideoTracks()[0]
    const facing = track?.getSettings?.().facingMode
    if (facing === "user" || facing === "environment") { mirrored = facing === "user"; return }
    const label = track?.label ?? ""
    if (/\b(front|user|facetime)\b/i.test(label)) mirrored = true
    else if (/\b(back|rear|environment)\b/i.test(label)) mirrored = false
    else mirrored = opts.facingMode === "user"
  }

  function watchTracks(s: MediaStream, gen: number): void {
    detectMirrored(s)
    muted = false
    for (const track of s.getVideoTracks()) {
      const onMute = () => {
        if (gen !== generation || state === "stopped" || state === "failed") return
        muted = true
        setState("paused", "Camera muted")
      }
      track.addEventListener("mute", onMute)
      track.addEventListener("unmute", () => {
        if (gen !== generation || !muted) return
        muted = false
        if (state !== "paused" || document.visibilityState === "hidden") return
        setState("running")
        void video.play().catch(() => {})
      })
      if (track.muted) onMute()
      track.addEventListener("ended", () => {
        if (gen !== generation || state === "stopped") return
        setState("recovering", "Camera lost")
        void reacquire(gen)
      })
    }
  }

  async function reacquire(gen: number): Promise<void> {
    try {
      const s = await acquire()
      if (gen !== generation) { s.getTracks().forEach((t) => t.stop()); return }
      stream?.getTracks().forEach((t) => t.stop())
      stream = s
      video.srcObject = s
      await video.play()
      watchTracks(s, gen)
      if (!muted) setState("running")
    } catch (e) {
      if (gen === generation) setState("failed", `Camera lost: ${(e as Error).message}`)
    }
  }

  const onVisibility = () => {
    if (state === "stopped" || state === "idle" || state === "failed") return
    if (document.visibilityState === "hidden") { setState("paused"); return }
    if (muted) { setState("paused", "Camera muted"); return }
    // iOS may end the camera while the page is in the background.
    const live = stream?.getVideoTracks().some((t) => t.readyState === "live")
    if (!live) { setState("recovering", "Camera resumed"); void reacquire(generation) }
    else { setState("running"); void video.play().catch(() => {}) }
  }

  let lastVideoTime = -1, lastAdvance = 0, scheduled = false
  const loop = () => {
    scheduled = false
    if (state === "stopped" || state === "idle" || state === "failed") return
    if (state === "running" && document.visibilityState !== "hidden") {
      // A browser may pause the video (sound starting on a phone, page layout): restart it instead of freezing.
      if (video.paused === true) void video.play().catch(() => {})
      // An image that stops advancing although the track looks live: reopen the camera.
      const vt = (video as { currentTime?: number }).currentTime
      if (typeof vt === "number") {
        if (vt !== lastVideoTime) { lastVideoTime = vt; lastAdvance = now() }
        else if (now() - lastAdvance > FROZEN_MS) { lastAdvance = now(); setState("recovering", "Camera image frozen"); void reacquire(generation) }
      }
    }
    if (state === "running" && k && video.videoWidth && video.videoHeight && (video.videoWidth !== k.width || video.videoHeight !== k.height)) setSize()
    // Watchdog: a detector that stops answering is restarted rather than silently stalling the session.
    if (inFlight && now() - inFlight.sentAt > REPLY_TIMEOUT_MS) {
      inFlight = null
      if (++stalls >= 3) { stalls = 0; void recover(generation, "Detector stopped answering") }
    }
    if (state === "running" && !inFlight && video.readyState >= 2 && worker && k && ctx && canvas) {
      const dw = canvas.width, dh = canvas.height
      ctx.drawImage(video, 0, 0, dw, dh)
      const img = ctx.getImageData(0, 0, dw, dh)
      inFlight = { seq: ++seq, t: now(), k, scale, sentAt: now() }
      const msg: ToWorker = { type: "frame", seq: inFlight.seq, width: dw, height: dh, buffer: img.data.buffer }
      worker.postMessage(msg, [img.data.buffer])
    }
    schedule()
  }
  /**
   * Next tick on the next video frame, with a timer as a fallback: requestVideoFrameCallback never calls back for a
   * video that is hidden or paused, and a loop that waits only for it stops for good (frozen camera).
   */
  function schedule(): void {
    if (scheduled) return
    scheduled = true
    let ran = false
    const run = () => { if (!ran) { ran = true; loop() } }
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }
    if (v.requestVideoFrameCallback && state === "running") { v.requestVideoFrameCallback(run); setTimeout(run, FALLBACK_MS) }
    else setTimeout(run, 33)
  }

  async function doStart(gen: number): Promise<void> {
    setState("starting")
    const s = await acquire()
    if (gen !== generation) { s.getTracks().forEach((t) => t.stop()); return } // stop() was called meanwhile
    stream = s
    video.srcObject = s
    await video.play()
    // A remote stream may need a moment before its first frame gives the size.
    for (let i = 0; i < 100 && (!video.videoWidth || !video.videoHeight); i++) await new Promise((r) => setTimeout(r, 50))
    if (gen !== generation) return
    setSize()
    watchTracks(s, gen)
    await spawnWorker(gen)
    if (gen !== generation) { worker?.terminate(); worker = null; return }
    document.addEventListener("visibilitychange", onVisibility)
    fpsT = now()
    setState(document.visibilityState === "hidden" ? "paused" : muted ? "paused" : "running", muted ? "Camera muted" : undefined)
    loop()
  }

  function teardown(): void {
    document.removeEventListener("visibilitychange", onVisibility)
    worker?.terminate(); worker = null
    stream?.getTracks().forEach((t) => t.stop()); stream = null
    video.srcObject = null
    inFlight = null
  }

  return {
    video,
    get mirrored() { return mirrored },
    intrinsics: () => k,
    status: () => state,
    crashDetectorForTest: () => { worker?.terminate() },
    subscribe(cb): Unsubscribe { listeners.add(cb); return () => { listeners.delete(cb) } },
    start() {
      if (starting) return starting
      if (state === "running" || state === "paused" || state === "recovering") return Promise.resolve()
      const gen = ++generation
      restarts = 0
      starting = doStart(gen).catch((e) => {
        if (gen === generation) { teardown(); setState("failed", (e as Error).message) }
        throw e
      }).finally(() => { starting = null })
      return starting
    },
    stop() {
      generation++
      teardown()
      starting = null
      setState("stopped")
    },
  }
}
