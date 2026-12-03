import { keyframes, lookAt, still } from "@tangible/core/testing"
import { preset, quat } from "@tangible/core"
import { K, marker, type SceneCase } from "./common.js"

/** Ghost use case: museum labels. Mobile camera walks along a wall, markers on the wall; looking at one label is `focus`. */
const toward = quat.fromAxisAngle([1, 0, 0], Math.PI / 2)
const label = (x: number) => still({ position: [x, 0.8, 1.5], rotation: toward })
const walk = (x: number) => lookAt([x, 0, 1.5], [x, 1, 1.5], [0, 0, 1])
const camera = keyframes([
  { t: 0, pose: walk(0) }, { t: 1000, pose: walk(0.5) }, { t: 2500, pose: walk(0.5) }, { t: 3500, pose: walk(1.5) },
  { t: 5000, pose: walk(1.5) }, { t: 6000, pose: walk(2.5) }, { t: 7500, pose: walk(2.5) }, { t: 8700, pose: walk(3.575) }, { t: 10500, pose: walk(3.575) },
])

export const ghostMuseum: SceneCase = {
  scene: {
    name: "ghost-museum", description: "Museum labels on a wall, visitor walks and stops; two neighbouring labels are looked at together",
    intrinsics: K, camera: preset("egocentric"), fps: 30, durationMs: 11000, noisePx: 0.3, seed: 24,
    cameraPose: camera, things: { l1: label(0.5), l2: label(1.5), l3: label(2.5), l4: label(3.5), l5: label(3.65) },
  },
  registry: { version: 1, objects: [1, 2, 3, 4, 5].map((n) => ({ id: `l${n}`, markers: [marker(n, 0.12)] })) },
  expect: [
    { name: "focus", object: "l1", fromMs: 500, toMs: 2500 },
    { name: "unfocus", object: "l1", fromMs: 2500, toMs: 4500 },
    { name: "focus", object: "l2", fromMs: 3000, toMs: 5000 },
    { name: "focus", object: "l3", fromMs: 6000, toMs: 7800 },
    { name: "ambiguous", fromMs: 8500, toMs: 10500, where: (e) => e.name === "ambiguous" && e.about === "focus" && e.objects.includes("l4") && e.objects.includes("l5") },
  ],
  forbid: [{ name: "moved" }, { name: "liftedFrom" }, { name: "placedOn" }, { name: "focus", object: "l2", toMs: 2500 }],
  check: (_e, _f, absoluteAt) => ([...absoluteAt.values()].some(Boolean) ? "absolute events must be off: mobile camera, no reference" : null),
}
