import { describe, expect, it } from "vitest"
import { intrinsicsFromFov } from "../domain/camera/camera.js"
import { defaultThresholds, mergeThresholds } from "../domain/config.js"
import { ABSOLUTE_EVENTS, EVENT_CATALOG, REFERENCE_EVENTS } from "../domain/events/catalog.js"
import { EVENT_NAMES } from "../domain/events/names.js"
import type { TangibleEvent } from "../domain/events/types.js"
import { createPrng } from "../domain/math/prng.js"
import * as quat from "../domain/math/quat.js"
import type { Vec3 } from "../domain/math/types.js"
import { loadRegistry, type Registry } from "../domain/registry/registry.js"
import type { DetectionFrame, DetectionInput } from "../ports/in/detection-input.js"
import { keyframes, lookAt, poseOf, runFixture, still, synthesize, type Fixture, type Scene } from "../testing/index.js"
import { createTangible } from "./create-tangible.js"
import { Engine } from "./engine.js"
import { preset } from "./presets.js"

/**
 * Second external review. Each block reproduces a reported failure, sweeping seeds, noise (0.3-0.6 px) and frame
 * rates (15-30 fps) where it depends on noise, and fails on the code before the fix.
 */
const k = { ...intrinsicsFromFov(1280, 720, 70), source: "calibrated" as const }
const one = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }] })
const two = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }, { id: "b", markers: [{ id: 2, size: 0.05 }] }] })
const withRef = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }, { id: "b", markers: [{ id: 2, size: 0.04 }] }], references: [{ id: "ref", markers: [{ id: 10, size: 0.08 }] }] })
const named = (ev: readonly TangibleEvent[], ...n: string[]) => ev.filter((e) => n.includes(e.name))
const unobservable = (ev: readonly TangibleEvent[], about: string) => ev.filter((e) => e.name === "uncertain" && e.about === about && e.reason === "unobservable")
const list = (ev: readonly TangibleEvent[]) => ev.map((e) => `${e.name}@${e.t}`).join(" ")
const rad = (d: number) => (d * Math.PI) / 180
const FPS = [15, 20, 24, 30] as const
const sweep = (n: number, salt: number, f: (seed: number, u: (a: number, b: number) => number) => string | null): string[] => {
  const failures: string[] = []
  for (let seed = 1; seed <= n; seed++) {
    const r = createPrng(seed * salt)
    const problem = f(seed, (a, b) => a + (b - a) * r())
    if (problem) failures.push(`seed ${seed}: ${problem}`)
  }
  return failures
}
const facingY = quat.fromAxisAngle([1, 0, 0], Math.PI / 2)

describe("1. fixed camera: a planar-solution switch is never reported as a rotation", () => {
  // Before: 7, 2, 2, 2 and 1 sessions out of 60 per angle had a false rotated of about twice the off-normal angle
  // (40, 43, 52, 74 degrees): the accumulated choice switched solution mid-session and the jump was measured.
  it.each([15, 20, 25, 30, 40])("still objects seen %i degrees off-normal, 40 random sessions: no rotated or tilted from a solution switch", (off) => {
    const failures = sweep(40, 104729 + off, (seed, u) => {
      const elev = rad(90 - off + u(-2, 2)), az = u(0, 2 * Math.PI), dist = u(0.35, 0.7)
      const eye: Vec3 = [dist * Math.cos(elev) * Math.cos(az), dist * Math.cos(elev) * Math.sin(az), dist * Math.sin(elev)]
      const pa: Vec3 = [u(-0.03, 0.03), u(-0.03, 0.03), 0], tw = u(0, 6)
      const a = seed % 2 === 0
        ? keyframes([{ t: 0, pose: poseOf(pa, [0, 0, 1], tw) }, { t: 2000, pose: poseOf(pa, [0, 0, 1], tw) }, { t: 2800, pose: poseOf([pa[0] + 0.06, pa[1], 0], [0, 0, 1], tw) }])
        : still(poseOf(pa, [0, 0, 1], tw))
      const s: Scene = { name: "switch", intrinsics: k, camera: preset("overhead"), fps: FPS[seed % 4]!, durationMs: 6000, noisePx: u(0.3, 0.6), seed,
        cameraPose: still(lookAt(eye, [0, 0, 0], off < 20 ? [0, 1, 0] : [0, 0, 1])),
        things: { ref: still(poseOf([u(-0.15, 0.15), u(-0.15, 0.15), 0])), a, b: still(poseOf([u(-0.1, 0.1), u(-0.1, 0.1), 0], [0, 0, 1], u(0, 6))) } }
      // From 20 degrees off-normal: nothing at all. At 15 degrees, tilt noise of the 4 cm marker can still reach the
      // 15 degree threshold now and then (not a switch); a switch-sized jump (about twice the off-normal angle) never.
      const size = (e: TangibleEvent) => (e.name === "rotated" ? e.angleDeg : e.name === "tilted" ? Math.abs(e.inclinationDeg - e.fromDeg) : 0)
      const bad = named(runFixture(synthesize(s, withRef), withRef, { flushMs: 0 }).events, "rotated", "tilted").filter((e) => off >= 20 || size(e) >= 1.5 * off)
      return bad.length ? bad.map((e) => `${e.name}@${e.t} ${JSON.stringify(e)}`).join(" ") : null
    })
    expect(failures, failures.join("\n")).toEqual([])
  })
})

