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

  // Rule (second review): without reference or gravity, a twist about the object's own axis looks exactly like the
  // head rolling. It is reported as `rotated` only when another visible object kept its orientation (the camera did
  // not turn); alone, the core says `uncertain` (about rotated, reason unobservable) instead of guessing.
  it("head camera: the object itself turned about its own axis emits rotated when a still object shows the head did not turn", () => {
    const cam = lookAt([0, 0, 1.6], [0, 1, 1.4], [0, 0, 1])
    const turn = (deg: number) => ({ position: [0.1, 0.6, 1.35] as const, rotation: quat.mul(facingY, quat.fromAxisAngle([0, 0, 1], (deg * Math.PI) / 180)) })
    const two = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }, { id: "b", markers: [{ id: 2, size: 0.05 }] }] })
    const s: Scene = { name: "own-turn", intrinsics: k, camera: preset("egocentric"), fps: 30, durationMs: 4000, noisePx: 0.3,
      cameraPose: still(cam), things: { a: keyframes([{ t: 0, pose: turn(0) }, { t: 1500, pose: turn(0) }, { t: 2200, pose: turn(40) }]), b: still({ position: [-0.12, 0.6, 1.4], rotation: facingY }) } }
    const events = runFixture(synthesize(s, two), two, { flushMs: 0 }).events
    expect(named(events, "rotated").length).toBe(1)
    expect(named(events, "uncertain")).toEqual([])
  })
  it("head camera: the same turn with nothing else in view is uncertain (about rotated), not rotated", () => {
    const cam = lookAt([0, 0, 1.6], [0, 1, 1.4], [0, 0, 1])
    const turn = (deg: number) => ({ position: [0.1, 0.6, 1.35] as const, rotation: quat.mul(facingY, quat.fromAxisAngle([0, 0, 1], (deg * Math.PI) / 180)) })
    const s: Scene = { name: "own-turn", intrinsics: k, camera: preset("egocentric"), fps: 30, durationMs: 4000, noisePx: 0.3,
      cameraPose: still(cam), things: { a: keyframes([{ t: 0, pose: turn(0) }, { t: 1500, pose: turn(0) }, { t: 2200, pose: turn(40) }]) } }
    const events = runFixture(synthesize(s, one), one, { flushMs: 0 }).events
    expect(named(events, "rotated")).toEqual([])
    expect(events.filter((e) => e.name === "uncertain" && e.about === "rotated" && e.reason === "unobservable").length).toBe(1)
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

    it.each([[2024, false], [7, false], [99, true], [5, true]])("random sessions (seed %i, moving %s): the chosen rotation converges, and a wrong one never has usable confidence", async (seed, moving) => {
      const { confidence, defaultRamps } = await import("../domain/events/confidence.js")
      const rand = createPrng(seed)
      const u = (a: number, b: number) => a + (b - a) * rand()
      let wrongLarge = 0
      const bad: string[] = []
      for (let session = 0; session < 200; session++) {
        const obs = new MarkerObserver(0.15, 1000)
        const d = u(0.2, 1.5), tilt = u(0, 70) * Math.PI / 180, az = u(0, 2 * Math.PI), spin = u(0, 2 * Math.PI), noise = u(0.3, 0.5)
        const facing = quat.mul(quat.fromAxisAngle([Math.cos(az), Math.sin(az), 0], tilt), quat.mul(quat.fromAxisAngle([1, 0, 0], Math.PI), quat.fromAxisAngle([0, 0, 1], spin)))
        const truth = { position: [u(-0.15, 0.15) * d, u(-0.1, 0.1) * d, d] as const, rotation: facing }
        const frames = Math.round(u(30, 90))
        let o = null as null | ReturnType<MarkerObserver["observe"]>
        const at = (i: number) => (moving ? { ...truth, rotation: quat.mul(truth.rotation, quat.fromAxisAngle([0, 0, 1], (i * 0.33 * Math.PI) / 180)) } : truth) // 10 deg/s
        for (let i = 0; i < frames; i++) o = obs.observe({ id: 1, corners: cornersOf(at(i), rand, noise) }, ref, k, i * 33) ?? o
        if (!o) continue
        const err = (quat.angle(quat.mul(quat.conjugate(o.pose.rotation), at(frames - 1).rotation)) * 180) / Math.PI
        const conf = confidence({ cosGrazing: o.cosGrazing, sidePx: o.sidePx, blur: 0, ambiguity: o.ambiguity, jitter: 0 }, false, 1, defaultRamps)
        if (err > 40) wrongLarge++
        if (err > 20 && conf >= 0.4) { bad.push(`#${session} err ${err.toFixed(0)} conf ${conf} amb ${o.ambiguity.toFixed(2)} px ${o.sidePx.toFixed(0)} tilt ${(tilt * 180 / Math.PI).toFixed(0)}`) }
      }
      expect({ wrongLarge, bad }).toEqual({ wrongLarge: 0, bad: [] })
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

  it("a handler that throws does not stop other handlers, the pose stream or later frames; the error is reported", async () => {
    const { createTangible } = await import("./create-tangible.js")
    const s: Scene = { name: "throw", intrinsics: k, camera: preset("front"), fps: 30, durationMs: 1000, noisePx: 0,
      cameraPose: still(lookAt([0, 0, 0.5], [0, 0, 0], [0, 1, 0])), things: { a: still(poseOf([0, 0, 0])) } }
    const fx = synthesize(s, one)
    const listeners = new Set<(f: never) => void>()
    const source = {
      subscribe: (cb: (f: never) => void) => { listeners.add(cb); return () => { listeners.delete(cb) } },
      start: async () => { for (const f of fx.frames) for (const cb of listeners) cb({ t: f.t, intrinsics: fx.header.intrinsics, markers: f.markers } as never) },
      stop: () => {},
    }
    const errors: unknown[] = []
    const t = await createTangible({ registry: one, camera: fx.header.camera, source, autoStart: false, onError: (e) => errors.push(e) })
    const seen: string[] = []
    let poses = 0
    t.on("appear", () => { throw new Error("app bug") })
    t.on("appear", (e) => seen.push(`appear:${e.object}`))
    t.on("focus", (e) => seen.push(`focus:${e.object}`))
    t.poses.subscribe(() => poses++)
    await t.start()
    expect(seen).toContain("appear:a")
    expect(seen).toContain("focus:a")
    expect(errors).toHaveLength(1)
    expect(poses).toBe(fx.frames.length)
    t.dispose()
  })

  it("frames that arrive late (6 fps, 150 ms pipeline latency) do not make a held object flicker out of focus", async () => {
    const { createTangible } = await import("./create-tangible.js")
    const { VirtualClock } = await import("../testing/index.js")
    const s: Scene = { name: "latency", intrinsics: k, camera: preset("front"), fps: 6, durationMs: 6000, noisePx: 0.2,
      cameraPose: still(lookAt([0, 0, 0.4], [0, 0, 0], [0, 1, 0])), things: { a: still(poseOf([0, 0, 0])) } }
    const fx = synthesize(s, one)
    for (const latency of [0, 150, 250]) {
      const clock = new VirtualClock()
      const listeners = new Set<(f: never) => void>()
      const source = {
        subscribe: (cb: (f: never) => void) => { listeners.add(cb); return () => { listeners.delete(cb) } },
        start: async () => {
          for (const f of fx.frames) {
            clock.advanceTo(f.t + latency) // detection result reaches the engine `latency` ms after capture
            for (const cb of listeners) cb({ t: f.t, intrinsics: fx.header.intrinsics, markers: f.markers } as never)
          }
        },
        stop: () => {},
      }
      const t = await createTangible({ registry: one, camera: fx.header.camera, source, clock, autoStart: false })
      const ev: string[] = []
      t.on("focus", () => ev.push("focus")); t.on("unfocus", () => ev.push("unfocus"))
      await t.start()
      expect({ latency, ev }).toEqual({ latency, ev: ["focus"] })
      t.dispose()
    }
  })

  describe("mobile camera without reference: the head moving is not the object turning", () => {
    const G = [0, 0, -1] as const
    const deg = (d: number) => (d * Math.PI) / 180
    const rotatedOf = (s: Scene) => named(runFixture(synthesize(s, one), one, { flushMs: 0 }).events, "rotated")
    // Head camera at 1.6 m looking ahead (+y) at an object held facing it; `up` tilts the head sideways (roll).
    const rolled = (r: number) => lookAt([0, 0, 1.6], [0, 1, 1.45], [Math.sin(deg(r)), 0, Math.cos(deg(r))])
    const held = (twist: number) => ({ position: [0.05, 0.5, 1.42] as const, rotation: quat.mul(facingY, quat.fromAxisAngle([0, 0, 1], deg(twist))) })
    const base = { intrinsics: k, fps: 30, durationMs: 4000, noisePx: 0.3 } as const

    it("handheld with gravity: tilting the head sideways 30 degrees does not emit rotated", () => {
      expect(rotatedOf({ ...base, name: "roll", camera: preset("handheld"), gravityWorld: G,
        cameraPose: keyframes([{ t: 0, pose: rolled(0) }, { t: 1500, pose: rolled(0) }, { t: 2500, pose: rolled(30) }]), things: { a: still(held(0)) } })).toEqual([])
    })

    it("handheld with gravity: the object really turned 40 degrees about its own axis still emits rotated, even while the head tilts", () => {
      const r = rotatedOf({ ...base, name: "own-turn-roll", camera: preset("handheld"), gravityWorld: G,
        cameraPose: keyframes([{ t: 0, pose: rolled(0) }, { t: 1500, pose: rolled(0) }, { t: 2500, pose: rolled(20) }]),
        things: { a: keyframes([{ t: 0, pose: held(0) }, { t: 1500, pose: held(0) }, { t: 2500, pose: held(40) }]) } })
      expect(r.length).toBe(1)
      expect(Math.abs((r[0] as unknown as { twistDeg: number }).twistDeg - 40)).toBeLessThan(6)
    })

    it("handheld with gravity: walking around an object lying flat (camera yaw 45 degrees) does not emit rotated", () => {
      const around = (a: number) => lookAt([0.45 * Math.sin(deg(a)), -0.45 * Math.cos(deg(a)), 0.45], [0, 0, 0], [0, 0, 1])
      expect(rotatedOf({ ...base, name: "flat-yaw", camera: preset("handheld"), gravityWorld: G,
        cameraPose: keyframes([{ t: 0, pose: around(0) }, { t: 1500, pose: around(0) }, { t: 2500, pose: around(45) }]), things: { a: still(poseOf([0, 0, 0])) } })).toEqual([])
    })

    it.each([1, 3])("head camera (seed %i): looking away from an object lying flat and back does not emit rotated (the reference is taken once the head is still)", (seed) => {
      // Camera 35 degrees down at 0.6 m (grazing view), 0.4 s away: reproduced a -15 degree rotated before the fix.
      const a = deg(35), eye = [0, -0.6 * Math.cos(a), 0.6 * Math.sin(a)] as const
      const down = lookAt(eye, [0, 0, 0], [0, 0, 1]), away = lookAt(eye, [1.5, eye[1], eye[2]], [0, 0, 1])
      expect(rotatedOf({ ...base, noisePx: 0.6, seed, durationMs: 4500, name: "look-away", camera: preset("egocentric"),
        cameraPose: keyframes([{ t: 0, pose: down }, { t: 1500, pose: down }, { t: 1700, pose: away }, { t: 2100, pose: away }, { t: 2300, pose: down }]),
        things: { a: still(poseOf([0, 0, 0])) } })).toEqual([])
    })
  })
})

