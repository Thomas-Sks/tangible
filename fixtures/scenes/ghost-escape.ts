import { keyframes, lookAt, poseOf, still, type PoseFn } from "@tangible/core/testing"
import { preset, quat } from "@tangible/core"
import { K, marker, type SceneCase } from "./common.js"

/** Ghost use case: escape game. Hand-held camera with gravity, scattered objects, a door reference with a zone, rules. */
const toward = quat.fromAxisAngle([1, 0, 0], Math.PI / 2)
const door = [0, 2, 1.2] as const
const camera: PoseFn = keyframes([
  { t: 0, pose: lookAt([0, 0.6, 1.4], [...door], [0, 0, 1]) },
  { t: 6500, pose: lookAt([0, 0.6, 1.4], [...door], [0, 0, 1]) },
  { t: 7500, pose: lookAt([0, 0.6, 1.4], [-0.6, 1.3, 0.9], [0, 0, 1]) },
  { t: 12000, pose: lookAt([0, 0.6, 1.4], [-0.6, 1.3, 0.9], [0, 0, 1]) },
])
const key: PoseFn = keyframes([
  { t: 0, pose: { position: [0.5, 1.4, 1.1], rotation: toward } },
  { t: 3000, pose: { position: [0.5, 1.4, 1.1], rotation: toward } },
  { t: 5000, pose: { position: [0.02, 1.9, 1.2], rotation: toward } },
  { t: 6500, pose: { position: [0.02, 1.9, 1.2], rotation: toward } },
])
const lever: PoseFn = keyframes([
  { t: 0, pose: poseOf([-0.6, 1.3, 0.9]) }, { t: 9000, pose: poseOf([-0.6, 1.3, 0.9]) },
  { t: 9500, pose: poseOf([-0.6, 1.3, 0.9], [1, 0, 0], 0.9) },
])

export const ghostEscape: SceneCase = {
  scene: {
    name: "ghost-escape", description: "Escape game: carry an item to the door zone (rule unlocks), tilt a lever while the door is out of view",
    intrinsics: K, camera: preset("handheld"), fps: 30, durationMs: 12000, noisePx: 0.3, seed: 23,
    cameraPose: camera, gravityWorld: [0, 0, -1],
    things: { door: still({ position: [...door], rotation: toward }), key, lever },
  },
  registry: {
    version: 1,
    objects: [{ id: "key", markers: [marker(1, 0.08)] }, { id: "lever", markers: [marker(2, 0.08)] }],
    references: [{
      id: "door", markers: [marker(10, 0.15), marker(11, 0.15, { position: [0.3, 0, 0], rotation: [0, 0, 0, 1] })],
      zones: [{ id: "lock", shape: "box", center: [0, 0, 0.1], halfExtents: [0.1, 0.1, 0.1] }],
    }],
  },
  rules: [{ id: "open-door", when: { event: "enterZone", object: "key" }, then: { emit: "unlock", payload: { door: "door" } } }],
  ruleExpect: [{ name: "unlock", fromMs: 4000, toMs: 7000 }],
  expect: [
    { name: "appear", object: "key" },
    { name: "enterZone", object: "key", fromMs: 4000, toMs: 7000, where: (e) => "zone" in e && e.zone === "lock" },
    { name: "appear", object: "lever" },
    { name: "tilted", object: "lever", fromMs: 9000, toMs: 12000, where: (e) => e.name === "tilted" && e.relativeTo === "gravity" },
  ],
  forbid: [
    { name: "tilted", object: "lever", toMs: 9000 }, { name: "moved", object: "lever", toMs: 9000 },
    { name: "rotated", object: "lever", toMs: 9000 }, { name: "uncertain", object: "lever", toMs: 9000 },
  ],
}
