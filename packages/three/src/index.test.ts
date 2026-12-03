import { describe, expect, it } from "vitest"
import { PerspectiveCamera, Vector3 } from "three"
import { intrinsicsFromFov, pose, project, quat, type Intrinsics, type Pose } from "@tangible/core"
import { applyIntrinsics, cvPoseToThreeMatrix } from "./index.js"

describe("OpenCV to Three.js conversion", () => {
  const k: Intrinsics = { ...intrinsicsFromFov(1280, 720, 70), cx: 655, cy: 350, source: "calibrated" }
  const cam = new PerspectiveCamera()
  applyIntrinsics(cam, k)
  const toPixel = (v: Vector3) => {
    const ndc = v.clone().project(cam)
    return [((ndc.x + 1) / 2) * k.width, ((1 - ndc.y) / 2) * k.height]
  }
  const p: Pose = { position: [0.04, -0.03, 0.5], rotation: quat.fromAxisAngle([0.3, 1, 0.2], 0.9) }

  it("a point of an anchored object lands on the same pixel as the core projection", () => {
    const m = cvPoseToThreeMatrix(p)
    for (const local of [[0, 0, 0], [0.03, 0, 0], [0, 0.03, 0], [0, 0, 0.03]] as const) {
      const expected = project(k, pose.apply(p, local))!
      const got = toPixel(new Vector3(...local).applyMatrix4(m))
      expect(got[0]).toBeCloseTo(expected[0], 6)
      expect(got[1]).toBeCloseTo(expected[1], 6)
    }
  })

  it("objects in front of the OpenCV camera are in front of the Three.js camera", () => {
    const v = new Vector3(0, 0, 0).applyMatrix4(cvPoseToThreeMatrix(p))
    expect(v.z).toBeLessThan(0)
    expect(v.y).toBeGreaterThan(0) // OpenCV y down -0.03 is up in Three.js
  })
})
