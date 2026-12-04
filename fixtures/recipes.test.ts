import { describe, expect, it } from "vitest"
import { createTangible, loadRegistry, preset, type DeepPartial, type Tangible, type Thresholds } from "@tangible/core"
import { sceneFromJson, synthesize } from "@tangible/core/testing"
import { replaySource, VirtualClock } from "@tangible/source-replay"

/**
 * The six recipes of `power/skills/recipes/SKILL.md`, executed. If you change a recipe there, change it here
 * (the skill's code is copied from this file).
 */
type V3 = [number, number, number]
const OVERHEAD = { mobility: "fixed", reference: "marker" } as const

/** Replay a scene through createTangible (the live path), with the app's handlers wired to an injected Output. */
async function play<O>(opts: {
  registry: unknown; scene: unknown; out: O; wire: (t: Tangible, out: O) => void
  camera?: typeof OVERHEAD | ReturnType<typeof preset>; thresholds?: DeepPartial<Thresholds>
}): Promise<void> {
  const registry = loadRegistry(opts.registry)
  const fixture = synthesize(sceneFromJson(opts.scene), registry)
  const clock = new VirtualClock()
  const t = await createTangible({
    registry, camera: opts.camera ?? fixture.header.camera, source: replaySource(fixture, clock), clock,
    ...(opts.thresholds ? { thresholds: opts.thresholds } : {}), autoStart: false,
    // Tests must fail on a handler error; the default does that asynchronously, an explicit onError makes it deterministic.
    onError: (e) => { throw e },
  })
  opts.wire(t, opts.out)
  await t.start()
}

const overheadCamera = [{ t: 0, eye: [0, 0, 0.5] as V3, target: [0, 0, 0] as V3, up: [0, 1, 0] as V3 }]
const REF = { id: "ref", markers: [{ id: 0, size: 0.08 }] }
const refAt = (position: V3) => ({ keyframes: [{ t: 0, position }] })

describe("recipe 1: an object placed in a zone triggers a sound", () => {
  interface Output { play(sound: "ding"): void }
  const wire = (t: Tangible, out: Output) => {
    t.on("enterZone", (e) => { if (e.reference === "ref" && e.zone === "bell") out.play("ding") })
  }
  const registry = {
    version: 1,
    objects: [{ id: "cube", markers: [{ id: 1, size: 0.05 }] }],
    // Zone numbers are metres in the reference's own frame: x along the marker's top edge, y up the marker, z out of its face.
    references: [{ ...REF, zones: [{ id: "bell", shape: "box", center: [0.15, 0.1, 0.03], halfExtents: [0.05, 0.05, 0.05] }] }],
  }
  const scene = (cube: Array<{ t: number; position: V3 }>) => ({
    name: "zone-bell", camera: OVERHEAD, durationMs: 4000, cameraPath: overheadCamera,
    things: { ref: refAt([-0.15, -0.1, 0]), cube: { keyframes: cube } },
  })
  it("rings once when the cube enters the zone", async () => {
    const rung: string[] = []
    // World position = reference position + zone coordinates (the reference is not rotated here).
    await play({ registry, out: { play: (s) => rung.push(s) }, wire, scene: scene([{ t: 0, position: [-0.25, 0, 0.03] }, { t: 1000, position: [-0.25, 0, 0.03] }, { t: 2000, position: [0, 0, 0.03] }]) })
    expect(rung).toEqual(["ding"])
  })
  it("stays silent when the cube starts inside (initial state is not an event) or never gets there", async () => {
    const rung: string[] = []
    await play({ registry, out: { play: (s) => rung.push(s) }, wire, scene: scene([{ t: 0, position: [0, 0, 0.03] }]) })
    await play({ registry, out: { play: (s) => rung.push(s) }, wire, scene: scene([{ t: 0, position: [-0.25, 0, 0.03] }, { t: 2000, position: [-0.25, 0.1, 0.03] }]) })
    expect(rung).toEqual([])
  })
})

describe("recipe 2: picking an object up announces its label (focus)", () => {
  interface Output { say(text: string): void }
  const wire = (t: Tangible, out: Output) => {
    const label = (id: string) => (t.registry.objects.get(id)?.data as { label: string } | undefined)?.label ?? id
    t.on("focus", (e) => out.say(label(e.object)))
    t.on("uncertain", (e) => { if (e.about === "focus") out.say("Hold it closer and still") })
  }
  const registry = { version: 1, objects: [{ id: "mug", markers: [{ id: 1, size: 0.05 }], data: { label: "Blue mug" } }] }
  // Head camera: OpenCV axes (x right, y down, z forward). The marker faces the camera: turned 180 degrees about y.
  const scene = {
    name: "pick-up", camera: preset("egocentric"), durationMs: 4000,
    cameraPath: [{ t: 0, eye: [0, 0, 0] as V3, target: [0, 0, 1] as V3, up: [0, -1, 0] as V3 }],
    things: { mug: { keyframes: [{ t: 0, position: [0.2, 0.1, 0.9] as V3, axis: [0, 1, 0] as V3, angleDeg: 180 }, { t: 1000, position: [0.2, 0.1, 0.9] as V3, axis: [0, 1, 0] as V3, angleDeg: 180 }, { t: 1800, position: [0, 0, 0.3] as V3, axis: [0, 1, 0] as V3, angleDeg: 180 }] } },
  }
  it("says the label once, only when the object is big and central", async () => {
    const said: string[] = []
    await play({ registry, scene, out: { say: (s) => said.push(s) }, wire })
    expect(said).toEqual(["Blue mug"])
  })
})

