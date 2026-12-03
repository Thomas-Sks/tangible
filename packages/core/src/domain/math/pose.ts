import * as q from "./quat.js"
import * as v from "./vec3.js"
import type { Pose, Vec3 } from "./types.js"

export const identity: Pose = { position: [0, 0, 0], rotation: q.identity }

/** compose(a, b) applies b first, then a (a * b). */
export const compose = (a: Pose, b: Pose): Pose => ({
  position: v.add(a.position, q.rotate(a.rotation, b.position)),
  rotation: q.normalize(q.mul(a.rotation, b.rotation)),
})
export function invert(p: Pose): Pose {
  const r = q.conjugate(p.rotation)
  return { position: v.scale(q.rotate(r, p.position), -1), rotation: r }
}
export const apply = (p: Pose, pt: Vec3): Vec3 => v.add(p.position, q.rotate(p.rotation, pt))
/** Pose of `b` expressed in the frame of `a`, given both in a common frame. */
export const relative = (a: Pose, b: Pose): Pose => compose(invert(a), b)
