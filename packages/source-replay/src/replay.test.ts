import { describe, expect, it } from "vitest"
import { loadRegistry, type DetectionInput } from "@tangible/core"
import { lookAt, poseOf, still, synthesize } from "@tangible/core/testing"
import { detectionInputContract } from "./contract.js"
import { recordSource, replaySource, VirtualClock } from "./index.js"

const registry = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }] })
const fixture = synthesize({
  name: "contract", intrinsics: { fx: 900, fy: 900, cx: 640, cy: 360, width: 1280, height: 720, dist: [], source: "calibrated" },
  camera: { mobility: "fixed", reference: "none" }, fps: 30, durationMs: 1000,
  cameraPose: still(lookAt([0, 0, 0.5], [0, 0, 0], [0, 1, 0])), things: { a: still(poseOf([0, 0, 0])) },
}, registry)

describe("replaySource", () => {
  detectionInputContract(() => replaySource(fixture))

  it("advances the virtual clock to each frame and flushes after the end", async () => {
    const clock = new VirtualClock()
    const ticks: number[] = []
    clock.every(250, () => ticks.push(clock.now()))
    await replaySource(fixture, clock, 500).start()
    expect(ticks).toEqual([250, 500, 750, 1000, 1250, 1500])
  })

  it("paced playback waits the recorded gap between frames (scaled by speed) and delivers the same frames", async () => {
    const waits: number[] = []
    const got: number[] = []
    const src = replaySource(fixture, new VirtualClock(), 0, { sleep: async (ms) => { waits.push(ms) }, speed: 2 })
    src.subscribe((f) => got.push(f.t))
    await src.start()
    const ts = fixture.frames.map((f) => f.t)
    expect(got).toEqual(ts)
    expect(waits).toEqual(ts.map((t, i) => (i === 0 ? 0 : (t - ts[i - 1]!) / 2)))
  })

  it("paced playback stops between frames when stop() is called", async () => {
    let n = 0
    const src = replaySource(fixture, undefined, 0, { sleep: async () => {} })
    src.subscribe(() => { if (++n === 3) src.stop() })
    await src.start()
    expect(n).toBe(3)
  })

  it("is restartable: start() after the end or after stop() replays from frame 0 on a monotonic timeline", async () => {
    const clock = new VirtualClock()
    const src = replaySource(fixture, clock, 500)
    const got: number[] = []
    src.subscribe((f) => got.push(f.t))
    await src.start()
    const first = [...got]
    expect(first).toEqual(fixture.frames.map((f) => f.t))
    got.length = 0
    await src.start()
    expect(got).toHaveLength(first.length)
    const base = got[0]! - first[0]!
    expect(base).toBeGreaterThanOrEqual(first.at(-1)! + 500)
    expect(got.map((t) => t - base)).toEqual(first)
    expect(clock.now()).toBeGreaterThanOrEqual(got.at(-1)!)
    // stop() mid-run, then start() again
    got.length = 0
    let n = 0
    const src2 = replaySource(fixture, undefined, 0, { sleep: async () => {} })
    src2.subscribe((f) => { got.push(f.t); if (++n === 2) src2.stop() })
    await src2.start()
    expect(got).toHaveLength(2)
    got.length = 0
    await src2.start()
    expect(got).toHaveLength(fixture.frames.length)
  })

  it("a second start() while running joins the run instead of delivering twice", async () => {
    const src = replaySource(fixture, undefined, 0, { sleep: async () => {} })
    let n = 0
    src.subscribe(() => n++)
    await Promise.all([src.start(), src.start()])
    expect(n).toBe(fixture.frames.length)
  })

  it("recordSource flags a mid-session intrinsics change (a fixture has a single header)", async () => {
    const other = { ...fixture, frames: fixture.frames.slice(0, 2) }
    const k2 = { ...fixture.header.intrinsics, width: 720, height: 1280 }
    const src = replaySource(other)
    const wrapped: DetectionInput = { ...src, subscribe: (cb) => src.subscribe((f, ) => cb(f.t > 0 ? { ...f, intrinsics: k2 } : f)) }
    const rec = recordSource(wrapped, fixture.header)
    rec.input.subscribe(() => {})
    await rec.input.start()
    expect(rec.intrinsicsChanged()).toBe(true)
    const ok = recordSource(replaySource(fixture), fixture.header)
    ok.input.subscribe(() => {})
    await ok.input.start()
    expect(ok.intrinsicsChanged()).toBe(false)
  })

  it("recordSource round-trips what it saw", async () => {
    const rec = recordSource(replaySource(fixture), fixture.header)
    rec.input.subscribe(() => {})
    await rec.input.start()
    expect(rec.fixture().frames).toEqual(fixture.frames)
  })
})
