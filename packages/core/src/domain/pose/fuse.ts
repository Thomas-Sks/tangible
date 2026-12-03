import * as quat from "../math/quat.js"
import type { Pose, Quat, Vec3 } from "../math/types.js"

export interface Weighted { readonly pose: Pose; readonly weight: number }

/** Weighted fusion of several estimates of the same pose: weighted mean position, weighted quaternion average. */
export function fusePoses(items: readonly Weighted[]): Pose {
  if (items.length === 0) throw new Error("fusePoses: no input")
  if (items.length === 1) return items[0]!.pose
  const total = items.reduce((s, i) => s + i.weight, 0) || 1
  const pos: [number, number, number] = [0, 0, 0]
  const ref = items.reduce((b, i) => (i.weight > b.weight ? i : b)).pose.rotation
  const q: [number, number, number, number] = [0, 0, 0, 0]
  for (const { pose, weight } of items) {
    const w = weight / total
    for (let a = 0; a < 3; a++) pos[a]! += pose.position[a]! * w
    const r = quat.align(pose.rotation, ref)
    for (let a = 0; a < 4; a++) q[a]! += r[a]! * w
  }
  return { position: pos as unknown as Vec3, rotation: quat.normalize(q as unknown as Quat) }
}
