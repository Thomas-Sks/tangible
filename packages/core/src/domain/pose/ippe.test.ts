import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { project, type Intrinsics } from "../camera/camera.js"
import { createPrng, gaussian } from "../math/prng.js"
import * as pose from "../math/pose.js"
import * as quat from "../math/quat.js"
import * as vec3 from "../math/vec3.js"
import type { Pose, Pt, Quat, Vec3 } from "../math/types.js"
import { markerCorners, markerPoseCandidates } from "./ippe.js"

const k: Intrinsics = { fx: 900, fy: 900, cx: 640, cy: 360, width: 1280, height: 720, dist: [-0.1, 0.03, 0.0005, 0.0002, 0], source: "calibrated" }
const SIDE = 0.05

/** Marker facing the camera, then tilted by `tilt` about an axis in the image plane, spun about its normal. */
function truthPose(position: Vec3, tiltAxisAngle: number, tilt: number, spin: number): Pose {
  const facing = quat.fromAxisAngle([1, 0, 0], Math.PI) // frontal: marker normal points to the camera
  const spinQ = quat.fromAxisAngle([0, 0, 1], spin)
  const tiltQ = quat.fromAxisAngle([Math.cos(tiltAxisAngle), Math.sin(tiltAxisAngle), 0], tilt)
  return { position, rotation: quat.normalize(quat.mul(tiltQ, quat.mul(facing, spinQ))) }
}
function cornersOf(p: Pose, noise = 0, rand = createPrng(1)): [Pt, Pt, Pt, Pt] {
  return markerCorners(SIDE).map((c) => {
    const px = project(k, pose.apply(p, c))!
    return [px[0] + noise * gaussian(rand), px[1] + noise * gaussian(rand)] as Pt
  }) as [Pt, Pt, Pt, Pt]
}
const poseDistance = (a: Pose, b: Pose) => ({
  pos: vec3.distance(a.position, b.position),
  rot: quat.angle(quat.mul(quat.conjugate(a.rotation), b.rotation)),
})

const arbTruth = fc
  .record({
    x: fc.double({ min: -0.25, max: 0.25, noNaN: true }),
    y: fc.double({ min: -0.15, max: 0.15, noNaN: true }),
    z: fc.double({ min: 0.3, max: 1.5, noNaN: true }),
    axis: fc.double({ min: 0, max: Math.PI * 2, noNaN: true }),
    tilt: fc.double({ min: 0.15, max: (75 * Math.PI) / 180, noNaN: true }),
    spin: fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
  })
  .map((v) => truthPose([v.x * v.z, v.y * v.z, v.z], v.axis, v.tilt, v.spin))

describe("IPPE square marker pose", () => {
  it("noise-free: one of the two candidates is the true pose", () => {
    fc.assert(fc.property(arbTruth, (truth) => {
      const cands = markerPoseCandidates(cornersOf(truth), SIDE, k)
      expect(cands.length).toBeGreaterThan(0)
      const best = Math.min(...cands.map((c) => {
        const d = poseDistance(c.pose, truth)
        return d.pos / truth.position[2] + d.rot
      }))
      expect(best).toBeLessThan(2e-3)
    }), { numRuns: 300 })
  })

  it("noise-free: the true solution has near-zero reprojection error and is ranked first", () => {
    fc.assert(fc.property(arbTruth, (truth) => {
      const cands = markerPoseCandidates(cornersOf(truth), SIDE, k)
      expect(cands[0]!.error).toBeLessThan(0.05)
      const d = poseDistance(cands[0]!.pose, truth)
      expect(d.rot).toBeLessThan(0.02)
    }), { numRuns: 300 })
  })

  it("with 0.5 px noise at a clear tilt, the best candidate is within 10 degrees", () => {
    const rand = createPrng(7)
    let good = 0
    const n = 200
    for (let i = 0; i < n; i++) {
      const truth = truthPose([(rand() - 0.5) * 0.3, (rand() - 0.5) * 0.2, 0.4 + rand() * 0.4], rand() * 6.28, 0.7 + rand() * 0.6, rand() * 6.28)
      const best = markerPoseCandidates(cornersOf(truth, 0.5, rand), SIDE, k)[0]!
      if (poseDistance(best.pose, truth).rot < (10 * Math.PI) / 180) good++
    }
    expect(good / n).toBeGreaterThan(0.9)
  })

  it("frontal marker: both candidates coincide (maximum ambiguity)", () => {
    const truth = truthPose([0, 0, 0.6], 0, 0, 0.3)
    const cands = markerPoseCandidates(cornersOf(truth), SIDE, k)
    expect(cands.length).toBe(2)
    const d = poseDistance(cands[0]!.pose, cands[1]!.pose)
    expect(d.rot).toBeLessThan(5e-3)
  })

  it("returns nothing for a degenerate quad", () => {
    const p: Pt = [100, 100]
    expect(markerPoseCandidates([p, p, p, p], SIDE, k)).toEqual([])
  })

  it("rejects a marker seen from behind", () => {
    const back = { position: [0, 0, 0.5] as Vec3, rotation: quat.identity as Quat } // normal points away from the camera
    expect(markerPoseCandidates(cornersOf(back), SIDE, k)).toEqual([])
  })
})
