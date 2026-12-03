import { pose, quat, preset, type Pose } from "@tangible/core"
import { keyframes, poseOf, still, lookAt, type PoseFn } from "@tangible/core/testing"
import { deg, K, marker, type SceneCase } from "./common.js"

/** Mobile head camera, no reference. An item is held in front and spun; another item stays on a wall while the head drifts. */
const camera: PoseFn = keyframes([
  { t: 0, pose: lookAt([0, -0.5, 1.5], [0, 1, 1.5], [0, 0, 1]) },
  { t: 5000, pose: lookAt([0.3, -0.5, 1.5], [0.3, 1, 1.5], [0, 0, 1]) },
])
const facing = quat.fromAxisAngle([1, 0, 0], Math.PI)
const spin = keyframes([
  { t: 0, pose: poseOf([0, 0, 0]) }, { t: 1500, pose: poseOf([0, 0, 0]) }, { t: 2000, pose: poseOf([0, 0, 0], [0, 0, 1], deg(90)) },
])
const held: PoseFn = (t) => {
  const c = camera(t)!
  const s = spin(t)!
  const local: Pose = { position: [0, 0, 0.4], rotation: quat.mul(facing, s.rotation) }
  return pose.compose(c, local)
}
export const matrixHeadHeld: SceneCase = {
  scene: {
    name: "matrix-head-held", description: "Mobile head camera, object held in hand and rotated, no reference",
    intrinsics: K, camera: preset("egocentric"), fps: 30, durationMs: 5000, noisePx: 0.3, seed: 14,
    cameraPose: camera,
    things: { held, wallItem: still({ position: [0.7, 1.0, 1.5], rotation: quat.fromAxisAngle([1, 0, 0], Math.PI / 2) }) },
  },
  registry: { version: 1, objects: [{ id: "held", markers: [marker(1, 0.06)] }, { id: "wallItem", markers: [marker(2, 0.1)] }] },
  expect: [
    { name: "appear", object: "held" },
    { name: "focus", object: "held", fromMs: 300, toMs: 1000 },
    { name: "rotated", object: "held", fromMs: 2000, toMs: 3500 },
  ],
  forbid: [{ name: "moved" }, { name: "liftedFrom" }, { name: "placedOn" }, { name: "focus", object: "wallItem" }, { name: "uncertain" }],
  check: (_e, _f, absoluteAt) => ([...absoluteAt.values()].some(Boolean) ? "absolute events must stay disabled with a mobile camera and no reference" : null),
}
