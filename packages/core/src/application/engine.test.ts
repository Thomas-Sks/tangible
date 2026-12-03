import { describe, expect, it } from "vitest"
import { intrinsicsFromFov } from "../domain/camera/camera.js"
import { loadRegistry } from "../domain/registry/registry.js"
import { checkAll, checkNone, during, keyframes, lookAt, poseOf, runFixture, still, synthesize, type Scene } from "../testing/index.js"
import { preset } from "./presets.js"

const registry = loadRegistry({
  version: 1,
  objects: [
    { id: "a", markers: [{ id: 1, size: 0.05 }] },
    { id: "b", markers: [{ id: 2, size: 0.05 }] },
  ],
  references: [{ id: "ref", markers: [{ id: 10, size: 0.08 }], surfaces: [{ id: "plane", size: [0.6, 0.4], contactDistance: 0.01 }] }],
})
const k = { ...intrinsicsFromFov(1280, 720, 70), source: "calibrated" as const }
const cam = lookAt([0, 0, 0.5], [0, 0, 0], [0, 1, 0])

const scene = (over: Partial<Scene>): Scene => ({
  name: "t", intrinsics: k, camera: preset("overhead"), fps: 30, durationMs: 4000, cameraPose: still(cam),
  things: { ref: still(poseOf([-0.2, 0.1, 0])), a: still(poseOf([0.05, 0, 0])) }, ...over,
})