describe("2. head camera without gravity: the head turning is not the object turning", () => {
  const head = (yaw: number, roll: number) => lookAt([0, 0, 1.6], [Math.sin(rad(yaw)), Math.cos(rad(yaw)), 1.45], [Math.sin(rad(roll)), 0, Math.cos(rad(roll))])
  const object = { position: [0.05, 0.55, 1.42] as Vec3, rotation: facingY }
  // Before: head roll gave a false rotated in every session (30/30), yaw and look-away in most.
  it.each([["roll", 0, 25], ["yaw + roll", 20, 20], ["look away and back rolled", 60, 25]] as const)("%s, 30 random sessions: no rotated; a roll is reported as uncertain (about rotated)", (_n, yaw, roll) => {
    const failures = sweep(30, 7907 + yaw + roll, (seed, u) => {
      const r = roll + u(-3, 3)
      const cameraPose = yaw === 60
        // Away for about 400 ms (less than disappearMs: the object stays present), back with the head rolled.
        ? keyframes([{ t: 0, pose: head(0, 0) }, { t: 1500, pose: head(0, 0) }, { t: 1650, pose: head(yaw, 0) }, { t: 1850, pose: head(yaw, 0) }, { t: 2000, pose: head(0, r) }])
        : keyframes([{ t: 0, pose: head(0, 0) }, { t: 1500, pose: head(0, 0) }, { t: 2500, pose: head(yaw + u(-3, 3), r) }])
      const s: Scene = { name: "head", intrinsics: k, camera: preset("egocentric"), fps: FPS[seed % 4]!, durationMs: 4500, noisePx: u(0.3, 0.6), seed, cameraPose, things: { a: still(object) } }
      const ev = runFixture(synthesize(s, one), one, { flushMs: 0 }).events
      if (named(ev, "rotated").length) return `false ${list(named(ev, "rotated"))}`
      return unobservable(ev, "rotated").length ? null : `silent: ${list(ev)}`
    })
    expect(failures, failures.join("\n")).toEqual([])
  })
})

