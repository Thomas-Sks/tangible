import { describe, expect, it } from "vitest"
import { markerPoseCandidates } from "./ippe.js"
import * as quat from "../math/quat.js"
import * as vec3 from "../math/vec3.js"
import type { Pt, Vec3 } from "../math/types.js"
import golden from "./golden-ippe.json"

/**
 * Golden data produced once with OpenCV (cv2.solvePnPGeneric, SOLVEPNP_IPPE_SQUARE, see golden.opencv version in the file)
 * for noise-free corners of known poses, with lens distortion. Our TypeScript IPPE must find the same two solutions.
 * Regenerate only with a script that records the OpenCV version.
 */
const q = (r: number[]) => {
  const a = Math.hypot(r[0]!, r[1]!, r[2]!)
  return a === 0 ? quat.identity : quat.fromAxisAngle([r[0]!, r[1]!, r[2]!] as Vec3, a)
}

describe(`IPPE agrees with OpenCV ${golden.opencv}`, () => {
  const k = { ...golden.K, source: "calibrated" as const }
  golden.cases.forEach((c, i) => {
    it(`case ${i}: both OpenCV solutions are among ours`, () => {
      const ours = markerPoseCandidates(c.corners as unknown as [Pt, Pt, Pt, Pt], golden.side, k)
      for (const sol of c.solutions) {
        const pos = sol.tvec as unknown as Vec3
        const rot = q(sol.rvec)
        const best = Math.min(...ours.map((o) => {
          const dp = vec3.distance(o.pose.position, pos)
          const dr = quat.angle(quat.mul(quat.conjugate(o.pose.rotation), rot))
          return dp / pos[2] + dr
        }))
        expect(best, `solution not matched; ours=${JSON.stringify(ours.map((o) => o.pose))}`).toBeLessThan(2e-3)
      }
    })
  })
})