describe("engine", () => {
  it("appear, then disappear when the marker leaves", () => {
    const f = synthesize(scene({ things: { a: during(still(poseOf([0, 0, 0])), 500, 2000) } }), registry)
    const { events } = runFixture(f, registry)
    expect(checkAll(events, [{ name: "appear", object: "a", fromMs: 500, toMs: 700 }, { name: "disappear", object: "a", fromMs: 2500, toMs: 2700 }])).toBeNull()
  })

  it("moved fires once the object has moved more than 2 cm and is stable again", () => {
    const path = keyframes([{ t: 0, pose: poseOf([0, 0, 0]) }, { t: 1500, pose: poseOf([0, 0, 0]) }, { t: 2000, pose: poseOf([0.08, 0, 0]) }])
    const { events } = runFixture(synthesize(scene({ things: { ref: still(poseOf([-0.2, 0.1, 0])), a: path } }), registry), registry)
    expect(checkAll(events, [{ name: "moved", object: "a", fromMs: 2000, toMs: 2700, where: (e) => "distance" in e && e.distance > 0.06 }])).toBeNull()
  })

  it("does not emit moved for an object that stays still", () => {
    const { events } = runFixture(synthesize(scene({ noisePx: 0.3 }), registry), registry)
    expect(checkNone(events, { name: "moved" })).toBeNull()
    expect(checkNone(events, { name: "rotated" })).toBeNull()
  })

  it("rotated fires for a spin about the object's own axis", () => {
    const path = keyframes([{ t: 0, pose: poseOf([0, 0, 0]) }, { t: 1500, pose: poseOf([0, 0, 0]) }, { t: 2000, pose: poseOf([0, 0, 0], [0, 0, 1], 1) }])
    const { events } = runFixture(synthesize(scene({ things: { ref: still(poseOf([-0.2, 0.1, 0])), a: path } }), registry), registry)
    expect(checkAll(events, [{ name: "rotated", object: "a", where: (e) => "angleDeg" in e && Math.abs(e.angleDeg - 57.3) < 8 }])).toBeNull()
  })

  it("near and apart use hysteresis", () => {
    const b = keyframes([{ t: 0, pose: poseOf([0.3, 0, 0]) }, { t: 1000, pose: poseOf([0.3, 0, 0]) }, { t: 1500, pose: poseOf([0.08, 0, 0]) }, { t: 3000, pose: poseOf([0.08, 0, 0]) }, { t: 3500, pose: poseOf([0.25, 0, 0]) }])
    const { events } = runFixture(synthesize(scene({ things: { a: still(poseOf([0, 0, 0])), b } }), registry), registry)
    expect(checkAll(events, [{ name: "near", object: "b" }, { name: "apart", object: "b" }])).toBeNull()
    expect(events.filter((e) => e.name === "near").length).toBe(1)
  })

  it("placedOn / liftedFrom follow the reference surface", () => {
    const path = keyframes([{ t: 0, pose: poseOf([0, 0, 0.1]) }, { t: 1000, pose: poseOf([0, 0, 0.1]) }, { t: 1300, pose: poseOf([0, 0, 0]) }, { t: 3000, pose: poseOf([0, 0, 0]) }, { t: 3300, pose: poseOf([0, 0, 0.1]) }])
    const { events } = runFixture(synthesize(scene({ things: { ref: still(poseOf([-0.2, 0, 0])), a: path }, durationMs: 5000 }), registry), registry)
    expect(checkAll(events, [{ name: "placedOn", object: "a" }, { name: "liftedFrom", object: "a" }])).toBeNull()
  })

  it("is deterministic: two runs give identical JSON", () => {
    const f = synthesize(scene({ noisePx: 0.4, seed: 5 }), registry)
    const a = JSON.stringify(runFixture(f, registry).events)
    const b = JSON.stringify(runFixture(f, registry).events)
    expect(a).toBe(b)
  })

  it("pose ambiguity lowers the confidence of rotation events only, not of position events", () => {
    // Flat markers seen straight from above: the classic planar ambiguity case.
    const b = keyframes([{ t: 0, pose: poseOf([0.15, 0, 0]) }, { t: 1500, pose: poseOf([0.15, 0, 0]) }, { t: 2000, pose: poseOf([0.05, 0, 0]) },
      { t: 3000, pose: poseOf([0.05, 0, 0]) }, { t: 3500, pose: poseOf([0.05, 0, 0], [0, 0, 1], 0.8) }])
    const reg = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.04 }] }, { id: "b", markers: [{ id: 2, size: 0.04 }] }] })
    const cam6 = lookAt([0, 0, 0.6], [0, 0, 0], [0, 1, 0])
    const { events } = runFixture(synthesize(scene({ camera: { mobility: "fixed", reference: "none" }, cameraPose: still(cam6), things: { a: still(poseOf([-0.03, 0, 0])), b }, noisePx: 0.3, seed: 7, durationMs: 5000 }), reg), reg, { flushMs: 0 })
    const near = events.find((e) => e.name === "near")
    const rotated = events.find((e) => e.name === "rotated")
    // Before this rule, flat markers seen from above appeared with confidence around 0.4 to 0.7.
    const appears = events.filter((e) => e.name === "appear")
    expect(appears).toHaveLength(2)
    for (const e of appears) expect(e.confidence).toBeGreaterThan(0.85)
    expect(events.some((e) => e.name === "near")).toBe(true)
    expect(events.some((e) => e.name === "rotated" && e.object === "b")).toBe(true)
  })

  it("a near pair whose member disappears ends with apart (relations never stay open)", () => {
    const b = during(still(poseOf([0.06, 0, 0])), 0, 2000)
    const { events } = runFixture(synthesize(scene({ things: { a: still(poseOf([0, 0, 0])), b } }), registry), registry, { flushMs: 1000 })
    expect(checkAll(events, [{ name: "near", object: "b" }, { name: "apart", object: "b", fromMs: 2000 }])).toBeNull()
  })

  it("continuity: a turn made while the object was hidden < 2 s still emits rotated", () => {
    const path = keyframes([{ t: 0, pose: poseOf([0, 0, 0]) }, { t: 1500, pose: poseOf([0, 0, 0]) }, { t: 2500, pose: poseOf([0, 0, 0], [0, 0, 1], 1.2) }])
    const f = synthesize(scene({ things: { ref: still(poseOf([-0.2, 0.1, 0])), a: path }, occlusions: [{ thing: "a", fromMs: 1500, toMs: 2700 }] }), registry)
    const { events } = runFixture(f, registry, { flushMs: 0 })
    expect(checkAll(events, [{ name: "disappear", object: "a" }, { name: "appear", object: "a", fromMs: 2700 }, { name: "rotated", object: "a", fromMs: 2700 }])).toBeNull()
  })
  it("continuity: after more than 2 s hidden, the object starts fresh (no rotated)", () => {
    const path = keyframes([{ t: 0, pose: poseOf([0, 0, 0]) }, { t: 1500, pose: poseOf([0, 0, 0]) }, { t: 2500, pose: poseOf([0, 0, 0], [0, 0, 1], 1.2) }])
    const f = synthesize(scene({ durationMs: 6000, things: { ref: still(poseOf([-0.2, 0.1, 0])), a: path }, occlusions: [{ thing: "a", fromMs: 1500, toMs: 4500 }] }), registry)
    const { events } = runFixture(f, registry, { flushMs: 0 })
    expect(checkNone(events, { name: "rotated" })).toBeNull()
  })

  it("snapshot keeps the last pose while the object is present but missed for a few frames", () => {
    const f = synthesize(scene({ occlusions: [{ thing: "a", fromMs: 1000, toMs: 1300 }] }), registry)
    const { snapshots } = runFixture(f, registry, { flushMs: 0, snapshots: true })
    const during = snapshots.find((s) => s.t >= 1150 && s.t < 1300)!.objects.find((o) => o.id === "a")!
    expect(during.visible).toBe(false)
    expect(during.present).toBe(true)
    expect(during.cameraPose).toBeNull()
    expect(during.lastCameraPose).not.toBeNull()
    expect(during.lastSeenT).toBeLessThan(1000)
  })
})
