import { preset, quat } from "@tangible/core"
import { during, keyframes, lookAt, poseOf, still, type PoseFn } from "@tangible/core/testing"
import { deg, K, marker, type SceneCase } from "./common.js"

/** Fixed camera in front of a wall; markers vertical. A reference on the wall defines a horizontal board (any orientation works). */
const toward = quat.fromAxisAngle([1, 0, 0], Math.PI / 2) // marker normal points to the camera (-y in this world)
const at = (x: number, z: number) => ({ position: [x, -0.15, z] as const, rotation: toward })
const i2: PoseFn = (t) => {
  const rest = at(0, 0.95)
  if (t < 3000) return rest
  if (t < 5000) return keyframes([{ t: 3000, pose: rest }, { t: 4000, pose: at(0, 1.2) }, { t: 4400, pose: at(0, 1.2) }, { t: 5000, pose: at(0, 1.4) }])(t)
  if (t < 8000) return null
  return keyframes([{ t: 8000, pose: at(0, 1.2) }, { t: 8300, pose: at(0, 1.2) }, { t: 9000, pose: rest }])(t)
}

export const matrixFrontWall: SceneCase = {
  scene: {
    name: "matrix-front-wall", description: "Fixed camera in front, markers vertical on a wall and on items standing on a shelf",
    intrinsics: K, camera: preset("front"), fps: 30, durationMs: 11000, noisePx: 0.3, seed: 12,
    cameraPose: still(lookAt([0, -0.8, 1], [0, 0, 0.95], [0, 0, 1])),
    things: {
      wall: still({ position: [0, 0, 1], rotation: toward }),
      i1: still(at(-0.25, 0.95)), i2, i3: still(at(0.25, 0.95)),
    },
  },
  registry: {
    version: 1,
    objects: ["i1", "i2", "i3"].map((id, k) => ({ id, restHeight: 0.05, markers: [marker(k + 1, 0.08)] })),
    references: [{
      id: "wall", markers: [marker(10, 0.1), marker(11, 0.1, { position: [0.4, 0, 0], rotation: [0, 0, 0, 1] })],
      surfaces: [{ id: "board", pose: { position: [0, -0.1, 0.15], rotation: quat.fromAxisAngle([1, 0, 0], -Math.PI / 2) }, size: [1.0, 0.3], contactDistance: 0.015 }],
    }],
  },
  expect: [
    { name: "appear", object: "i1" }, { name: "appear", object: "i2" }, { name: "appear", object: "i3" },
    { name: "liftedFrom", object: "i2", fromMs: 3000, toMs: 5000, where: (e) => "reference" in e && e.reference === "wall" },
    { name: "disappear", object: "i2", fromMs: 3500, toMs: 6500 },
    { name: "appear", object: "i2", fromMs: 8000 },
    { name: "placedOn", object: "i2", fromMs: 8500, toMs: 10500, where: (e) => "surface" in e && e.surface === "board" },
  ],
  forbid: [{ name: "liftedFrom", object: "i1" }, { name: "liftedFrom", object: "i3" }, { name: "disappear", object: "i1" }, { name: "disappear", object: "i3" }, { name: "uncertain" }],
  check: (_e, final) => {
    const i2s = final.objects.find((o) => o.id === "i2")
    return i2s?.surfaces.includes("wall/board") ? null : `i2 should rest on wall/board at the end, got ${JSON.stringify(i2s?.surfaces)}`
  },
}
void deg; void during; void still
