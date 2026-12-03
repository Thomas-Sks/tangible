import { keyframes, lookAt, poseOf, still, type PoseFn } from "@tangible/core/testing"
import { preset, quat } from "@tangible/core"
import { K, marker, type SceneCase } from "./common.js"

/** Ghost use case: shelf inventory. Fixed front camera, vertical markers, two shelf boards, a rule that reports stock changes. */
const toward = quat.fromAxisAngle([1, 0, 0], Math.PI / 2)
const at = (x: number, z: number) => ({ position: [x, -0.15, z] as const, rotation: toward })
const n1: PoseFn = (t) => (t < 2000 ? null : keyframes([{ t: 2000, pose: at(0.1, 1.0) }, { t: 2300, pose: at(0.1, 1.0) }, { t: 3000, pose: at(0.1, 0.85) }])(t))
const u2: PoseFn = (t) => (t < 5000 ? at(0.25, 1.15) : keyframes([{ t: 5000, pose: at(0.25, 1.15) }, { t: 6000, pose: at(0.25, 1.25) }, { t: 6500, pose: at(0.25, 1.25) }, { t: 7000, pose: at(0.25, 1.5) }])(t))

export const ghostInventory: SceneCase = {
  scene: {
    name: "ghost-inventory", description: "Shelf inventory: items on two boards, one added by hand, one removed",
    intrinsics: K, camera: preset("front"), fps: 30, durationMs: 9000, noisePx: 0.3, seed: 22,
    cameraPose: still(lookAt([0, -0.8, 1], [0, 0, 1], [0, 0, 1])),
    things: { shelf: still({ position: [0, 0, 1], rotation: toward }), u1: still(at(-0.25, 1.15)), u2, l1: still(at(-0.25, 0.85)), n1 },
  },
  registry: {
    version: 1,
    objects: ["u1", "u2", "l1", "n1"].map((id, k) => ({ id, restHeight: 0.05, markers: [marker(k + 1, 0.08)] })),
    references: [{
      id: "shelf", markers: [marker(10, 0.1), marker(11, 0.1, { position: [0.4, 0, 0], rotation: [0, 0, 0, 1] })],
      surfaces: [
        { id: "upper", pose: { position: [0, 0.1, 0.15], rotation: quat.fromAxisAngle([1, 0, 0], -Math.PI / 2) }, size: [1.0, 0.3], contactDistance: 0.015 },
        { id: "lower", pose: { position: [0, -0.2, 0.15], rotation: quat.fromAxisAngle([1, 0, 0], -Math.PI / 2) }, size: [1.0, 0.3], contactDistance: 0.015 },
      ],
    }],
  },
  rules: [
    { id: "stock-in", when: { event: "placedOn" }, then: { emit: "stock-changed", payload: { change: "in" } } },
    { id: "stock-out", when: { event: "liftedFrom" }, then: { emit: "stock-changed", payload: { change: "out" } } },
  ],
  ruleExpect: [{ name: "stock-changed", fromMs: 2500, toMs: 4500 }, { name: "stock-changed", fromMs: 5000, toMs: 7500 }],
  expect: [
    { name: "appear", object: "n1", fromMs: 2000, toMs: 3000 },
    { name: "placedOn", object: "n1", fromMs: 3000, toMs: 4500, where: (e) => "surface" in e && e.surface === "lower" },
    { name: "liftedFrom", object: "u2", fromMs: 5000, toMs: 7000, where: (e) => "surface" in e && e.surface === "upper" },
    { name: "disappear", object: "u2", fromMs: 5500, toMs: 8500 },
  ],
  forbid: [{ name: "liftedFrom", object: "u1" }, { name: "liftedFrom", object: "l1" }, { name: "uncertain" }],
  check: (_e, final) => {
    const where = (id: string) => final.objects.find((o) => o.id === id)?.surfaces.join(",")
    const bad = [["u1", "shelf/upper"], ["l1", "shelf/lower"], ["n1", "shelf/lower"]].filter(([id, s]) => where(id!) !== s)
    return bad.length ? `unexpected final stock: ${JSON.stringify(final.objects.map((o) => [o.id, o.present, o.surfaces]))}` : null
  },
}
