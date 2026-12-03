import type { Pt, Vec3 } from "../math/types.js"

export interface Intrinsics {
  readonly fx: number
  readonly fy: number
  readonly cx: number
  readonly cy: number
  readonly width: number
  readonly height: number
  /** OpenCV order: k1, k2, p1, p2, k3. Missing entries are zero. */
  readonly dist: readonly number[]
  /** 'estimated' (field of view guess) caps event confidence. */
  readonly source: "calibrated" | "estimated"
}

/** Intrinsics from a horizontal field of view, no distortion (R13 fallback). */
export function intrinsicsFromFov(width: number, height: number, hfovDeg: number): Intrinsics {
  const f = width / 2 / Math.tan((hfovDeg * Math.PI) / 360)
  return { fx: f, fy: f, cx: width / 2, cy: height / 2, width, height, dist: [], source: "estimated" }
}

/** Pixel to normalized image coordinates without distortion correction. */
const toNormalized = (k: Intrinsics, p: Pt): Pt => [(p[0] - k.cx) / k.fx, (p[1] - k.cy) / k.fy]

function distort(k: Intrinsics, x: number, y: number): Pt {
  const [k1 = 0, k2 = 0, p1 = 0, p2 = 0, k3 = 0] = k.dist
  const r2 = x * x + y * y
  const radial = 1 + k1 * r2 + k2 * r2 * r2 + k3 * r2 * r2 * r2
  return [
    x * radial + 2 * p1 * x * y + p2 * (r2 + 2 * x * x),
    y * radial + p1 * (r2 + 2 * y * y) + 2 * p2 * x * y,
  ]
}

/** Project a camera-frame point to pixels (with distortion). Returns null behind the camera. */
export function project(k: Intrinsics, p: Vec3): Pt | null {
  if (p[2] <= 1e-9) return null
  const [xd, yd] = distort(k, p[0] / p[2], p[1] / p[2])
  return [k.fx * xd + k.cx, k.fy * yd + k.cy]
}

/** Pixel to undistorted normalized coordinates (x/z, y/z). Iterative inverse of the model. */
export function undistortNormalized(k: Intrinsics, px: Pt, iterations = 20): Pt {
  const [xd, yd] = toNormalized(k, px)
  let x = xd
  let y = yd
  for (let i = 0; i < iterations; i++) {
    const [dx, dy] = distort(k, x, y)
    x -= dx - xd
    y -= dy - yd
  }
  return [x, y]
}

/** Area of a polygon in pixels (shoelace). */
export function polygonArea(pts: readonly Pt[]): number {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!
    const n = pts[(i + 1) % pts.length]!
    a += p[0] * n[1] - n[0] * p[1]
  }
  return Math.abs(a) / 2
}

/** Apparent size: polygon area over image area, in [0, 1]. */
export const apparentSize = (k: Intrinsics, pts: readonly Pt[]): number =>
  polygonArea(pts) / (k.width * k.height)