describe("3. gravity known, object lying flat: a real turn about the vertical is uncertain, not silent", () => {
  const cam = lookAt([0, -0.35, 0.4], [0, 0, 0], [0, 0, 1])
  const turned = (d: number) => poseOf([0, 0, 0], [0, 0, 1], rad(d))
  // Before: nothing at all in 20/20 sessions (the twist of a flat object was set to 0).
  it("20 random sessions: an uncertain about rotated, and no rotated", () => {
    const failures = sweep(20, 6007, (seed, u) => {
      const s: Scene = { name: "flat-turn", intrinsics: k, camera: preset("handheld"), gravityWorld: [0, 0, -1], fps: FPS[seed % 4]!, durationMs: 4000, noisePx: u(0.3, 0.6), seed,
        cameraPose: still(cam), things: { a: keyframes([{ t: 0, pose: turned(0) }, { t: 1500, pose: turned(0) }, { t: 2200, pose: turned(40) }]) } }
      const ev = runFixture(synthesize(s, one), one, { flushMs: 0 }).events
      return named(ev, "rotated").length === 0 && unobservable(ev, "rotated").length >= 1 ? null : list(ev)
    })
    expect(failures, failures.join("\n")).toEqual([])
  })
  it("with a still second object in view (the camera did not turn), the turn is rotated", () => {
    const s: Scene = { name: "flat-turn-witness", intrinsics: k, camera: preset("handheld"), gravityWorld: [0, 0, -1], fps: 30, durationMs: 4000, noisePx: 0.4, seed: 3,
      cameraPose: still(cam), things: { a: keyframes([{ t: 0, pose: turned(0) }, { t: 1500, pose: turned(0) }, { t: 2200, pose: turned(40) }]), b: still(poseOf([-0.1, 0.02, 0])) } }
    const ev = runFixture(synthesize(s, two), two, { flushMs: 0 }).events
    expect(named(ev, "rotated").filter((e) => e.name === "rotated" && e.object === "a").length, list(ev)).toBe(1)
  })
})

describe("4. trust boundary: non-finite gravity and blur", () => {
  const wall = lookAt([0, -0.5, 0.1], [0, 0, 0.1], [0, 0, 1])
  const knob = keyframes([0, 1, 2, 3].map((i) => ({ t: 1000 + i * 700, pose: { position: [0, 0, 0.1] as Vec3, rotation: quat.mul(facingY, quat.fromAxisAngle([0, 0, 1], rad(30 * i))) } })))
  const scene: Scene = { name: "knob", intrinsics: k, camera: preset("handheld"), gravityWorld: [0, 0, -1], fps: 30, durationMs: 4000, noisePx: 0.3, seed: 2, cameraPose: still(wall), things: { a: knob } }
  const step = { rotated: { mode: "step" as const, angleDeg: 30 } }
  const corrupt = (f: Fixture, g: (i: number) => Vec3 | null): Fixture => ({ ...f, frames: f.frames.map((fr, i) => { const bad = g(i); return bad ? { ...fr, motion: { gravity: bad } } : fr }) })
  it("step mode: NaN, infinite or zero gravity samples are dropped and the notches still come", () => {
    const clean = named(runFixture(synthesize(scene, one), one, { flushMs: 0, thresholds: step }).events, "rotated").length
    expect(clean).toBe(3)
    const bads: Vec3[] = [[Number.NaN, 0, -1], [0, Number.POSITIVE_INFINITY, 0], [0, 0, 0]]
    const f = corrupt(synthesize(scene, one), (i) => (i % 4 === 0 ? bads[(i / 4) % 3]! : null))
    expect(named(runFixture(f, one, { flushMs: 0, thresholds: step }).events, "rotated").length).toBe(clean)
  })
  it("setMotion with a NaN or zero sample keeps the last good gravity", () => {
    const { gravityWorld: _g, ...noGravity } = scene
    const f = synthesize(noGravity, one)
    const e = new Engine(one, scene.camera, step)
    const out: TangibleEvent[] = []
    e.setMotion({ gravity: [0, 0.98, 0.1] })
    f.frames.forEach((fr, i) => {
      if (i % 3 === 0) e.setMotion({ gravity: i % 2 ? [Number.NaN, 1, 0] : [0, 0, 0] })
      out.push(...e.step({ t: fr.t, intrinsics: k, markers: fr.markers }))
    })
    expect(named(out, "rotated").length).toBe(3)
  })
  it.each([Number.NaN, -3, 7, "x" as unknown as number])("blur %s: every confidence stays a number in [0, 1]", (blur) => {
    const f = synthesize({ ...scene, blur }, one)
    const ev = runFixture(f, one, { flushMs: 1000 }).events
    expect(ev.length).toBeGreaterThan(0)
    for (const x of ev) expect(Number.isFinite(x.confidence) && x.confidence >= 0 && x.confidence <= 1, `${x.name} ${x.confidence}`).toBe(true)
  })
})