describe("recipe 3: two objects near each other (near / apart)", () => {
  interface Output { play(sound: "click" | "release"): void }
  const wire = (t: Tangible, out: Output) => {
    const pair = (e: { a: string; b: string }) => [e.a, e.b].sort().join("+") === "key+lock"
    t.on("near", (e) => { if (pair(e)) out.play("click") })
    t.on("apart", (e) => { if (pair(e)) out.play("release") })
  }
  const registry = { version: 1, objects: [{ id: "key", markers: [{ id: 1, size: 0.05 }] }, { id: "lock", markers: [{ id: 2, size: 0.05 }] }], references: [REF] }
  const scene = {
    name: "key-lock", camera: OVERHEAD, durationMs: 6000, cameraPath: overheadCamera,
    things: {
      ref: refAt([-0.2, -0.1, 0]), lock: { keyframes: [{ t: 0, position: [0, 0, 0] as V3 }] },
      key: { keyframes: [{ t: 0, position: [0.2, 0, 0] as V3 }, { t: 1500, position: [0.2, 0, 0] as V3 }, { t: 2500, position: [0.05, 0, 0] as V3 }, { t: 4000, position: [0.05, 0, 0] as V3 }, { t: 5000, position: [0.2, 0, 0] as V3 }] },
    },
  }
  it("clicks when they get closer than near.near and releases beyond near.apart", async () => {
    const heard: string[] = []
    await play({ registry, scene, out: { play: (s) => heard.push(s) }, wire })
    expect(heard).toEqual(["click", "release"])
  })
})

describe("recipe 4: flip a card (faceChanged)", () => {
  interface Output { show(face: string): void }
  const wire = (t: Tangible, out: Output) => { t.on("faceChanged", (e) => { if (e.object === "card") out.show(e.to) }) }
  const registry = {
    version: 1,
    // One marker per face. Both sit at the card centre; the back one is turned 180 degrees about x (quaternion [x,y,z,w]).
    objects: [{ id: "card", markers: [{ id: 1, size: 0.05, face: "front" }, { id: 2, size: 0.05, face: "back", pose: { position: [0, 0, 0], rotation: [1, 0, 0, 0] } }] }],
    references: [REF],
  }
  const scene = {
    name: "flip", camera: OVERHEAD, durationMs: 6000, cameraPath: overheadCamera,
    things: {
      ref: refAt([-0.2, -0.1, 0]),
      card: { keyframes: [{ t: 0, position: [0, 0, 0] as V3 }, { t: 2000, position: [0, 0, 0] as V3 }, { t: 2800, position: [0, 0, 0.03] as V3, axis: [1, 0, 0] as V3, angleDeg: 180 }, { t: 3000, position: [0, 0, 0] as V3, axis: [1, 0, 0] as V3, angleDeg: 180 }] },
    },
  }
  it("reports the face that is now up, once", async () => {
    const shown: string[] = []
    await play({ registry, scene, out: { show: (f) => shown.push(f) }, wire })
    expect(shown).toEqual(["back"])
  })
})

describe("recipe 5: a knob with notches (rotated, step mode)", () => {
  interface Output { setVolume(level: number): void }
  const wire = (t: Tangible, out: Output) => {
    let volume = 0
    // twistDeg is signed: positive = counter-clockwise seen by the camera. One event per notch.
    t.on("rotated", (e) => { volume = Math.min(10, Math.max(0, volume + Math.sign(e.twistDeg))); out.setVolume(volume) })
  }
  const registry = { version: 1, objects: [{ id: "knob", markers: [{ id: 1, size: 0.05 }] }] }
  const turn = (t: number, deg: number) => ({ t, position: [0, 0, 0] as V3, axis: [0, 0, 1] as V3, angleDeg: deg })
  const scene = {
    name: "knob", camera: { mobility: "fixed", reference: "none" }, durationMs: 7000,
    cameraPath: [{ t: 0, eye: [0, 0, 0.4] as V3, target: [0, 0, 0] as V3, up: [0, 1, 0] as V3 }],
    things: { knob: { keyframes: [turn(0, 0), turn(1000, 0), turn(2000, 30), turn(3000, 60), turn(4500, 60), turn(5500, 30)] } },
  }
  it("steps the volume up twice, then down once, and ignores nothing else", async () => {
    const levels: number[] = []
    await play({ registry, scene, out: { setVolume: (v) => levels.push(v) }, wire, thresholds: { rotated: { mode: "step", angleDeg: 30 } } })
    expect(levels).toEqual([1, 2, 1])
  })
})

describe("recipe 6: placed on / lifted from a surface", () => {
  interface Output { say(text: string): void }
  const wire = (t: Tangible, out: Output) => {
    t.on("placedOn", (e) => out.say(`${e.object} is on ${e.surface}`))
    t.on("liftedFrom", (e) => out.say(`${e.object} left ${e.surface}`))
  }
  const registry = {
    version: 1,
    objects: [{ id: "book", markers: [{ id: 1, size: 0.05 }] }],
    // A 40 x 30 cm rectangle centred on the reference origin, in the reference's x/y plane; contact within 1.5 cm of its plane.
    references: [{ ...REF, surfaces: [{ id: "shelf", size: [0.4, 0.3], contactDistance: 0.015 }] }],
  }
  const at = (t: number, z: number) => ({ t, position: [0.1, 0, z] as V3 })
  const scene = {
    name: "shelf", camera: OVERHEAD, durationMs: 6000, cameraPath: overheadCamera,
    things: { ref: refAt([-0.1, -0.05, 0]), book: { keyframes: [at(0, 0.1), at(1000, 0.1), at(1800, 0), at(3500, 0), at(4200, 0.1)] } },
  }
  it("says it when the book lands, and again when it leaves", async () => {
    const said: string[] = []
    await play({ registry, scene, out: { say: (s) => said.push(s) }, wire })
    expect(said).toEqual(["book is on shelf", "book left shelf"])
  })
})
