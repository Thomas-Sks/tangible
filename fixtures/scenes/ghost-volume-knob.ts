import { quat, preset, type Pose } from "@tangible/core"
import { keyframes, lookAt, still } from "@tangible/core/testing"
import { K, marker, type SceneCase } from "./common.js"

/**
 * Ghost use case: a physical volume knob. A paper disc (one marker) is glued on a knob on the FRONT face of a speaker.
 * The camera sits on a small stand, 45 degrees to the side and a little above. The knob only turns, never moves.
 * One 30 degree turn = one volume step. Gestures (twist about the knob's own axis, + = volume up):
 *   0-1000    finger jitter +-4 degrees (no step)
 *   1000-4000 +30 +30 +30, slowly (1 s each)
 *   4000-5400 pause with finger jitter +-4 degrees around 90 (no step)
 *   5500-6100 -30 -30, quickly (300 ms each)
 *   6400-8800 jitter +-4 degrees around 30, then rest (no step)
 */
const facing = quat.fromAxisAngle([1, 0, 0], Math.PI / 2) // marker normal points at the front (-y)
const knob = (deg: number): Pose => ({ position: [0.12, -0.02, 1.2], rotation: quat.mul(facing, quat.fromAxisAngle([0, 0, 1], (deg * Math.PI) / 180)) })

/** Alternate +-amp around `centre` every `everyMs`, starting at `from`, ending back on centre. */
const jitter = (centre: number, from: number, to: number, amp = 4, everyMs = 150) => {
  const out: { t: number; pose: Pose }[] = []
  let s = 1
  for (let t = from; t < to; t += everyMs, s = -s) out.push({ t, pose: knob(centre + s * amp) })
  out.push({ t: to, pose: knob(centre) })
  return out
}

export const ghostVolumeKnob: SceneCase = {
  scene: {
    name: "ghost-volume-knob", description: "Volume knob on a speaker front, camera 45 degrees to the side: 30 degree steps, finger jitter is not a step",
    intrinsics: K, camera: preset("front"), fps: 30, durationMs: 9500, noisePx: 0.3, seed: 31,
    cameraPose: still(lookAt([0.55, -0.55, 1.35], [0, 0, 1.2], [0, 0, 1])),
    things: {
      speaker: still({ position: [-0.08, 0, 1.2], rotation: facing }),
      knob: keyframes([
        { t: 0, pose: knob(0) }, ...jitter(0, 200, 900), { t: 1000, pose: knob(0) },
        { t: 2000, pose: knob(30) }, { t: 3000, pose: knob(60) }, { t: 4000, pose: knob(90) },
        ...jitter(90, 4100, 5400), { t: 5500, pose: knob(90) },
        { t: 5800, pose: knob(60) }, { t: 6100, pose: knob(30) },
        ...jitter(30, 6400, 8800), { t: 9500, pose: knob(30) },
      ]),
    },
  },
  registry: {
    version: 1,
    objects: [{ id: "knob", markers: [marker(1, 0.05)] }],
    references: [{ id: "speaker", markers: [marker(10, 0.1)] }],
  },
  // One step per 30 degrees. The default (15 degrees) would turn 4 degree jitter plus a slow turn into extra steps.
  thresholds: { rotated: { mode: "step", angleDeg: 30 } },
  expect: [
    { name: "rotated", object: "knob", fromMs: 1000, toMs: 2300, where: (e) => e.name === "rotated" && e.twistDeg > 0 },
    { name: "rotated", object: "knob", fromMs: 2000, toMs: 3300, where: (e) => e.name === "rotated" && e.twistDeg > 0 },
    { name: "rotated", object: "knob", fromMs: 3000, toMs: 4300, where: (e) => e.name === "rotated" && e.twistDeg > 0 },
    { name: "rotated", object: "knob", fromMs: 5500, toMs: 6200, where: (e) => e.name === "rotated" && e.twistDeg < 0 },
    { name: "rotated", object: "knob", fromMs: 5800, toMs: 6500, where: (e) => e.name === "rotated" && e.twistDeg < 0 },
  ],
  forbid: [{ name: "rotated", toMs: 1000 }, { name: "rotated", fromMs: 4300, toMs: 5500 }, { name: "rotated", fromMs: 6500 }, { name: "moved" }, { name: "faceChanged" }],
  check: (events) => {
    const r = events.filter((e) => e.name === "rotated")
    const signs = r.map((e) => (e.name === "rotated" ? Math.sign(e.twistDeg) : 0)).join(",")
    return signs === "1,1,1,-1,-1" ? null : `expected exactly 3 steps up then 2 steps down, got ${r.length} steps (signs ${signs})`
  },
}