describe("5. mobile camera, reference flickering: moved still works across short gaps", () => {
  const reg = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }], references: [{ id: "ref", markers: [{ id: 10, size: 0.08 }] }] })
  // Before: no moved in 20/20 sessions (every gap rebased the baseline), and nothing said why.
  it("20 random sessions, reference hidden 150-250 ms every 400-600 ms: moved", () => {
    const failures = sweep(20, 3001, (seed, u) => {
      const period = u(400, 600), gap = u(150, 250)
      const occlusions = Array.from({ length: 12 }, (_, i) => ({ thing: "ref", fromMs: 500 + i * period, toMs: 500 + i * period + gap }))
      const cam = keyframes([0, 1, 2, 3, 4, 5].map((i) => ({ t: i * 1000, pose: lookAt([0.08 * Math.sin(i * 1.3 + seed), -0.35 + 0.04 * Math.cos(i), 0.45], [0, 0, 0], [0, 0, 1]) })))
      const a = keyframes([{ t: 0, pose: poseOf([0.08, 0, 0]) }, { t: 2000, pose: poseOf([0.08, 0, 0]) }, { t: 2600, pose: poseOf([0.08, 0.1, 0]) }])
      const s: Scene = { name: "flicker", intrinsics: k, camera: preset("handheld"), fps: FPS[seed % 4]!, durationMs: 5000, noisePx: u(0.3, 0.6), seed, cameraPose: cam,
        things: { ref: still(poseOf([-0.1, 0.05, 0])), a }, occlusions }
      const ev = runFixture(synthesize(s, reg), reg, { flushMs: 0 }).events
      const moved = named(ev, "moved")
      return moved.length >= 1 && moved.every((e) => e.t >= 2000) ? null : list(ev)
    })
    expect(failures, failures.join("\n")).toEqual([])
  })
})

describe("6. slow sources: the unfocus and disappear grace covers the frame interval", () => {
  /** Frames plus the clock ticks between them, as createTangible does with a live clock. */
  const withTicks = (f: Fixture, reg: Registry) => {
    const e = new Engine(reg, f.header.camera)
    const out: TangibleEvent[] = []
    let last = 0
    for (const fr of f.frames) {
      for (let t = last + e.tickMs; t < fr.t; t += e.tickMs) out.push(...e.tick(t))
      out.push(...e.step({ t: fr.t, intrinsics: f.header.intrinsics, markers: fr.markers }))
      last = fr.t
    }
    return out
  }
  // Before (3 fps, frames every 333 ms > unfocusMs 300): focus and unfocus alternated every frame or two.
  it.each([2, 3, 4])("%i fps, object held in focus for 6 s: one focus, no unfocus, no disappear", (fps) => {
    const s: Scene = { name: "slow", intrinsics: k, camera: preset("egocentric"), fps, durationMs: 6000, noisePx: 0.4, seed: fps,
      cameraPose: still(lookAt([0, 0, 0], [0, 1, 0], [0, 0, 1])), things: { a: still({ position: [0, 0.3, 0], rotation: facingY }) } }
    const ev = withTicks(synthesize(s, one), one)
    expect({ focus: named(ev, "focus").length, unfocus: named(ev, "unfocus").length, disappear: named(ev, "disappear").length }, list(ev)).toEqual({ focus: 1, unfocus: 0, disappear: 0 })
  })
  it("at 30 fps the configured delays are unchanged: hidden 400 ms gives unfocus, not disappear", () => {
    const s: Scene = { name: "fast", intrinsics: k, camera: preset("egocentric"), fps: 30, durationMs: 3000, noisePx: 0.3, seed: 1, occlusions: [{ thing: "a", fromMs: 1500, toMs: 1900 }],
      cameraPose: still(lookAt([0, 0, 0], [0, 1, 0], [0, 0, 1])), things: { a: still({ position: [0, 0.3, 0], rotation: facingY }) } }
    const ev = withTicks(synthesize(s, one), one)
    expect(named(ev, "unfocus").length).toBe(1)
    expect(named(ev, "disappear")).toEqual([])
  })
})

