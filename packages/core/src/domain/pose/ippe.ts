import { project, undistortNormalized, type Intrinsics } from "../camera/camera.js"
import * as mat3 from "../math/mat3.js"
import * as pose from "../math/pose.js"
import * as quat from "../math/quat.js"
import * as vec3 from "../math/vec3.js"
import type { Mat3, Pose, Pt, Vec3 } from "../math/types.js"

/**
 * Marker frame: x to the right, y up, z toward the viewer (normal of the printed face),
 * origin at the centre. Corner order matches ArucoDetector: top-left, top-right,
 * bottom-right, bottom-left.
 */
export function markerCorners(side: number): readonly [Vec3, Vec3, Vec3, Vec3] {
  const h = side / 2
  return [[-h, h, 0], [h, h, 0], [h, -h, 0], [-h, -h, 0]]
}

export interface PoseCandidate {
  /** Pose of the marker frame in the camera frame (OpenCV axes). */
  readonly pose: Pose
  /** RMS reprojection error in pixels against the detected corners. */
  readonly error: number
}

type Quad = readonly [Pt, Pt, Pt, Pt]

/** Solve A x = b by Gaussian elimination with partial pivoting. Returns null if singular. */
function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r
    if (Math.abs(a[p]![c]!) < 1e-14) return null
    ;[a[c], a[p]] = [a[p]!, a[c]!]
    ;[b[c], b[p]] = [b[p]!, b[c]!]
    for (let r = c + 1; r < n; r++) {
      const f = a[r]![c]! / a[c]![c]!
      for (let k = c; k < n; k++) a[r]![k]! -= f * a[c]![k]!
      b[r]! -= f * b[c]!
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!
    for (let k = r + 1; k < n; k++) s -= a[r]![k]! * x[k]!
    x[r] = s / a[r]![r]!
  }
  return x
}

/** Homography (h33 = 1) mapping model plane points (X, Y) to normalized image points. */
function homography(model: readonly Pt[], image: readonly Pt[]): number[] | null {
  const a: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const [X, Y] = model[i]!
    const [x, y] = image[i]!
    a.push([X, Y, 1, 0, 0, 0, -x * X, -x * Y]); b.push(x)
    a.push([0, 0, 0, X, Y, 1, -y * X, -y * Y]); b.push(y)
  }
  return solveLinear(a, b)
}

/** Intersection of the diagonals of a quad: the image of the square centre. */
function diagonalIntersection(q: Quad): Pt | null {
  const [p0, p1, p2, p3] = q
  const d1: Pt = [p2[0] - p0[0], p2[1] - p0[1]]
  const d2: Pt = [p3[0] - p1[0], p3[1] - p1[1]]
  const den = d1[0] * d2[1] - d1[1] * d2[0]
  if (Math.abs(den) < 1e-14) return null
  const t = ((p1[0] - p0[0]) * d2[1] - (p1[1] - p0[1]) * d2[0]) / den
  return [p0[0] + t * d1[0], p0[1] + t * d1[1]]
}

/** Minimal rotation taking +z to the unit vector u. */
function rotationFromZ(u: Vec3): Mat3 {
  const axis = vec3.cross([0, 0, 1], u)
  const s = vec3.norm(axis)
  if (s < 1e-12) return mat3.identity
  return quat.toMat3(quat.fromAxisAngle(axis, Math.atan2(s, u[2])))
}

/**
 * Least-squares translation for a fixed rotation, using all four corners.
 * With normalized corners (x, y) and rows r1, r2, r3 of R: x (r3.X + tz) = r1.X + tx and the same for y.
 */
function fitTranslation(rotation: Mat3, model: readonly Vec3[], norm: Quad): Vec3 | null {
  const ata = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  const atb = [0, 0, 0]
  const add = (row: [number, number, number], rhs: number) => {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) ata[i * 3 + j]! += row[i]! * row[j]!
      atb[i]! += row[i]! * rhs
    }
  }
  for (let i = 0; i < 4; i++) {
    const X = model[i]!
    const [x, y] = norm[i]!
    const rx = mat3.mulVec(rotation, X) // R X
    add([1, 0, -x], x * rx[2] - rx[0])
    add([0, 1, -y], y * rx[2] - rx[1])
  }
  const inv = mat3.inverse(ata as unknown as Mat3)
  return inv ? mat3.mulVec(inv, atb as unknown as Vec3) : null
}

