// Hidden acceptance test, identical for both arms. Self-contained: own projection, own PRNG, no template import.
import { describe, expect, it } from "vitest"
import { pages, type Frame } from "./src/book"

type V = [number, number, number]
const K = { fx: 1000, fy: 1000, cx: 640, cy: 360, width: 1280, height: 720 }
let seed = 1
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd())

// Rotation helpers (axis-angle -> matrix)
const rot = (ax: V, a: number): number[][] => {
  const n = Math.hypot(...ax), [x, y, z] = ax.map((v) => v / n) as V, c = Math.cos(a), s = Math.sin(a), C = 1 - c
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]]
}
const mul = (A: number[][], B: number[][]) => A.map((r) => B[0]!.map((_, j) => r.reduce((s, v, k) => s + v * B[k]![j]!, 0)))
const ap = (R: number[][], p: V): V => R.map((r) => r[0]! * p[0] + r[1]! * p[1] + r[2]! * p[2]) as V

// Camera looks straight down (z into the desk). Card pose: position in camera frame, rotation, which face is up.
// A marker facing the camera: its own z points to the camera; corners TL,TR,BR,BL in marker frame (x right, y down as seen).
function cornersOf(pos: V, R: number[][], side: number, noise: number): Frame["markers"][0]["corners"] | null {
  const h = side / 2
  // Marker frame: x right, y up the printed marker, z out of the face; TL, TR, BR, BL as printed.
  const local: V[] = [[-h, h, 0], [h, h, 0], [h, -h, 0], [-h, -h, 0]]
  const out: [number, number][] = []
  for (const l of local) {
    const p = ap(R, l); const q: V = [p[0] + pos[0], p[1] + pos[1], p[2] + pos[2]]
    if (q[2] <= 0.05) return null
    const u = K.fx * q[0] / q[2] + K.cx + noise * gauss(), v = K.fy * q[1] / q[2] + K.cy + noise * gauss()
    if (u < 0 || v < 0 || u > K.width || v > K.height) return null
    out.push([u, v])
  }
  // Visible only if the face looks towards the camera, and not too grazing for a detector.
  const n = ap(R, [0, 0, 1]); const ray = pos.map((x) => x / Math.hypot(...pos)) as V
  const cos = -(n[0] * ray[0] + n[1] * ray[1] + n[2] * ray[2])
  if (cos < 0.12) return null
  return out as Frame["markers"][0]["corners"]
}

interface Step { until: number; face: "A" | "B" | "hidden"; tilt?: number; spin?: number; dist?: number; x?: number }
/** Build a session: per time span, which face is up (card flat on the desk), optional tilt (rad), spin, distance. */
function session(steps: Step[], opts: { noise?: number; drop?: number; stray?: boolean; glitchAt?: number[] } = {}): Frame[] {
  const frames: Frame[] = []
  const end = steps[steps.length - 1]!.until
  for (let t = 0; t < end; t += 1000 / 30) {
    const s = steps.find((x) => t < x.until)!
    const markers: Frame["markers"] = []
    if (s.face !== "hidden" && rnd() > (opts.drop ?? 0.03)) {
      // Face A up: marker frame aligned so its z points up to the camera. Face B up: card flipped about y.
      const flipped = s.face === "B"
      let R = rot([1, 0, 0], Math.PI) // marker z towards camera (camera z looks down)
      R = mul(rot([0, 0, 1], s.spin ?? 0.3), R)
      R = mul(rot([1, 0.2, 0], s.tilt ?? 0.1), R)
      const pos: V = [s.x ?? 0.02, 0.01, s.dist ?? 0.5]
      const c = cornersOf(pos, R, 0.06, opts.noise ?? 0.4)
      if (c) markers.push({ id: flipped ? 4 : 3, corners: c })
    }
    if (opts.glitchAt?.some((g) => Math.abs(g - t) < 17) && markers[0]) markers[0] = { ...markers[0], id: markers[0].id === 3 ? 4 : 3 }
    if (opts.stray) {
      const c = cornersOf([-0.12, -0.05, 0.55], rot([1, 0, 0], Math.PI), 0.05, 0.4)
      if (c) markers.push({ id: 17, corners: c })
    }
    frames.push({ t: Math.round(t), intrinsics: K, markers })
  }
  return frames
}
const pageSeq = (ev: { page: number }[]) => ev.map((e) => e.page)