describe("7. a throwing handler without onError does not crash the process", () => {
  const g = globalThis as unknown as { console: { error: (...a: unknown[]) => void }; process?: { on(n: string, h: (e: unknown) => void): void; off(n: string, h: (e: unknown) => void): void }; setTimeout: (f: () => void, ms: number) => void }
  const fx = synthesize({ name: "h", intrinsics: k, camera: preset("overhead"), fps: 30, durationMs: 600, cameraPose: still(lookAt([0, 0, 0.5], [0, 0, 0], [0, 1, 0])), things: { a: still(poseOf([0, 0, 0])) } }, one)
  const source = (): DetectionInput => {
    let cb: ((f: DetectionFrame) => void) | null = null
    return { subscribe: (c) => { cb = c; return () => { cb = null } }, start: async () => { for (const f of fx.frames) cb?.({ t: f.t, intrinsics: k, markers: f.markers }) }, stop: () => {} }
  }
  it("default: reported with console.error and kept in errors(); no unhandled rejection", async () => {
    const rejections: unknown[] = []
    const onRejection = (e: unknown) => { rejections.push(e) }
    g.process?.on("unhandledRejection", onRejection)
    const logged: unknown[][] = []
    const original = g.console.error
    g.console.error = (...a: unknown[]) => { logged.push(a) }
    try {
      const t = await createTangible({ registry: one, camera: preset("overhead"), source: source(), autoStart: false })
      t.on("appear", () => { throw new Error("app bug") })
      await t.start()
      await new Promise<void>((r) => g.setTimeout(r, 20))
      expect(rejections).toEqual([])
      expect(logged.length).toBe(1)
      expect(String(logged[0]![1])).toContain("app bug")
      expect(t.errors().map(String)).toEqual(["Error: app bug"])
    } finally {
      g.console.error = original
      g.process?.off("unhandledRejection", onRejection)
    }
  })
  it("onError can still make it fatal", async () => {
    const t = await createTangible({ registry: one, camera: preset("overhead"), source: source(), autoStart: false, onError: (e) => { throw e } })
    t.on("appear", () => { throw new Error("app bug") })
    await expect(t.start()).rejects.toThrow("app bug")
  })
})

describe("8. thresholds are validated strictly", () => {
  const bad: Array<[string, unknown, string]> = [
    ["unknown key", { apear: { minFrames: 2 } }, "thresholds.apear: unknown key"],
    ["unknown nested key", { focus: { minSise: 0.01 } }, "thresholds.focus.minSise: unknown key"],
    ["enum", { rotated: { mode: "steps" } }, "thresholds.rotated.mode"],
    ["not finite", { disappearMs: Number.NaN }, "thresholds.disappearMs"],
    ["not positive", { rotated: { angleDeg: 0 } }, "thresholds.rotated.angleDeg"],
    ["notchAt out of (0, 1]", { rotated: { notchAt: 1.5 } }, "thresholds.rotated.notchAt"],
    ["confidence.min out of [0, 1]", { confidence: { min: 2 } }, "thresholds.confidence.min"],
    ["minFrames > ofLast", { appear: { minFrames: 6 } }, "thresholds.appear.minFrames: must be <= appear.ofLast (5)"],
    ["near >= apart", { near: { near: 0.2 } }, "thresholds.near.apart: must be > near.near (0.2)"],
    ["zone lo >= hi", { focus: { zone: { x: [0.8, 0.2] } } }, "thresholds.focus.zone.x"],
    ["ramp a >= b", { confidence: { ramps: { sidePx: [60, 20] } } }, "thresholds.confidence.ramps.sidePx"],
    ["wrong type", { stable: "big" }, "thresholds.stable"],
  ]
  it.each(bad)("%s: Engine and createTangible throw a message naming the path", async (_n, th, msg) => {
    expect(() => new Engine(one, preset("overhead"), th as never)).toThrow(msg)
    const src: DetectionInput = { subscribe: () => () => {}, start: async () => {}, stop: () => {} }
    await expect(createTangible({ registry: one, camera: preset("overhead"), source: src, thresholds: th as never })).rejects.toThrow(msg)
  })
  it("valid partial thresholds and the defaults pass", () => {
    expect(mergeThresholds(undefined)).toEqual(defaultThresholds)
    expect(mergeThresholds({ near: { near: 0.05, apart: 0.08 }, rotated: { mode: "step", angleDeg: 30 }, focus: { maxDistance: 0.6 } }).near.apart).toBe(0.08)
  })
})

