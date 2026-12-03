import { keyframes, lookAt, poseOf, still } from "@tangible/core/testing"
import { deg, K, marker, type SceneCase } from "./common.js"

/** Fixed camera at the side, low: a flat marker is seen at a grazing angle, then propped up toward the camera. Never invent an event. */
const flat = poseOf([0, 0, 0])
const propped = poseOf([0, 0, 0.03], [1, 0, 0], deg(50))
export const matrixSideGrazing: SceneCase = {
  scene: {
    name: "matrix-side-grazing", description: "Fixed side camera, grazing angles then a clear view",
    intrinsics: K, camera: { mobility: "fixed", reference: "none" }, fps: 30, durationMs: 7000, noisePx: 0.4, seed: 13,
    cameraPose: still(lookAt([0, -0.77, 0.2], [0, 0, 0], [0, 0, 1])),
    things: { a: keyframes([{ t: 0, pose: flat }, { t: 3500, pose: flat }, { t: 4000, pose: propped }]) },
  },
  registry: { version: 1, objects: [{ id: "a", markers: [marker(1, 0.08)] }] },
  expect: [{ name: "appear", object: "a", fromMs: 3500, minConfidence: 0.4 }, { name: "focus", object: "a", fromMs: 3500, minConfidence: 0.6 }],
  forbid: [{ name: "appear", toMs: 3500 }],
  check: (events) => {
    const early = events.filter((e) => e.t < 3500 && (e.name === "uncertain" || e.name === "ambiguous"))
    return early.length > 0 ? null : "expected uncertain or ambiguous while the marker is seen at a grazing angle"
  },
}
