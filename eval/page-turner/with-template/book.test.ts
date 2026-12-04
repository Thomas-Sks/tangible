import { describe, expect, it } from "vitest"
import { loadRegistry } from "@tangible/core"
import { sceneFromJson, synthesize } from "@tangible/core/testing"
import { bookRegistryJson, pages, type Frame } from "./book.js"

const registry = loadRegistry(bookRegistryJson)

function frames(opts: { kf: { t: number; angleDeg: number; z?: number }[]; dur: number; noise?: number; realism?: boolean; eyeZ?: number; present?: [number, number][] }): Frame[] {
  const scene = sceneFromJson({
    name: "book", camera: { mobility: "fixed", reference: "none" }, durationMs: opts.dur, fps: 30,
    noisePx: opts.noise ?? 0.3, seed: 7,
    cameraPath: [{ t: 0, eye: [0, 0, opts.eyeZ ?? 0.4], target: [0, 0, 0], up: [0, 1, 0] }],
    things: { book: { keyframes: opts.kf.map((k) => ({ t: k.t, position: [0, 0, k.z ?? 0], axis: [1, 0, 0], angleDeg: k.angleDeg })), ...(opts.present ? { present: opts.present } : {}) } },
    ...(opts.realism ? { realism: {} } : {}),
  })
  const fx = synthesize(scene, registry)
  return fx.frames.map((f) => ({
    t: f.t,
    intrinsics: { fx: fx.header.intrinsics.fx, fy: fx.header.intrinsics.fy, cx: fx.header.intrinsics.cx, cy: fx.header.intrinsics.cy, width: fx.header.intrinsics.width, height: fx.header.intrinsics.height },
    markers: f.markers.map((m) => ({ id: m.id, corners: m.corners.map((p) => [p[0], p[1]]) as unknown as Frame["markers"][0]["corners"] })),
  }))
}
const flip = (t0: number, t1: number, from: number, to: number) => [{ t: t0, angleDeg: from }, { t: (t0 + t1) / 2, angleDeg: (from + to) / 2, z: 0.03 }, { t: t1, angleDeg: to }]

describe("pages", () => {
  it("no event when nothing flips, no frames, or empty frames", () => {
    expect(pages([])).toEqual([])
    expect(pages(frames({ kf: [{ t: 0, angleDeg: 0 }], dur: 3000 }))).toEqual([])
    expect(pages(frames({ kf: [{ t: 0, angleDeg: 180 }], dur: 3000 }))).toEqual([])
  })
  it("A -> B is page 1, then B -> A back to 0", () => {
    const f = frames({ kf: [{ t: 0, angleDeg: 0 }, { t: 2000, angleDeg: 0 }, ...flip(2000, 3000, 0, 180), { t: 6000, angleDeg: 180 }, ...flip(6000, 7000, 180, 360), { t: 10000, angleDeg: 360 }], dur: 10000 })
    const ev = pages(f)
    expect(ev.map((e) => e.page)).toEqual([1, 0])
    expect(ev[0]!.t).toBeGreaterThan(2000)
    expect(ev[0]!.t).toBeLessThan(4000)
    expect(ev[1]!.t).toBeGreaterThan(6000)
  })
  it("starting on B defines the state; flip to A goes back (page -1)", () => {
    const ev = pages(frames({ kf: [{ t: 0, angleDeg: 180 }, { t: 2000, angleDeg: 180 }, ...flip(2000, 3000, 180, 360)], dur: 6000 }))
    expect(ev.map((e) => e.page)).toEqual([-1])
  })
  it("handles hand occlusion (realism) during flips", () => {
    const ev = pages(frames({ kf: [{ t: 0, angleDeg: 0 }, ...flip(2000, 2500, 0, 180), { t: 5000, angleDeg: 180 }], dur: 6000, realism: true }))
    expect(ev.map((e) => e.page)).toEqual([1])
  })
  it("hidden up to 1 s on the same face: no change", () => {
    const f = frames({ kf: [{ t: 0, angleDeg: 0 }], dur: 6000, present: [[0, 2000], [3000, 6000]] })
    expect(pages(f)).toEqual([])
  })
  it("hidden 1 s during a flip still counts once", () => {
    const f = frames({ kf: [{ t: 0, angleDeg: 0 }, { t: 2000, angleDeg: 0 }, { t: 2100, angleDeg: 180 }], dur: 6000, present: [[0, 2000], [3000, 6000]] })
    expect(pages(f).map((e) => e.page)).toEqual([1])
  })
  it("a single spurious frame of the other face does not turn the page", () => {
    const f = frames({ kf: [{ t: 0, angleDeg: 0 }], dur: 4000 })
    const alt = frames({ kf: [{ t: 0, angleDeg: 180 }], dur: 4000 })
    f[60] = { ...f[60]!, markers: alt[60]!.markers }
    expect(pages(f)).toEqual([])
    const g = frames({ kf: [{ t: 0, angleDeg: 0 }], dur: 4000 })
    g[60] = { ...g[60]!, markers: [] }
    g[61] = { ...g[61]!, markers: alt[61]!.markers }
    expect(pages(g)).toEqual([])
  })
  it("a stray marker with another id is ignored", () => {
    const f = frames({ kf: [{ t: 0, angleDeg: 0 }], dur: 3000 })
    const stray = { id: 9, corners: [[10, 10], [60, 10], [60, 60], [10, 60]] as Frame["markers"][0]["corners"] }
    expect(pages(f.map((x) => ({ ...x, markers: [...x.markers, stray] })))).toEqual([])
    const g = frames({ kf: [{ t: 0, angleDeg: 0 }, ...flip(1000, 1500, 0, 180), { t: 4000, angleDeg: 180 }], dur: 4000 })
    expect(pages(g.map((x) => ({ ...x, markers: [...x.markers, stray] }))).map((e) => e.page)).toEqual([1])
  })
  it("very grazing / tiny card never changes page", () => {
    // Card tilted to 85 deg (about x, near edge-on) on A, then on B side: no flip.
    const f = frames({ kf: [{ t: 0, angleDeg: 0 }, { t: 1000, angleDeg: 0 }, { t: 1500, angleDeg: 80 }, { t: 3000, angleDeg: 80 }, { t: 3500, angleDeg: 0 }], dur: 5000 })
    expect(pages(f)).toEqual([])
    const tiny = frames({ kf: [{ t: 0, angleDeg: 0 }, { t: 2000, angleDeg: 0 }, ...flip(2000, 2500, 0, 180), { t: 4000, angleDeg: 180 }], dur: 5000, eyeZ: 6 })
    expect(pages(tiny)).toEqual([])
  })
  it("is deterministic and pure", () => {
    const f = frames({ kf: [{ t: 0, angleDeg: 0 }, ...flip(1000, 1500, 0, 180), { t: 4000, angleDeg: 180 }], dur: 4000 })
    expect(pages(f)).toEqual(pages(f))
  })
})
