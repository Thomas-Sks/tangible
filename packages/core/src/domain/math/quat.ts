import type { Mat3, Quat, Vec3 } from "./types.js"

export const identity: Quat = [0, 0, 0, 1]

export const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export const conjugate = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]
export function normalize(q: Quat): Quat {
  const n = Math.hypot(q[0], q[1], q[2], q[3])
  return n === 0 ? identity : [q[0] / n, q[1] / n, q[2] / n, q[3] / n]
}
export const dot = (a: Quat, b: Quat): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
/** Flip sign so that the result lies in the same hemisphere as `ref`. */
export const align = (q: Quat, ref: Quat): Quat => (dot(q, ref) < 0 ? [-q[0], -q[1], -q[2], -q[3]] : q)

export function fromAxisAngle(axis: Vec3, angle: number): Quat {
  const n = Math.hypot(axis[0], axis[1], axis[2])
  if (n === 0) return identity
  const s = Math.sin(angle / 2) / n
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}
/** Total rotation angle in [0, PI], independent of axis. */
export function angle(q: Quat): number {
  const w = Math.min(1, Math.abs(normalize(q)[3]))
  return 2 * Math.acos(w)
}
export function rotate(q: Quat, v: Vec3): Vec3 {
  const p = mul(mul(q, [v[0], v[1], v[2], 0]), conjugate(q))
  return [p[0], p[1], p[2]]
}
export function toMat3(q: Quat): Mat3 {
  const [x, y, z, w] = normalize(q)
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ]
}
export function fromMat3(m: Mat3): Quat {
  const t = m[0] + m[4] + m[8]
  let q: Quat
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2
    q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2
    q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2
    q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2
    q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]
  }
  return normalize(q)
}
export function slerp(a: Quat, b: Quat, t: number): Quat {
  const bb = align(b, a)
  const d = Math.min(1, dot(a, bb))
  if (d > 0.9995) return normalize([a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t, a[2] + (bb[2] - a[2]) * t, a[3] + (bb[3] - a[3]) * t])
  const th = Math.acos(d)
  const s = Math.sin(th)
  const wa = Math.sin((1 - t) * th) / s
  const wb = Math.sin(t * th) / s
  return normalize([wa * a[0] + wb * bb[0], wa * a[1] + wb * bb[1], wa * a[2] + wb * bb[2], wa * a[3] + wb * bb[3]])
}
