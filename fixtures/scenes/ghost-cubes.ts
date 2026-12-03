import { keyframes, lookAt, poseOf, still } from "@tangible/core/testing"
import { preset } from "@tangible/core"
import { cubeMarkers, K, marker, type SceneCase } from "./common.js"

/** Ghost use case: chemistry cubes. Six-face objects on a surface; flipping a cube changes its face, bringing two together is `near`. */
const Z = 0.03
const a = keyframes([{ t: 0, pose: poseOf([0, 0, Z]) }, { t: 2000, pose: poseOf([0, 0, Z]) }, { t: 2600, pose: poseOf([0, 0, Z], [1, 0, 0], Math.PI / 2) }])
const b = keyframes([
  { t: 0, pose: poseOf([0.17, 0, Z]) }, { t: 4000, pose: poseOf([0.17, 0, Z]) }, { t: 5000, pose: poseOf([0.09, 0, Z]) },
  { t: 6000, pose: poseOf([0.09, 0, Z]) }, { t: 6500, pose: poseOf([0.09, 0, Z], [0, 0, 1], Math.PI / 2) },
  { t: 8000, pose: poseOf([0.09, 0, Z], [0, 0, 1], Math.PI / 2) }, { t: 8500, pose: poseOf([0.17, 0, Z], [0, 0, 1], Math.PI / 2) },
])

export const ghostCubes: SceneCase = {
  scene: {
    name: "ghost-cubes", description: "Two six-face cubes on a surface seen from above: flip one, bring the other next to it, turn it, separate",
    intrinsics: K, camera: preset("overhead"), fps: 30, durationMs: 10500, noisePx: 0.3, seed: 25,
    cameraPose: still(lookAt([0, 0, 0.45], [0, 0, 0], [0, 1, 0])),
    things: { mat: still(poseOf([-0.25, 0.12, 0])), a, b },
  },
  registry: {
    version: 1,
    objects: [{ id: "a", markers: cubeMarkers(1) }, { id: "b", markers: cubeMarkers(7) }],
    references: [{ id: "mat", markers: [marker(20, 0.06)] }],
  },
  expect: [
    { name: "faceChanged", object: "a", fromMs: 2000, toMs: 3800, where: (e) => e.name === "faceChanged" && e.from === "+z" && e.to === "+y" },
    { name: "near", object: "b", fromMs: 4000, toMs: 6000 },
    { name: "rotated", object: "b", fromMs: 6500, toMs: 8000 },
    { name: "apart", object: "b", fromMs: 8000, toMs: 10500 },
  ],
  forbid: [{ name: "faceChanged", object: "b" }, { name: "disappear", object: "a" }],
  // With realism the hand truly hides cube a for ~0.7 s while flipping it, so `disappear` is correct there.
  // The flip must still be reported (faceChanged across the loss, core continuity rule).
  realismAllows: ["disappear"],
}
