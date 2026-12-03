import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { intrinsicsFromFov, project, type Intrinsics } from "../domain/camera/camera.js"
import { confidence, type Evidence } from "../domain/events/confidence.js"
import { loadRegistry } from "../domain/registry/registry.js"
import * as pose from "../domain/math/pose.js"
import * as quat from "../domain/math/quat.js"
import { createPrng, gaussian } from "../domain/math/prng.js"
import type { Pt } from "../domain/math/types.js"
import { markerCorners } from "../domain/pose/ippe.js"
import { MarkerObserver } from "../domain/pose/observe.js"
import { checkNone, keyframes, lookAt, poseOf, runFixture, still, synthesize, type Scene } from "../testing/index.js"
import { Engine } from "./engine.js"
import { preset } from "./presets.js"

const k: Intrinsics = { ...intrinsicsFromFov(1280, 720, 70), source: "calibrated" }

describe("confidence is monotonic (R8.1)", () => {
  const ev = fc.record({
    cosGrazing: fc.double({ min: 0, max: 1, noNaN: true }), sidePx: fc.double({ min: 0, max: 300, noNaN: true }),
    blur: fc.double({ min: 0, max: 1, noNaN: true }), ambiguity: fc.double({ min: 0, max: 1, noNaN: true }), jitter: fc.double({ min: 0, max: 0.1, noNaN: true }),
  })
  const worse: Array<[keyof Evidence, (e: Evidence, d: number) => Evidence]> = [
    ["cosGrazing", (e, d) => ({ ...e, cosGrazing: Math.max(0, e.cosGrazing - d) })],
    ["sidePx", (e, d) => ({ ...e, sidePx: Math.max(0, e.sidePx - d * 100) })],
    ["blur", (e, d) => ({ ...e, blur: Math.min(1, e.blur + d) })],
    ["ambiguity", (e, d) => ({ ...e, ambiguity: Math.min(1, e.ambiguity + d) })],
    ["jitter", (e, d) => ({ ...e, jitter: e.jitter + d * 0.05 })],
  ]
  for (const [name, degrade] of worse) {
    it(`never increases when ${name} gets worse`, () => {
      fc.assert(fc.property(ev, fc.double({ min: 0, max: 1, noNaN: true }), (e, d) => {
        expect(confidence(degrade(e, d), false, 0.7)).toBeLessThanOrEqual(confidence(e, false, 0.7))
      }))
    })
  }
  it("ramps are configuration: a 30 px marker is fully confident with ramps tuned for small stickers", () => {
    const e = { cosGrazing: 1, sidePx: 30, blur: 0, ambiguity: 0, jitter: 0 }
    expect(confidence(e, false, 0.7)).toBeLessThan(0.4)
    expect(confidence(e, false, 0.7, { sidePx: [12, 28], cosGrazing: [0.15, 0.5] })).toBe(1)
  })
  it("is capped when intrinsics are only estimated", () => {
    expect(confidence({ cosGrazing: 1, sidePx: 200, blur: 0, ambiguity: 0, jitter: 0 }, true, 0.7)).toBe(0.7)
  })
})

describe("candidate choice is consistent over time (R3.2)", () => {
  it("the chosen rotation never jumps while the true pose moves slowly", () => {
    fc.assert(fc.property(
      fc.record({ axis: fc.double({ min: 0, max: 6.28, noNaN: true }), tilt: fc.double({ min: 0.4, max: 1.2, noNaN: true }), seed: fc.integer({ min: 1, max: 1e6 }) }),
      ({ axis, tilt, seed }) => {
        const rand = createPrng(seed)
        const obs = new MarkerObserver(0.15, 1000)
        const reg = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }] })
        const ref = reg.markers.get(1)!
        let prev: ReturnType<typeof quat.mul> | null = null
        let worst = 0
        for (let i = 0; i < 60; i++) {
          const spin = i * 0.02
          const rot = quat.mul(quat.fromAxisAngle([Math.cos(axis), Math.sin(axis), 0], tilt), quat.mul(quat.fromAxisAngle([1, 0, 0], Math.PI), quat.fromAxisAngle([0, 0, 1], spin)))
          const truth = { position: [0.02, -0.01, 0.5] as const, rotation: rot }
          const corners = markerCorners(0.05).map((c) => {
            const p = project(k, pose.apply(truth, c))!
            return [p[0] + 0.5 * gaussian(rand), p[1] + 0.5 * gaussian(rand)] as Pt
          }) as unknown as [Pt, Pt, Pt, Pt]
          const o = obs.observe({ id: 1, corners }, ref, k, i * 33)
          if (!o) continue
          if (prev) worst = Math.max(worst, quat.angle(quat.mul(quat.conjugate(prev), o.pose.rotation)))
          prev = o.pose.rotation
        }
        expect(worst).toBeLessThan((25 * Math.PI) / 180)
      },
    ), { numRuns: 40 })
  })
})

