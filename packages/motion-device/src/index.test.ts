import { describe, expect, it } from "vitest"
import { gravityInCamera } from "./index.js"

describe("gravity in the rear camera frame", () => {
  it("phone upright in portrait: gravity points down the image (+y)", () => {
    const g = gravityInCamera({ x: 0, y: 9.81, z: 0 })!
    expect(g[1]).toBeCloseTo(1, 6)
  })
  it("phone flat, screen up, camera looking at the floor: gravity along the optical axis (+z)", () => {
    const g = gravityInCamera({ x: 0, y: 0, z: 9.81 })!
    expect(g[2]).toBeCloseTo(1, 6)
  })
  it("landscape (screen rotated 90 degrees): gravity still points down the image", () => {
    const g = gravityInCamera({ x: 9.81, y: 0, z: 0 }, 90)!
    expect(g[1]).toBeCloseTo(1, 6)
  })
  it("ignores free fall", () => {
    expect(gravityInCamera({ x: 0, y: 0, z: 0 })).toBeNull()
  })
})
