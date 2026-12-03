import { quat, preset, type Pose } from "@tangible/core"
import { keyframes, lookAt, still } from "@tangible/core/testing"
import { K, marker, type SceneCase } from "./common.js"

/**
 * Ghost use case: a combination dial on a door (escape game). The player turns a paper dial by hand in quarter
 * turns: right, right, left. The dial is never still while turned, so it uses the core's `rotated` step mode.
 */
const facing = quat.fromAxisAngle([1, 0, 0], Math.PI / 2) // marker normal points at the camera (-y)
const dial = (deg: number): Pose => ({ position: [0.15, -0.01, 1.2], rotation: quat.mul(facing, quat.fromAxisAngle([0, 0, 1], (deg * Math.PI) / 180)) })

export const ghostDial: SceneCase = {
  scene: {
    name: "ghost-dial", description: "Escape-game combination dial on a door: hand-turned in quarter turns, never still",
    intrinsics: K, camera: preset("front"), fps: 30, durationMs: 7000, noisePx: 0.3, seed: 26,
    cameraPose: still(lookAt([0, -0.6, 1.2], [0, 0, 1.2], [0, 0, 1])),
    things: {
      door: still({ position: [-0.15, 0, 1.2], rotation: facing }),
      dial: keyframes([
        { t: 0, pose: dial(0) }, { t: 1000, pose: dial(0) }, { t: 2000, pose: dial(-90) }, { t: 3000, pose: dial(-180) },
        { t: 4000, pose: dial(-180) }, { t: 5000, pose: dial(-90) }, { t: 7000, pose: dial(-90) },
      ]),
    },
  },
  registry: {
    version: 1,
    objects: [{ id: "dial", markers: [marker(1, 0.06)] }],
    references: [{ id: "door", markers: [marker(10, 0.1)] }],
  },
  thresholds: { rotated: { mode: "step", angleDeg: 90 } },
  rules: [{ id: "click", when: { event: "rotated", object: "dial" }, then: { emit: "dial-click" } }],
  ruleExpect: [{ name: "dial-click", fromMs: 1000, toMs: 2400 }],
  expect: [
    { name: "rotated", object: "dial", fromMs: 1000, toMs: 2200, where: (e) => e.name === "rotated" && e.twistDeg < 0 },
    { name: "rotated", object: "dial", fromMs: 2000, toMs: 3200, where: (e) => e.name === "rotated" && e.twistDeg < 0 },
    { name: "rotated", object: "dial", fromMs: 4000, toMs: 5200, where: (e) => e.name === "rotated" && e.twistDeg > 0 },
  ],
  forbid: [{ name: "rotated", toMs: 1000 }, { name: "rotated", fromMs: 5300 }, { name: "moved" }, { name: "faceChanged" }],
  check: (events) => {
    const n = events.filter((e) => e.name === "rotated").length
    return n === 3 ? null : `expected exactly 3 quarter-turn steps, got ${n}`
  },
}