describe("frames", () => {
  const registry = loadRegistry({
    version: 1,
    objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }],
    references: [{ id: "ref", markers: [{ id: 10, size: 0.08 }] }],
  })
  const base = (over: Partial<Scene>): Scene => ({
    name: "frames", intrinsics: k, camera: preset("handheld"), fps: 30, durationMs: 9000,
    cameraPose: keyframes([{ t: 0, pose: lookAt([0, -0.3, 0.5], [0.1, 0, 0], [0, 0, 1]) }, { t: 9000, pose: lookAt([0.1, -0.3, 0.5], [0.1, 0, 0], [0, 0, 1]) }]),
    things: { ref: still(poseOf([0, 0.05, 0])), a: still(poseOf([0.12, 0, 0])) }, noisePx: 0.3, seed: 3, ...over,
  })

  it("switching between camera frame and reference frame emits no spurious motion (R5.3)", () => {
    const scene = base({ occlusions: [{ thing: "ref", fromMs: 3000, toMs: 6000 }] })
    const run = runFixture(synthesize(scene, registry), registry, { flushMs: 0, snapshots: true })
    const frames = new Set(run.snapshots.map((s) => s.frame))
    expect(frames.has("camera") && frames.has("ref")).toBe(true)
    for (const name of ["moved", "rotated", "tilted", "liftedFrom", "placedOn"] as const) {
      // The camera drifts 10 cm: while the reference is hidden the camera frame is used and absolute events stay off.
      expect(checkNone(run.events.filter((e) => e.t > 500), { name }), name).toBeNull()
    }
  })

  it("absolute events are disabled with a mobile camera and no visible reference, and enabled when it reappears (R6)", () => {
    const scene = base({ occlusions: [{ thing: "ref", fromMs: 3000, toMs: 6000 }] })
    const run = runFixture(synthesize(scene, registry), registry, { flushMs: 0 })
    expect(run.absoluteEnabledAt.get(1000)).toBe(true)
    expect(run.absoluteEnabledAt.get(4500)).toBe(false)
    expect(run.absoluteEnabledAt.get(7500)).toBe(true)
  })

  it("a fixed camera keeps absolute events without any reference", () => {
    const scene = base({ camera: preset("overhead"), things: { a: still(poseOf([0.12, 0, 0])) } })
    const run = runFixture(synthesize(scene, registry), registry, { flushMs: 0 })
    expect([...run.absoluteEnabledAt.values()].every(Boolean)).toBe(true)
  })
})

describe("relations", () => {
  const registry = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }, { id: "b", markers: [{ id: 2, size: 0.05 }] }] })
  it("hysteresis: a distance jittering inside the band never flaps near/apart", () => {
    const cam = lookAt([0, 0, 0.55], [0, 0, 0], [0, 1, 0])
    const b = (t: number) => poseOf([0.09 + 0.045 * (0.5 + 0.5 * Math.sin(t / 150)), 0, 0]) // distance oscillates in [0.09, 0.135]
    const scene: Scene = { name: "hyst", intrinsics: k, camera: preset("overhead"), fps: 30, durationMs: 6000, cameraPose: still(cam), things: { a: still(poseOf([0, 0, 0])), b }, noisePx: 0.3, seed: 9 }
    const run = runFixture(synthesize(scene, registry), registry, { flushMs: 0 })
    expect(run.events.filter((e) => e.name === "apart").length).toBe(0)
    expect(run.events.filter((e) => e.name === "near").length).toBe(1)
  })
})

describe("performance budget (NFR1)", () => {
  it("processes a frame with 20 markers well inside 5 ms on average", () => {
    const objects = Array.from({ length: 20 }, (_, i) => ({ id: `o${i}`, markers: [{ id: i, size: 0.05 }] }))
    const registry = loadRegistry({ version: 1, objects })
    const things: Record<string, ReturnType<typeof still>> = {}
    objects.forEach((o, i) => { things[o.id] = still(poseOf([-0.2 + (i % 5) * 0.1, -0.12 + Math.floor(i / 5) * 0.08, 0])) })
    const fixture = synthesize({ name: "perf", intrinsics: k, camera: preset("overhead"), fps: 30, durationMs: 4000, cameraPose: still(lookAt([0, 0, 0.6], [0, 0, 0], [0, 1, 0])), things, noisePx: 0.3, seed: 2 }, registry)
    expect(fixture.frames[10]!.markers.length).toBeGreaterThanOrEqual(18)
    const engine = new Engine(registry, preset("overhead"))
    for (const f of fixture.frames.slice(0, 20)) engine.step({ t: f.t, intrinsics: k, markers: f.markers }) // warm up
    const now = (): number => (globalThis as unknown as { performance: { now(): number } }).performance.now()
    const start = now()
    for (const f of fixture.frames) engine.step({ t: f.t + 10000, intrinsics: k, markers: f.markers })
    const perFrame = (now() - start) / fixture.frames.length
    expect(perFrame).toBeLessThan(5)
  })
})
