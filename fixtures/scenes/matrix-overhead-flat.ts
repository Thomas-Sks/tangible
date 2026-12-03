import { preset } from "@tangible/core"
import { keyframes, lookAt, poseOf, still, type PoseFn } from "@tangible/core/testing"
import { deg, K, marker, type SceneCase } from "./common.js"

/** Fixed camera above, markers flat. A reference marker, one object moved, spun, approached by another, lifted and put down. */
const a: PoseFn = keyframes([
  { t: 0, pose: poseOf([0, 0, 0]) }, { t: 1500, pose: poseOf([0, 0, 0]) }, { t: 2000, pose: poseOf([0.1, 0, 0]) },
  { t: 4000, pose: poseOf([0.1, 0, 0]) }, { t: 4500, pose: poseOf([0.1, 0, 0], [0, 0, 1], deg(60)) },
  { t: 9500, pose: poseOf([0.1, 0, 0], [0, 0, 1], deg(60)) }, { t: 9800, pose: poseOf([0.1, 0, 0.1], [0, 0, 1], deg(60)) },
  { t: 10500, pose: poseOf([0.1, 0, 0.1], [0, 0, 1], deg(60)) }, { t: 10800, pose: poseOf([0.1, 0, 0], [0, 0, 1], deg(60)) },
])
const b: PoseFn = keyframes([
  { t: 0, pose: poseOf([0.3, 0, 0]) }, { t: 5000, pose: poseOf([0.3, 0, 0]) }, { t: 5500, pose: poseOf([0.17, 0, 0]) },
  { t: 7500, pose: poseOf([0.17, 0, 0]) }, { t: 8000, pose: poseOf([0.3, 0, 0]) },
])

export const matrixOverheadFlat: SceneCase = {
  scene: {
    name: "matrix-overhead-flat", description: "Fixed camera above, markers flat on a surface",
    intrinsics: K, camera: preset("overhead"), fps: 30, durationMs: 13000, noisePx: 0.3, seed: 11,
    cameraPose: still(lookAt([0, 0, 0.55], [0, 0, 0], [0, 1, 0])),
    things: { ref: still(poseOf([-0.25, 0.1, 0])), a, b },
  },
  registry: {
    version: 1,
    objects: [{ id: "a", markers: [marker(1)] }, { id: "b", markers: [marker(2)] }],
    references: [{ id: "ref", markers: [marker(10, 0.08)], surfaces: [{ id: "top", size: [0.8, 0.5], contactDistance: 0.01 }] }],
  },
  expect: [
    { name: "appear", object: "a" }, { name: "appear", object: "b" },
    { name: "moved", object: "a", fromMs: 2000, toMs: 3000 },
    { name: "rotated", object: "a", fromMs: 4500, toMs: 5500 },
    { name: "near", object: "b", fromMs: 5000, toMs: 6500 },
    { name: "apart", object: "b", fromMs: 7500, toMs: 9000 },
    { name: "liftedFrom", object: "a", fromMs: 9500, toMs: 10500, where: (e) => "surface" in e && e.surface === "top" },
    { name: "placedOn", object: "a", fromMs: 10500, toMs: 12500 },
  ],
  forbid: [{ name: "uncertain" }, { name: "ambiguous", where: (e) => e.name === "ambiguous" && e.about !== "focus" }, { name: "disappear" }],
}
