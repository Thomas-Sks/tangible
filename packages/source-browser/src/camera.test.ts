import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { DetectionFrame } from "@tangible/core"
import { browserCamera, type CameraStatus } from "./camera.js"

/** Browser APIs mocked: a controllable video track, a video element and an echo worker. */
class FakeTrack extends EventTarget {
  readyState = "live"
  muted = false
  label = ""
  constructor(public settings: Record<string, unknown> = {}) { super() }
  getSettings() { return this.settings }
  stop() { this.readyState = "ended" }
  setMuted(m: boolean) { this.muted = m; this.dispatchEvent(new Event(m ? "mute" : "unmute")) }
}
const streamOf = (t: FakeTrack) => ({ getVideoTracks: () => [t], getTracks: () => [t] }) as unknown as MediaStream

class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null
  onerror: unknown = null
  onmessageerror: unknown = null
  postMessage(m: { type: string; seq?: number }) {
    if (m.type === "init") queueMicrotask(() => this.onmessage?.({ data: { type: "ready" } }))
    if (m.type === "frame") queueMicrotask(() => this.onmessage?.({ data: { type: "detections", seq: m.seq, markers: [], ms: 1 } }))
  }
  terminate() {}
}

describe("browserCamera", () => {
  let video: Record<string, unknown>
  let clock: number
  let track: FakeTrack
  let doc: EventTarget & { visibilityState: string; createElement(): unknown }

  beforeEach(() => {
    clock = 0
    video = { videoWidth: 1280, videoHeight: 720, readyState: 4, play: async () => {}, setAttribute() {}, srcObject: null }
    track = new FakeTrack()
    doc = Object.assign(new EventTarget(), { visibilityState: "visible", createElement: () => video })
    vi.stubGlobal("document", doc)
    vi.stubGlobal("Worker", FakeWorker)
    vi.stubGlobal("OffscreenCanvas", class { constructor(public width: number, public height: number) {} getContext() { return { drawImage() {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) } } })
  })
  afterEach(() => vi.unstubAllGlobals())

  const make = (extra: Parameters<typeof browserCamera>[0] = {}) => {
    const statuses: [CameraStatus, string | undefined][] = []
    const cam = browserCamera({ video: video as unknown as HTMLVideoElement, stream: async () => streamOf(track), now: () => clock, onStatus: (s, d) => statuses.push([s, d]), ...extra })
    return { cam, statuses }
  }
  const tick = async (n = 5) => { for (let i = 0; i < n; i++) { clock += 40; await new Promise((r) => setTimeout(r, 40)) } }

  it("mirroring follows the camera actually opened, not the one requested", async () => {
    track.settings = { facingMode: "user" }
    const a = make({ facingMode: "environment" })
    await a.cam.start(); a.cam.stop()
    expect(a.cam.mirrored).toBe(true)
    track.settings = { facingMode: "environment" }
    const b = make({ facingMode: "user" })
    await b.cam.start(); b.cam.stop()
    expect(b.cam.mirrored).toBe(false)
    track.settings = {}; track.label = "Back Camera"
    const c = make({ facingMode: "user" })
    await c.cam.start(); c.cam.stop()
    expect(c.cam.mirrored).toBe(false)
    track.label = ""
    const d = make({ facingMode: "user" })
    expect(d.cam.mirrored).toBe(true) // requested, before start
    await d.cam.start(); d.cam.stop()
    expect(d.cam.mirrored).toBe(true) // fallback: nothing known
  })

  it("a muted video track pauses detection and unmute resumes it", async () => {
    const { cam, statuses } = make()
    const frames: DetectionFrame[] = []
    cam.subscribe((f) => frames.push(f))
    await cam.start()
    await tick()
    expect(cam.status()).toBe("running")
    expect(frames.length).toBeGreaterThan(0)
    track.setMuted(true)
    expect(cam.status()).toBe("paused")
    expect(statuses.at(-1)).toEqual(["paused", "Camera muted"])
    const n = frames.length
    await tick()
    expect(frames.length).toBe(n)
    track.setMuted(false)
    expect(cam.status()).toBe("running")
    await tick()
    expect(frames.length).toBeGreaterThan(n)
    cam.stop()
  })

  it("stays paused on return to the foreground while the track is still muted", async () => {
    const { cam } = make()
    await cam.start()
    track.setMuted(true)
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"))
    doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange"))
    expect(cam.status()).toBe("paused")
    track.setMuted(false)
    expect(cam.status()).toBe("running")
    cam.stop()
  })

  it("recomputes intrinsics when the resolution changes and frames carry the current ones", async () => {
    const { cam } = make()
    const frames: DetectionFrame[] = []
    cam.subscribe((f) => frames.push(f))
    await cam.start()
    await tick()
    expect(cam.intrinsics()?.width).toBe(1280)
    video.videoWidth = 720; video.videoHeight = 1280
    await tick()
    const k = cam.intrinsics()!
    expect([k.width, k.height, k.cx, k.cy]).toEqual([720, 1280, 360, 640])
    expect(frames.at(-1)!.intrinsics).toEqual(k)
    expect(frames.some((f) => f.intrinsics.width === 1280)).toBe(true)
    cam.stop()
  })

  it("keeps detecting when the video stops presenting frames to requestVideoFrameCallback (hidden or throttled video)", async () => {
    video.requestVideoFrameCallback = () => 0 // never calls back, like a video that is not rendered
    const { cam } = make()
    const frames: DetectionFrame[] = []
    cam.subscribe((f) => frames.push(f))
    await cam.start()
    await tick(4)
    const before = frames.length
    await tick(10)
    expect(frames.length).toBeGreaterThan(before)
    cam.stop()
  })

  it("restarts a video that the browser paused (for example while the app plays sound)", async () => {
    let plays = 0
    video.play = async () => { plays++; video.paused = false }
    const { cam } = make()
    await cam.start()
    await tick(2)
    const p0 = plays
    video.paused = true
    await tick(10)
    expect(plays).toBeGreaterThan(p0)
    expect(video.paused).toBe(false)
    cam.stop()
  })

  it("reopens the camera when the image stops advancing although the track looks live", async () => {
    let opened = 0
    video.currentTime = 1
    const { cam, statuses } = make({ stream: async () => { opened++; return streamOf(new FakeTrack()) } })
    await cam.start()
    await tick(5)
    expect(opened).toBe(1)
    await tick(80) // 3.2 s with currentTime frozen
    expect(statuses.some(([s, d]) => s === "recovering" && d === "Camera image frozen")).toBe(true)
    expect(opened).toBeGreaterThan(1)
    cam.stop()
  })
})

