import { keyframes, lookAt, still } from "@tangible/core/testing"
import { preset, quat, type Pose, type DeepPartial, type Thresholds } from "@tangible/core"
import { K, marker, type SceneCase } from "./common.js"

/**
 * Ghost use case: a jeweller's stock tray. Ring boxes carry 9 mm markers. A webcam is fixed 28 cm above the tray.
 * A 30 mm reference marker on the tray defines the tray frame (x right, y up the tray, z out of the tray). Three slots.
 *   box-b sits in slot 1 and box-c in slot 3 for the whole session (no event: the first evaluation is silent).
 *   box-c is covered by a hand for 300 ms (occlusion).
 *   box-r waits above slot 2, is put in at 1500-2300, taken out at 4000-4800, put in at 6000-6800, taken out at 8000-8800.
 */
const flat = quat.identity
const at = (x: number, y: number, z = 0.03): Pose => ({ position: [x, y, z], rotation: flat })
const rest = at(0, 0.085)
const slot2 = at(0, 0.02)
const lift = at(0, 0.05, 0.07)
const slotZone = (id: string, x: number) => ({ id, shape: "box", center: [x, 0.1, 0.03], halfExtents: [0.025, 0.025, 0.03] })

/** Default confidence ramp is made for 20-60 px sides; a 9 mm marker at 28 cm is about 29 px, so ask for full confidence from 25 px. */
export const tinyThresholds: DeepPartial<Thresholds> = { confidence: { ramps: { sidePx: [8, 25] } } }

export const ghostTinyMarkers: SceneCase = {
  scene: {
    name: "ghost-tiny-markers", description: "Jeweller's tray: 9 mm markers, overhead webcam at 28 cm, boxes put into and taken out of slots",
    intrinsics: K, camera: preset("overhead"), fps: 30, durationMs: 9500, noisePx: 0.3, seed: 77,
    cameraPose: still(lookAt([0, 0, 0.28], [0, 0, 0], [0, 1, 0])),
    occlusions: [{ thing: "box-c", fromMs: 3000, toMs: 3300 }, { thing: "box-r", fromMs: 1700, toMs: 1900 }],
    things: {
      tray: still({ position: [0, -0.08, 0], rotation: flat }),
      "box-b": still(at(-0.06, 0.02)),
      "box-c": still(at(0.06, 0.02)),
      "box-r": keyframes([
        { t: 0, pose: rest }, { t: 1500, pose: rest }, { t: 1900, pose: lift }, { t: 2300, pose: slot2 },
        { t: 4000, pose: slot2 }, { t: 4400, pose: lift }, { t: 4800, pose: rest },
        { t: 6000, pose: rest }, { t: 6400, pose: lift }, { t: 6800, pose: slot2 },
        { t: 8000, pose: slot2 }, { t: 8400, pose: lift }, { t: 8800, pose: rest }, { t: 9500, pose: rest },
      ]),
    },
  },
  registry: {
    version: 1,
    objects: [
      { id: "box-r", restHeight: 0.03, markers: [marker(1, 0.009)] },
      { id: "box-b", restHeight: 0.03, markers: [marker(2, 0.009)] },
      { id: "box-c", restHeight: 0.03, markers: [marker(3, 0.009)] },
    ],
    references: [{ id: "tray", markers: [marker(10, 0.03)], zones: [slotZone("slot1", -0.06), slotZone("slot2", 0), slotZone("slot3", 0.06)] }],
  },
  thresholds: process.env.TINY_DEFAULT === "1" ? {} : tinyThresholds,
  expect: [
    { name: "enterZone", object: "box-r", fromMs: 1900, toMs: 2900, where: (e) => e.name === "enterZone" && e.zone === "slot2" },
    { name: "leaveZone", object: "box-r", fromMs: 4000, toMs: 5000, where: (e) => e.name === "leaveZone" && e.zone === "slot2" },
    { name: "enterZone", object: "box-r", fromMs: 6400, toMs: 7400, where: (e) => e.name === "enterZone" && e.zone === "slot2" },
    { name: "leaveZone", object: "box-r", fromMs: 8000, toMs: 9000, where: (e) => e.name === "leaveZone" && e.zone === "slot2" },
  ],
  forbid: [{ name: "uncertain" }, { name: "moved", object: "box-b" }, { name: "moved", object: "box-c" }, { name: "leaveZone", object: "box-b" }, { name: "leaveZone", object: "box-c" }, { name: "enterZone", object: "box-b" }, { name: "enterZone", object: "box-c" }],
  check: (events) => {
    const amb = events.filter((e) => e.name === "ambiguous" && (e.about === "enterZone" || e.about === "leaveZone"))
    if (amb.length) return "ambiguous about a zone event"
    const z = events.filter((e) => e.name === "enterZone" || e.name === "leaveZone")
    const seq = z.map((e) => `${e.name}:${e.object}:${(e as { zone?: string }).zone}`).join(" ")
    const want = Array(2).fill("enterZone:box-r:slot2 leaveZone:box-r:slot2").join(" ")
    if (seq !== want) return `zone events differ: ${seq}`
    const low = z.filter((e) => e.confidence < 0.4)
    return low.length ? `low confidence zone events: ${low.length}` : null
  },
}
