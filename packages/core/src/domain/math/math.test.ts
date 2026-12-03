import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { createPrng } from "./prng.js"
import * as pose from "./pose.js"
import * as quat from "./quat.js"
import * as mat3 from "./mat3.js"
import * as vec3 from "./vec3.js"
import { PoseFilter } from "./one-euro.js"
import type { Pose, Quat, Vec3 } from "./types.js"

const f = fc.double({ min: -1, max: 1, noNaN: true })
const arbVec = fc.tuple(f, f, f).map((v): Vec3 => [v[0] * 5, v[1] * 5, v[2] * 5])
const arbQuat = fc
  .tuple(f, f, f, f)
  .filter((q) => Math.hypot(...q) > 0.1)
  .map((q) => quat.normalize(q as Quat))
const arbPose = fc.tuple(arbVec, arbQuat).map(([position, rotation]): Pose => ({ position, rotation }))
const close = (a: readonly number[], b: readonly number[], eps = 1e-9) =>
  a.every((x, i) => Math.abs(x - b[i]!) < eps)

describe("rigid transforms", () => {
  it("p * inverse(p) is identity", () => {
    fc.assert(fc.property(arbPose, (p) => {
      const i = pose.compose(p, pose.invert(p))
      expect(close(i.position, [0, 0, 0])).toBe(true)
      expect(Math.abs(Math.abs(quat.dot(i.rotation, quat.identity)) - 1) < 1e-9).toBe(true)
    }))
  })
  it("relative(a, compose(a, b)) recovers b", () => {
    fc.assert(fc.property(arbPose, arbPose, (a, b) => {
      const r = pose.relative(a, pose.compose(a, b))
      expect(close(r.position, b.position, 1e-8)).toBe(true)
      expect(Math.abs(quat.dot(r.rotation, b.rotation))).toBeGreaterThan(1 - 1e-9)
    }))
  })
  it("apply is consistent with compose", () => {
    fc.assert(fc.property(arbPose, arbPose, arbVec, (a, b, p) => {
      const l = pose.apply(pose.compose(a, b), p)
      const r = pose.apply(a, pose.apply(b, p))
      expect(close(l, r, 1e-8)).toBe(true)
    }))
  })
})

describe("quaternions", () => {
  it("matrix round trip", () => {
    fc.assert(fc.property(arbQuat, (q) => {
      const back = quat.fromMat3(quat.toMat3(q))
      expect(Math.abs(quat.dot(q, back))).toBeGreaterThan(1 - 1e-9)
    }))
  })
  it("rotation matrices are orthonormal with determinant 1", () => {
    fc.assert(fc.property(arbQuat, (q) => {
      const m = quat.toMat3(q)
      expect(Math.abs(mat3.det(m) - 1)).toBeLessThan(1e-9)
      expect(close(mat3.mul(m, mat3.transpose(m)), mat3.identity, 1e-9)).toBe(true)
    }))
  })
  it("angle recovers an axis-angle rotation, whatever the axis", () => {
    fc.assert(fc.property(arbVec.filter((v) => vec3.norm(v) > 0.1), fc.double({ min: 0.01, max: 3, noNaN: true }), (axis, a) => {
      expect(quat.angle(quat.fromAxisAngle(axis, a))).toBeCloseTo(a, 9)
    }))
  })
  it("slerp endpoints", () => {
    fc.assert(fc.property(arbQuat, arbQuat, (a, b) => {
      expect(Math.abs(quat.dot(quat.slerp(a, b, 0), a))).toBeGreaterThan(1 - 1e-9)
      expect(Math.abs(quat.dot(quat.slerp(a, b, 1), b))).toBeGreaterThan(1 - 1e-9)
    }))
  })
})

describe("prng", () => {
  it("is deterministic per seed", () => {
    const a = createPrng(42), b = createPrng(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })
})

describe("one euro pose filter", () => {
  it("reduces jitter around a rest pose", () => {
    const rand = createPrng(1)
    const flt = new PoseFilter()
    let rawErr = 0, fltErr = 0
    for (let i = 0; i < 300; i++) {
      const noisy: Pose = { position: [(rand() - 0.5) * 0.01, (rand() - 0.5) * 0.01, 0.5], rotation: quat.identity }
      const out = flt.filter(noisy, i * 33)
      if (i > 30) {
        rawErr += Math.abs(noisy.position[0])
        fltErr += Math.abs(out.position[0])
      }
    }
    expect(fltErr).toBeLessThan(rawErr * 0.7)
  })
  it("follows a fast move with small lag", () => {
    const flt = new PoseFilter()
    let out = flt.filter({ position: [0, 0, 1], rotation: quat.identity }, 0)
    for (let i = 1; i <= 10; i++) out = flt.filter({ position: [i * 0.05, 0, 1], rotation: quat.identity }, i * 33)
    expect(Math.abs(out.position[0] - 0.5)).toBeLessThan(0.1)
  })
})
