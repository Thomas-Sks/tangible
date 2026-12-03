import { keyframes, lookAt, poseOf, still, type PoseFn } from "@tangible/core/testing"
import { preset } from "@tangible/core"
import { K, marker, type SceneCase } from "./common.js"

/** Ghost use case: physical board game against the computer. Fixed overhead camera, a reference at the board corner, squares as zones. */
const Z = 0.03
const sq = (id: string, wx: number, wy: number) => ({ id, shape: "box" as const, center: [wx + 0.25, wy + 0.1, 0] as [number, number, number], halfExtents: [0.03, 0.03, 0.05] as [number, number, number] })
const p1: PoseFn = keyframes([{ t: 0, pose: poseOf([-0.1, -0.05, 0]) }, { t: 1500, pose: poseOf([-0.1, -0.05, 0]) }, { t: 2500, pose: poseOf([-0.1, 0.05, 0]) }])
const p2: PoseFn = keyframes([
  { t: 0, pose: poseOf([0.1, 0.05, 0]) }, { t: 4000, pose: poseOf([0.1, 0.05, 0]) }, { t: 4500, pose: poseOf([0.1, 0.05, 0.08]) },
  { t: 5500, pose: poseOf([0.1, -0.05, 0.08]) }, { t: 6000, pose: poseOf([0.1, -0.05, 0]) },
])
const p3: PoseFn = (t) => (t < 7000 ? poseOf([0.2, 0, 0]) : null)
void Z

export const ghostChess: SceneCase = {
  scene: {
    name: "ghost-chess", description: "Physical board game: pieces move between squares, one is lifted by the computer's arm, one is captured",
    intrinsics: K, camera: preset("overhead"), fps: 30, durationMs: 9000, noisePx: 0.3, seed: 21,
    cameraPose: still(lookAt([0, 0, 0.45], [0, 0, 0], [0, 1, 0])),
    things: { board: still(poseOf([-0.25, -0.1, 0])), p1, p2, p3 },
  },
  registry: {
    version: 1,
    objects: [{ id: "p1", markers: [marker(1, 0.04)] }, { id: "p2", markers: [marker(2, 0.04)] }, { id: "p3", markers: [marker(3, 0.04)] }],
    references: [{
      id: "board", markers: [marker(10, 0.06)],
      surfaces: [{ id: "grid", pose: { position: [0.25, 0.1, 0], rotation: [0, 0, 0, 1] }, size: [0.6, 0.3], contactDistance: 0.015 }],
      zones: [sq("s1", -0.1, -0.05), sq("s2", -0.1, 0.05), sq("s3", 0.1, 0.05), sq("s4", 0.1, -0.05)],
    }],
  },
  expect: [
    { name: "leaveZone", object: "p1", fromMs: 1500, toMs: 3500, where: (e) => "zone" in e && e.zone === "s1" },
    { name: "enterZone", object: "p1", fromMs: 1500, toMs: 3500, where: (e) => "zone" in e && e.zone === "s2" },
    { name: "liftedFrom", object: "p2", fromMs: 4000, toMs: 5000 },
    { name: "leaveZone", object: "p2", where: (e) => "zone" in e && e.zone === "s3" },
    { name: "enterZone", object: "p2", fromMs: 5500, where: (e) => "zone" in e && e.zone === "s4" },
    { name: "placedOn", object: "p2", fromMs: 5800, toMs: 7000 },
    { name: "disappear", object: "p3", fromMs: 7000, toMs: 8000 },
  ],
  forbid: [{ name: "enterZone", object: "p3" }, { name: "liftedFrom", object: "p1" }, { name: "uncertain" }],
  check: (_e, final) => {
    const p2s = final.objects.find((o) => o.id === "p2")
    return p2s?.zones.includes("board/s4") ? null : `p2 should stand in board/s4, got ${JSON.stringify(p2s?.zones)}`
  },
}
