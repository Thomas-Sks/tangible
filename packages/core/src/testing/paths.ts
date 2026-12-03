import * as quat from "../domain/math/quat.js"
import * as vec3 from "../domain/math/vec3.js"
import type { Pose, Vec3 } from "../domain/math/types.js"

/** A pose that changes over time. `null` means "not present in the scene at this time". */
export type PoseFn = (tMs: number) => Pose | null

export const still = (p: Pose): PoseFn => () => p

export interface Key { readonly t: number; readonly pose: Pose }

/** Piecewise interpolation between keyframes (lerp position, slerp rotation), held before and after. */
export function keyframes(keys: readonly Key[]): PoseFn {
  const ks = [...keys].sort((a, b) => a.t - b.t)
  return (t) => {
    const first = ks[0]!, last = ks[ks.length - 1]!
    if (t <= first.t) return first.pose
    if (t >= last.t) return last.pose
    let i = 0
    while (ks[i + 1]!.t < t) i++
    const a = ks[i]!, b = ks[i + 1]!
    const u = (t - a.t) / (b.t - a.t)
    return { position: vec3.lerp(a.pose.position, b.pose.position, u), rotation: quat.slerp(a.pose.rotation, b.pose.rotation, u) }
  }
}

/** Present only during [from, to). */
export const during = (fn: PoseFn, from: number, to: number): PoseFn => (t) => (t >= from && t < to ? fn(t) : null)

/**
 * Camera pose in the world (OpenCV axes: x right, y down, z forward) looking from `eye` to `target`.
 * `upHint` is whichever world direction should appear as "up" in the image; any direction works.
 */
export function lookAt(eye: Vec3, target: Vec3, upHint: Vec3): Pose {
  const f = vec3.normalize(vec3.sub(target, eye))
  const down0 = vec3.scale(upHint, -1)
  const down = vec3.normalize(vec3.sub(down0, vec3.scale(f, vec3.dot(down0, f))))
  const right = vec3.cross(down, f)
  const m = [right[0], down[0], f[0], right[1], down[1], f[1], right[2], down[2], f[2]] as const
  return { position: eye, rotation: quat.fromMat3(m) }
}

/** Pose with position and an axis-angle rotation, convenient to describe scenes. */
export const poseOf = (position: Vec3, axis: Vec3 = [0, 0, 1], angleRad = 0): Pose => ({
  position,
  rotation: quat.fromAxisAngle(axis, angleRad),
})
