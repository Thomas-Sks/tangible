import { describe, expect, it } from "vitest"
import { intrinsicsFromFov, project } from "../domain/camera/camera.js"
import { loadRegistry } from "../domain/registry/registry.js"
import * as pose from "../domain/math/pose.js"
import * as quat from "../domain/math/quat.js"
import { createPrng, gaussian } from "../domain/math/prng.js"
import type { Pt } from "../domain/math/types.js"
import { markerCorners } from "../domain/pose/ippe.js"
import { MarkerObserver } from "../domain/pose/observe.js"
import { keyframes, lookAt, poseOf, runFixture, still, synthesize, type Scene } from "../testing/index.js"
import { Engine } from "./engine.js"
import { preset } from "./presets.js"

/** Regression tests from an external review: each one fails if the protection it covers is removed. */
const k = { ...intrinsicsFromFov(1280, 720, 70), source: "calibrated" as const }
const one = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }] })
const withRef = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }], references: [{ id: "ref", markers: [{ id: 10, size: 0.08 }] }] })
const named = (ev: readonly { name: string }[], n: string) => ev.filter((e) => e.name === n)
const facingY = quat.fromAxisAngle([1, 0, 0], Math.PI / 2)

describe("robustness (external review)", () => {
  it("head camera, still object: turning the head 20 degrees does not emit rotated", () => {
    const yaw = (a: number) => lookAt([0, 0, 1.6], [Math.sin(a), Math.cos(a), 1.4], [0, 0, 1])
    const s: Scene = { name: "head-turn", intrinsics: k, camera: preset("egocentric"), fps: 30, durationMs: 5000, noisePx: 0.3,
      cameraPose: keyframes([{ t: 0, pose: yaw(0) }, { t: 1500, pose: yaw(0) }, { t: 2500, pose: yaw(0.35) }, { t: 3500, pose: yaw(0.35) }, { t: 4500, pose: yaw(-0.1) }]),
      things: { a: still({ position: [0.1, 0.6, 1.35], rotation: facingY }) } }
    expect(named(runFixture(synthesize(s, one), one, { flushMs: 0 }).events, "rotated")).toEqual([])
  })

  it("head camera: the object itself turned about its own axis still emits rotated", () => {
    const cam = lookAt([0, 0, 1.6], [0, 1, 1.4], [0, 0, 1])
    const turn = (deg: number) => ({ position: [0.1, 0.6, 1.35] as const, rotation: quat.mul(facingY, quat.fromAxisAngle([0, 0, 1], (deg * Math.PI) / 180)) })
    const s: Scene = { name: "own-turn", intrinsics: k, camera: preset("egocentric"), fps: 30, durationMs: 4000, noisePx: 0.3,
      cameraPose: still(cam), things: { a: keyframes([{ t: 0, pose: turn(0) }, { t: 1500, pose: turn(0) }, { t: 2200, pose: turn(40) }]) } }
    expect(named(runFixture(synthesize(s, one), one, { flushMs: 0 }).events, "rotated").length).toBe(1)
  })

  it("step mode: a frame change (reference hidden then back) does not create notches", () => {
    const cam = keyframes([0, 1, 2, 3, 4, 5].map((i) => ({ t: i * 800, pose: lookAt([0.12 * Math.sin(i * 1.1), -0.35, 0.45 + 0.05 * Math.cos(i)], [0, 0, 0], [0, 0, 1]) })))
    const s: Scene = { name: "step-frame", intrinsics: k, camera: preset("handheld"), fps: 30, durationMs: 4000, noisePx: 0.3, cameraPose: cam,
      things: { ref: still(poseOf([-0.1, 0.05, 0])), a: still(poseOf([0.1, 0, 0])) },
      occlusions: [{ thing: "ref", fromMs: 1000, toMs: 1600 }, { thing: "ref", fromMs: 2400, toMs: 3000 }] }
    expect(named(runFixture(synthesize(s, withRef), withRef, { flushMs: 0, thresholds: { rotated: { mode: "step", angleDeg: 30 } } }).events, "rotated")).toEqual([])
  })

  it("moving camera with a reference: a still object's pose in the reference frame stays within 1 cm", () => {
    const cam = keyframes([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({ t: i * 400, pose: lookAt([0.2 * Math.sin(i * 1.7), -0.35 + 0.08 * Math.cos(i * 1.3), 0.45], [0, 0, 0], [0, 0, 1]) })))
    const reg = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }], references: [{ id: "ref", markers: [{ id: 10, size: 0.08 }, { id: 11, size: 0.08, pose: { position: [0.3, 0, 0], rotation: [0, 0, 0, 1] } }] }] })
    const s: Scene = { name: "sweep", intrinsics: k, camera: preset("handheld"), fps: 30, durationMs: 4000, noisePx: 0.3, cameraPose: cam,
      things: { ref: still(poseOf([-0.2, 0.05, 0])), a: still(poseOf([0.05, -0.05, 0])) } }
    const r = runFixture(synthesize(s, reg), reg, { flushMs: 0, snapshots: true })
    let worst = 0
    for (const sn of r.snapshots.slice(30)) {
      const o = sn.objects[0]!
      if (o.pose && sn.frame === "ref") worst = Math.max(worst, Math.hypot(o.pose.position[0] - 0.25, o.pose.position[1] + 0.1, o.pose.position[2]))
    }
    expect(worst).toBeLessThan(0.01)
    expect(named(r.events, "moved")).toEqual([])
  })

  it("invalid input (NaN corners, bad intrinsics) is ignored and never poisons an object", () => {
    const e = new Engine(one, preset("overhead"))
    const s: Scene = { name: "nan", intrinsics: k, camera: preset("overhead"), fps: 30, durationMs: 2000, cameraPose: still(lookAt([0, 0, 0.5], [0, 0, 0], [0, 1, 0])), things: { a: still(poseOf([0, 0, 0])) } }
    synthesize(s, one).frames.forEach((fr, i) => {
      const markers = i === 20 ? fr.markers.map((m) => ({ ...m, corners: [[Number.NaN, 0], m.corners[1], m.corners[2], m.corners[3]] as unknown as typeof m.corners })) : fr.markers
      e.step({ t: fr.t, intrinsics: i === 25 ? { ...k, fx: Number.NaN } : k, markers })
    })
    const p = e.snapshot().objects[0]!.cameraPose!.position
    expect(p.every(Number.isFinite)).toBe(true)
  })

  it("fixed camera: a reference that flickers (a hand passing over it) does not block moved", () => {
    const a = keyframes([{ t: 0, pose: poseOf([0.05, 0, 0]) }, { t: 1500, pose: poseOf([0.05, 0, 0]) }, { t: 2500, pose: poseOf([0.15, 0, 0]) }])
    const occlusions = Array.from({ length: 12 }, (_, i) => ({ thing: "ref", fromMs: 1000 + i * 400, toMs: 1150 + i * 400 }))
    const s: Scene = { name: "flicker", intrinsics: k, camera: preset("overhead"), fps: 30, durationMs: 6000, noisePx: 0.3, occlusions,
      cameraPose: still(lookAt([0, 0, 0.5], [0, 0, 0], [0, 1, 0])), things: { ref: still(poseOf([-0.15, 0.08, 0])), a } }
    expect(named(runFixture(synthesize(s, withRef), withRef, { flushMs: 0 }).events, "moved").length).toBe(1)
  })

  describe("planar pose ambiguity", () => {
    const ref = one.markers.get(1)!
    const cornersOf = (truth: import("../domain/math/types.js").Pose, rand: () => number, noise: number) =>
      markerCorners(0.05).map((c) => { const p = project(k, pose.apply(truth, c))!; return [p[0] + noise * gaussian(rand), p[1] + noise * gaussian(rand)] as Pt }) as unknown as [Pt, Pt, Pt, Pt]

    it("over a session the chosen solution stays the true one, not its mirror (nearly frontal marker)", () => {
      // At 18 degrees of tilt and 0.5 px noise, the lowest-error solution is the mirror about 7 % of the time.
      const rand = createPrng(4)
      const obs = new MarkerObserver(0.15, 1000)
      const axis = [1, 0.4, 0] as const
      const truth = { position: [0.05, 0.02, 0.7] as const, rotation: quat.mul(quat.fromAxisAngle(axis, 0.32), quat.fromAxisAngle([1, 0, 0], Math.PI)) }
      const mirror = quat.mul(quat.fromAxisAngle(axis, -0.32), quat.fromAxisAngle([1, 0, 0], Math.PI))
      let wrong = 0
      for (let i = 0; i < 200; i++) {
        const o = obs.observe({ id: 1, corners: cornersOf(truth, rand, 0.5) }, ref, k, i * 33)!
        const toTruth = quat.angle(quat.mul(quat.conjugate(o.pose.rotation), truth.rotation))
        const toMirror = quat.angle(quat.mul(quat.conjugate(o.pose.rotation), mirror))
        if (toMirror < toTruth) wrong++
      }
      expect(wrong).toBe(0)
    })

    it("a wrong first choice is corrected after a few frames when the other solution keeps fitting better", () => {
      const rand = createPrng(9)
      const obs = new MarkerObserver(0.15, 1000)
      const truth = { position: [0.03, 0, 0.5] as const, rotation: quat.mul(quat.fromAxisAngle([1, 0, 0], 0.9), quat.fromAxisAngle([1, 0, 0], Math.PI)) }
      // Seed the history with the mirror solution: what a wrong pick on frame 0 looks like.
      const mirror = { position: truth.position, rotation: quat.mul(quat.fromAxisAngle([1, 0, 0], -0.9), quat.fromAxisAngle([1, 0, 0], Math.PI)) }
      obs.prime(1, mirror, 0)
      let last = null as null | import("../domain/math/types.js").Pose
      for (let i = 1; i < 40; i++) last = obs.observe({ id: 1, corners: cornersOf(truth, rand, 0.3) }, ref, k, i * 33)!.pose
      expect(quat.angle(quat.mul(quat.conjugate(last!.rotation), truth.rotation))).toBeLessThan((8 * Math.PI) / 180)
    })
  })

  it("focus.maxDistance: a well-detected object beyond reach is never in focus, the same object within reach is", () => {
    const reg = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.02 }] }] })
    const cam = lookAt([0, 0, 0], [0, 1, 0], [0, 0, 1])
    const at = (d: number) => ({ position: [0, d, -0.03] as const, rotation: facingY })
    const s: Scene = { name: "reach", intrinsics: k, camera: preset("egocentric"), fps: 30, durationMs: 4000, noisePx: 0.3, cameraPose: still(cam),
      things: { a: keyframes([{ t: 0, pose: at(0.8) }, { t: 1800, pose: at(0.8) }, { t: 2000, pose: at(0.35) }]) } }
    const ev = runFixture(synthesize(s, reg), reg, { flushMs: 0, thresholds: { focus: { minSize: 0, maxDistance: 0.45 } } }).events
    const focus = named(ev, "focus") as unknown as Array<{ t: number }>
    expect(focus.length).toBe(1)
    expect(focus[0]!.t).toBeGreaterThan(2000)
  })
})