describe("9. one definition of absolute events, matching the engine", () => {
  it("catalog families and requirements agree with ABSOLUTE_EVENTS and REFERENCE_EVENTS", () => {
    const abs = EVENT_NAMES.filter((n) => EVENT_CATALOG[n].family === "absolute")
    expect([...abs].sort()).toEqual([...ABSOLUTE_EVENTS].sort())
    expect(EVENT_NAMES.filter((n) => EVENT_CATALOG[n].requires === "reference").sort()).toEqual([...REFERENCE_EVENTS].sort())
    expect(EVENT_NAMES.filter((n) => EVENT_CATALOG[n].requires === "worldFrame")).toEqual(["moved"])
    for (const n of REFERENCE_EVENTS) expect(ABSOLUTE_EVENTS as readonly string[]).toContain(n)
  })
  const zoned = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }], references: [{ id: "ref", markers: [{ id: 10, size: 0.08 }],
    zones: [{ id: "z", shape: "box", center: [0.2, 0, 0], halfExtents: [0.05, 0.05, 0.05] }], surfaces: [{ id: "s", size: [0.6, 0.6] }] }] })
  const a = keyframes([{ t: 0, pose: poseOf([0, 0, 0]) }, { t: 1500, pose: poseOf([0, 0, 0]) }, { t: 2000, pose: poseOf([0, 0, 0.08]) }, { t: 2500, pose: poseOf([0.2, 0, 0.08]) }, { t: 3000, pose: poseOf([0.2, 0, 0]) }])
  const base = { intrinsics: k, fps: 30, durationMs: 4500, noisePx: 0.3, seed: 4, things: { ref: still(poseOf([-0.1, 0.05, 0])), a } } as const
  const run = (s: Scene) => runFixture(synthesize(s, zoned), zoned, { flushMs: 0 }).events
  it("fixed camera without a reference in view: moved yes, surface and zone events never", () => {
    const ev = run({ ...base, name: "no-ref", camera: preset("overhead"), cameraPose: still(lookAt([0.1, 0, 0.6], [0.1, 0, 0], [0, 1, 0])), occlusions: [{ thing: "ref", fromMs: 0, toMs: 99999 }] })
    expect(named(ev, "moved").length).toBeGreaterThan(0)
    expect(named(ev, ...REFERENCE_EVENTS)).toEqual([])
  })
  it("mobile camera without a reference in view: no absolute event at all", () => {
    const ev = run({ ...base, name: "mobile-no-ref", camera: preset("egocentric"), cameraPose: still(lookAt([0.1, 0, 0.6], [0.1, 0, 0], [0, 1, 0])), occlusions: [{ thing: "ref", fromMs: 0, toMs: 99999 }] })
    expect(named(ev, ...ABSOLUTE_EVENTS)).toEqual([])
  })
})

describe("10. CameraConfig.reference is descriptive: the engine derives what is observable from the data", () => {
  it("the same frames give the same events whatever reference is declared", () => {
    const s: Scene = { name: "decl", intrinsics: k, camera: preset("handheld"), gravityWorld: [0, 0, -1], fps: 30, durationMs: 3000, noisePx: 0.4, seed: 9,
      cameraPose: keyframes([{ t: 0, pose: lookAt([0, -0.35, 0.45], [0, 0, 0], [0, 0, 1]) }, { t: 3000, pose: lookAt([0.1, -0.3, 0.45], [0, 0, 0], [0, 0, 1]) }]),
      things: { ref: still(poseOf([-0.1, 0.05, 0])), a: keyframes([{ t: 0, pose: poseOf([0.08, 0, 0]) }, { t: 1200, pose: poseOf([0.08, 0, 0]) }, { t: 1800, pose: poseOf([0.08, 0.08, 0]) }]) } }
    const f = synthesize(s, withRef)
    const runs = (["none", "marker", "gravity"] as const).map((reference) => JSON.stringify(runFixture({ ...f, header: { ...f.header, camera: { mobility: "mobile", reference } } }, withRef, { flushMs: 0 }).events))
    expect(runs[1]).toBe(runs[0])
    expect(runs[2]).toBe(runs[0])
  })
})