describe("physical book: acceptance", () => {
  it("1. two clean flips forward then one back", () => {
    seed = 11
    const ev = pages(session([{ until: 2000, face: "A" }, { until: 2600, face: "hidden" }, { until: 5000, face: "B" }, { until: 5600, face: "hidden" }, { until: 8000, face: "A" }, { until: 8600, face: "hidden" }, { until: 11000, face: "B" }]))
    expect(pageSeq(ev)).toEqual([1, 0, 1])
  })
  it("2. starting on face B is the start state (no event)", () => {
    seed = 12
    expect(pages(session([{ until: 3000, face: "B" }]))).toEqual([])
  })
  it("3. hand hides the card ~1 s and it comes back on the same face: no page change", () => {
    seed = 13
    expect(pages(session([{ until: 2000, face: "A" }, { until: 3000, face: "hidden" }, { until: 6000, face: "A" }]))).toEqual([])
  })
  it("4. a single misdetected frame of the other face does not turn the page", () => {
    seed = 14
    expect(pages(session([{ until: 6000, face: "A" }], { glitchAt: [2000, 4000] }))).toEqual([])
  })
  it("5. a stray marker with another id is ignored", () => {
    seed = 15
    expect(pageSeq(pages(session([{ until: 2000, face: "A" }, { until: 2500, face: "hidden" }, { until: 5000, face: "B" }], { stray: true })))).toEqual([1])
  })
  it("6. heavy noise (1.2 px) and 15 % dropped frames: still exactly the real flips", () => {
    seed = 16
    expect(pageSeq(pages(session([{ until: 2000, face: "A" }, { until: 2500, face: "hidden" }, { until: 5000, face: "B" }, { until: 5500, face: "hidden" }, { until: 8000, face: "A" }], { noise: 1.2, drop: 0.15 })))).toEqual([1, 0])
  })
  it("7. the other face seen only at a very grazing angle (80 degrees) or tiny and far (3 m) does not turn the page", () => {
    seed = 17
    const grazing = session([{ until: 2000, face: "A" }, { until: 2500, face: "hidden" }, { until: 4500, face: "B", tilt: 1.4 }, { until: 5000, face: "hidden" }, { until: 7000, face: "A" }])
    const far = session([{ until: 2000, face: "A" }, { until: 2500, face: "hidden" }, { until: 4500, face: "B", dist: 3 }, { until: 5000, face: "hidden" }, { until: 7000, face: "A" }])
    expect(pageSeq(pages(grazing))).toEqual([])
    expect(pageSeq(pages(far))).toEqual([])
  })
  it("8. flip timing: the event comes within 700 ms after the new face is shown", () => {
    seed = 18
    const ev = pages(session([{ until: 2000, face: "A" }, { until: 2500, face: "hidden" }, { until: 5000, face: "B" }]))
    expect(ev).toHaveLength(1)
    expect(ev[0]!.t).toBeGreaterThanOrEqual(2500)
    expect(ev[0]!.t).toBeLessThanOrEqual(3200)
  })
  it("9. a tilted, spinning card (30 degrees, turned) still flips correctly", () => {
    seed = 19
    expect(pageSeq(pages(session([{ until: 2000, face: "A", tilt: 0.5, spin: 1.2 }, { until: 2500, face: "hidden" }, { until: 5000, face: "B", tilt: 0.5, spin: 2.5 }])))).toEqual([1])
  })
})
