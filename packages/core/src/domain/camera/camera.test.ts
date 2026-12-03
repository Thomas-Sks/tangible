import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { apparentSize, intrinsicsFromFov, polygonArea, project, undistortNormalized, type Intrinsics } from "./camera.js"

const k: Intrinsics = {
  fx: 900, fy: 905, cx: 640, cy: 360, width: 1280, height: 720,
  dist: [-0.12, 0.05, 0.001, -0.0008, -0.01], source: "calibrated",
}

describe("camera model", () => {
  it("undistort inverts project for points in the field of view", () => {
    fc.assert(fc.property(
      fc.double({ min: -0.5, max: 0.5, noNaN: true }),
      fc.double({ min: -0.3, max: 0.3, noNaN: true }),
      fc.double({ min: 0.2, max: 3, noNaN: true }),
      (x, y, z) => {
        const px = project(k, [x * z, y * z, z])!
        const [ux, uy] = undistortNormalized(k, px)
        expect(ux).toBeCloseTo(x, 7)
        expect(uy).toBeCloseTo(y, 7)
      },
    ))
  })
  it("a point behind the camera does not project", () => {
    expect(project(k, [0, 0, -1])).toBeNull()
  })
  it("the optical axis projects to the principal point", () => {
    expect(project(k, [0, 0, 2])).toEqual([640, 360])
  })
  it("estimates intrinsics from a field of view", () => {
    const e = intrinsicsFromFov(1280, 720, 70)
    expect(e.source).toBe("estimated")
    expect(e.fx).toBeCloseTo(640 / Math.tan((35 * Math.PI) / 180), 6)
  })
  it("computes polygon area and apparent size", () => {
    const sq = [[0, 0], [100, 0], [100, 100], [0, 100]] as const
    expect(polygonArea(sq)).toBe(10000)
    expect(apparentSize(k, sq)).toBeCloseTo(10000 / (1280 * 720), 9)
  })
})
