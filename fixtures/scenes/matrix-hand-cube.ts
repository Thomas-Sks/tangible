import { preset, type Pose, type Vec3 } from "@tangible/core"
import { keyframes, lookAt, poseOf, still } from "@tangible/core/testing"
import { deg, K, cubeMarkers, type SceneCase } from "./common.js"

/** Mobile hand-held camera orbits a cube with a marker on each face; one face is partly hidden. */
const centre: Vec3 = [0, 0, 0.3]
const orbit = keyframes(Array.from({ length: 17 }, (_, i) => {
  const phi = deg(-90 + (180 * i) / 16)
  const pos: Vec3 = [centre[0] + 0.35 * Math.cos(phi), centre[1] + 0.35 * Math.sin(phi), centre[2] + 0.1]
  return { t: i * 500, pose: lookAt(pos, centre, [0, 0, 1]) as Pose }
}))
export const matrixHandCube: SceneCase = {
  scene: {
    name: "matrix-hand-cube", description: "Mobile hand camera around a six-face cube, partly occluded",
    intrinsics: K, camera: preset("handheld"), fps: 30, durationMs: 8000, noisePx: 0.3, seed: 15,
    cameraPose: orbit, things: { cube: still(poseOf(centre)) }, gravityWorld: [0, 0, -1],
    occlusions: [{ marker: 3, fromMs: 1500, toMs: 2500 }],
  },
  registry: { version: 1, objects: [{ id: "cube", markers: cubeMarkers(1) }] },
  expect: [
    { name: "appear", object: "cube" },
    { name: "faceChanged", object: "cube", fromMs: 1500, toMs: 3500, where: (e) => e.name === "faceChanged" && e.from === "-y" && e.to === "+x" },
    { name: "faceChanged", object: "cube", fromMs: 5000, toMs: 8000, where: (e) => e.name === "faceChanged" && e.from === "+x" && e.to === "+y" },
  ],
  forbid: [{ name: "disappear" }, { name: "moved" }, { name: "tilted" }],
}
