import { keyframes, lookAt, still } from "@tangible/core/testing"
import { preset, quat, type Pose } from "@tangible/core"
import { K, marker, type SceneCase } from "./common.js"

/**
 * Ghost use case: museum audio guide with a distance gate. Head camera (mobile). The guide describes a label only when
 * the visitor is within 1 m of it and looks at it. World: z up, walls face -y, labels at chest height (1.4 m), eye at 1.5 m.
 *   A: 5 cm marker at [0, 2, 1.4].  B: 30 cm marker at [2.5, 5, 1.4] (big poster label, 4.5 m away from the standing spot,
 *   so it looks larger in the image than the small near label A).
 *   0-3000      walk towards A (2 m -> 0.8 m), gentle head sway
 *   3000-5500   stand 0.8 m from A, looking at it (sway)
 *   5500-6500   turn towards B, which ends up centred and large, 4.5 m away
 *   6500-8000   look at far B (no description)
 *   8000-12000  walk to B, stop 0.8 m away, look at it until 14000
 */
const toward = quat.fromAxisAngle([1, 0, 0], Math.PI / 2) // marker normal points to -y, towards the visitor
const wall = (x: number, y: number): Pose => ({ position: [x, y, 1.4], rotation: toward })
const A = wall(0, 2).position
const B = wall(2.5, 5).position
const spot = { x: 0, y: 1.2 }
const dir = { x: (B[0] - spot.x) / Math.hypot(B[0] - spot.x, B[1] - spot.y), y: (B[1] - spot.y) / Math.hypot(B[0] - spot.x, B[1] - spot.y) }
const end = { x: B[0] - 0.8 * dir.x, y: B[1] - 0.8 * dir.y }
const head = (x: number, y: number, target: readonly [number, number, number], sway = 0): Pose =>
  lookAt([x, y, 1.5 + sway * 0.5], [target[0] + sway * 0.1, target[1], target[2] + sway * 0.05], [0, 0, 1])

export const ghostMuseumDistance: SceneCase = {
  scene: {
    name: "ghost-museum-distance", description: "Museum audio guide: describe a label only within 1 m; a large, centred label across the room is not described",
    intrinsics: K, camera: preset("egocentric"), fps: 30, durationMs: 14000, noisePx: 0.4, seed: 77,
    cameraPose: keyframes([
      { t: 0, pose: head(0, 0, A) }, { t: 1000, pose: head(0, 0.5, A, 1) }, { t: 2000, pose: head(0, 0.9, A, -1) },
      { t: 3000, pose: head(spot.x, spot.y, A) }, { t: 3600, pose: head(spot.x, spot.y, A, 1) }, { t: 4200, pose: head(spot.x, spot.y, A, -1) },
      { t: 4800, pose: head(spot.x, spot.y, A, 1) }, { t: 5500, pose: head(spot.x, spot.y, A) },
      { t: 6500, pose: head(spot.x, spot.y, B) }, { t: 7000, pose: head(spot.x, spot.y, B, 1) }, { t: 7500, pose: head(spot.x, spot.y, B, -1) },
      { t: 8000, pose: head(spot.x, spot.y, B) },
      { t: 10000, pose: head(spot.x + (end.x - spot.x) * 0.5, spot.y + (end.y - spot.y) * 0.5, B, 1) },
      { t: 12000, pose: head(end.x, end.y, B) }, { t: 13000, pose: head(end.x, end.y, B, 1) }, { t: 14000, pose: head(end.x, end.y, B) },
    ]),
    things: { labelA: still(wall(0, 2)), labelB: still(wall(2.5, 5)) },
  },
  registry: { version: 1, objects: [{ id: "labelA", markers: [marker(1, 0.05)] }, { id: "labelB", markers: [marker(2, 0.3)] }] },
  // 5 cm at 1 m covers only ~0.2% of a 1280x720 image, so the default minSize (0.8%) would never fire: lower it, and let
  // maxDistance (camera to marker, metres) decide "close enough" instead of apparent size.
  thresholds: { focus: { minSize: 0.0008, maxDistance: 1.0 } },
  expect: [
    { name: "focus", object: "labelA", fromMs: 2500, toMs: 5500 },
    { name: "unfocus", object: "labelA", fromMs: 5500, toMs: 7500 },
    { name: "focus", object: "labelB", fromMs: 11500, toMs: 13500 },
  ],
  forbid: [
    { name: "focus", object: "labelA", toMs: 2000 }, { name: "focus", object: "labelA", fromMs: 6500 },
    { name: "focus", object: "labelB", toMs: 11500 },
    { name: "ambiguous" }, { name: "moved" }, { name: "placedOn" }, { name: "liftedFrom" },
  ],
  check: (events) => {
    const f = events.filter((e) => e.name === "focus").map((e) => (e.name === "focus" ? e.object : ""))
    return f.join(",") === "labelA,labelB" ? null : `expected exactly one focus on labelA then one on labelB, got [${f.join(",")}]`
  },
}