function rms(k: Intrinsics, p: Pose, side: number, pixels: Quad): number {
  let sum = 0
  const model = markerCorners(side)
  for (let i = 0; i < 4; i++) {
    const proj = project(k, pose.apply(p, model[i]!))
    if (!proj) return Number.POSITIVE_INFINITY
    const dx = proj[0] - pixels[i]![0]
    const dy = proj[1] - pixels[i]![1]
    sum += dx * dx + dy * dy
  }
  return Math.sqrt(sum / 4)
}

/**
 * Both pose solutions of a planar square marker (IPPE, Collins and Bartoli).
 * Steps: undistort, rotate to the canonical view where the centre lies on the optical axis,
 * take the Jacobian of the homography at the centre, 2x2 SVD, two solutions differing by the
 * sign of the tilt direction. Returns candidates sorted by reprojection error, or an empty
 * array for degenerate input.
 */
export function markerPoseCandidates(corners: Quad, side: number, k: Intrinsics): readonly PoseCandidate[] {
  const norm = corners.map((c) => undistortNormalized(k, c)) as unknown as Quad
  const centre = diagonalIntersection(norm)
  if (!centre) return []
  const u = vec3.normalize([centre[0], centre[1], 1])
  const rv = rotationFromZ(u)
  const rvT = mat3.transpose(rv)

  const canon = norm.map(([x, y]) => {
    const d = mat3.mulVec(rvT, [x, y, 1])
    return [d[0] / d[2], d[1] / d[2]] as Pt
  })
  const model = markerCorners(side).map((c) => [c[0], c[1]] as Pt)
  const h = homography(model, canon)
  if (!h) return []

  // Jacobian of the mapping at the centre; the centre maps to (0, 0) in the canonical view.
  const [h11, h12, , h21, h22] = h as [number, number, number, number, number]
  const a = h11, b = h12, c = h21, d = h22

  // 2x2 SVD: J = Rot(phi) diag(s1, s2) Rot(theta), s2 may be negative.
  const E = (a + d) / 2, F = (a - d) / 2, G = (c + b) / 2, H = (c - b) / 2
  const Q = Math.hypot(E, H), R = Math.hypot(F, G)
  const s1 = Q + R, s2 = Q - R
  if (s1 < 1e-12) return []
  const a1 = Math.atan2(G, F), a2 = Math.atan2(H, E)
  const theta = (a2 - a1) / 2, phi = (a2 + a1) / 2
  const [cp, sp, ct, st] = [Math.cos(phi), Math.sin(phi), Math.cos(theta), Math.sin(theta)]
  // U = Rot(phi), Vt = Rot(theta), V = Vt^T. Second column of V is (st, ct).
  const U = [cp, -sp, sp, cp] as const
  const Vt = [ct, -st, st, ct] as const
  const ratio = s2 / s1
  // A' = U diag(1, ratio) Vt
  const dv = [Vt[0], Vt[1], ratio * Vt[2], ratio * Vt[3]] as const
  const A = [
    U[0] * dv[0] + U[1] * dv[2], U[0] * dv[1] + U[1] * dv[3],
    U[2] * dv[0] + U[3] * dv[2], U[2] * dv[1] + U[3] * dv[3],
  ] as const
  const sinTilt = Math.sqrt(Math.max(0, 1 - ratio * ratio))
  const tz = 1 / s1

  const out: PoseCandidate[] = []
  for (const sign of [1, -1]) {
    const rb0 = sign * sinTilt * st
    const rb1 = sign * sinTilt * ct
    const r1: Vec3 = [A[0], A[2], rb0]
    const r2: Vec3 = [A[1], A[3], rb1]
    const r3 = vec3.cross(r1, r2)
    const rc: Mat3 = [r1[0], r2[0], r3[0], r1[1], r2[1], r3[1], r1[2], r2[2], r3[2]]
    const rot = mat3.mul(rv, rc)
    const rotation = quat.fromMat3(rot)
    // Start from the translation along the centre ray, then refine it against all four corners.
    const position = fitTranslation(rot, markerCorners(side), norm) ?? mat3.mulVec(rv, [0, 0, tz])
    const p: Pose = { position, rotation }
    // Marker normal must face the camera.
    const normal = quat.rotate(rotation, [0, 0, 1])
    if (vec3.dot(normal, position) >= 0) continue
    out.push({ pose: p, error: rms(k, p, side, corners) })
  }
  return out.sort((x, y) => x.error - y.error)
}
