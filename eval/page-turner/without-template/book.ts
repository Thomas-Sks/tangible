export interface Frame {
  t: number
  intrinsics: { fx: number; fy: number; cx: number; cy: number; width: number; height: number }
  markers: { id: number; corners: [[number, number], [number, number], [number, number], [number, number]] }[]
}
export type PageEvent = { t: number; page: number }

const FACE_A = 3
const FACE_B = 4
const CONFIRM = 3 // consecutive reliable observations of the new face
const MAX_GAP_MS = 500 // a run of observations is broken by a longer gap
const MIN_SIDE_PX = 14 // sqrt(area) below this: too small/far
const MIN_FORESHORTEN = 0.35 // area / mean side^2 below this: too grazing

type Corners = Frame['markers'][number]['corners']

/** Quad quality: returns false for tiny, grazing, degenerate or non-convex quads. */
function reliable(c: Corners): boolean {
  let cross = 0
  let sign = 0
  let sideSum = 0
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], d = c[(i + 2) % 4]
    if (![a[0], a[1]].every(Number.isFinite)) return false
    const z = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])
    if (z === 0) return false
    if (sign === 0) sign = Math.sign(z)
    else if (Math.sign(z) !== sign) return false
    sideSum += Math.hypot(b[0] - a[0], b[1] - a[1])
    cross += a[0] * b[1] - b[0] * a[1]
  }
  const area = Math.abs(cross) / 2
  const side = sideSum / 4
  if (side === 0) return false
  if (Math.sqrt(area) < MIN_SIDE_PX) return false
  return area / (side * side) >= MIN_FORESHORTEN
}

export function pages(frames: Frame[]): PageEvent[] {
  const out: PageEvent[] = []
  const sorted = [...frames].sort((a, b) => a.t - b.t)
  let face: number | null = null
  let page = 0
  let cand: number | null = null
  let run = 0
  let lastObs = -Infinity

  for (const f of sorted) {
    const seen = new Set<number>()
    for (const m of f.markers) {
      if ((m.id === FACE_A || m.id === FACE_B) && reliable(m.corners)) seen.add(m.id)
    }
    // none, or both faces at once (impossible for one card): no information
    if (seen.size !== 1) continue
    const id = [...seen][0]
    if (face === null) {
      face = id
      continue
    }
    if (f.t - lastObs > MAX_GAP_MS) { cand = null; run = 0 }
    lastObs = f.t
    if (id === face) { cand = null; run = 0; continue }
    if (cand === id) run++
    else { cand = id; run = 1 }
    if (run >= CONFIRM) {
      page += id === FACE_B ? 1 : -1
      face = id
      cand = null
      run = 0
      out.push({ t: f.t, page })
    }
  }
  return out
}
