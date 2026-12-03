import { describe, expect, it } from "vitest"
import { PHRASES } from "./phrases.js"
import { head, held, label, listen, lying } from "./testing.js"

const labels = new Map([[3, label("Paracetamol 1000", "Morning and evening")], [4, label("Ibuprofen 400")]])
const NEAR: [number, number, number] = [0, 0.03, 0.38] // held in front, just below eye level, 38 cm
const texts = (r: { said: Array<{ text: string }> }) => r.said.map((s) => s.text)

describe("Talking Objects, replayed with a head-mounted camera", () => {
  for (const realism of [false, true]) {
    const tag = realism ? " (realism: hand occlusion, blur)" : ""

    it(`picking up a box says its name and note, once${tag}`, async () => {
      const cam = head()
      const r = await listen({ 3: held(cam, [{ t: 0, at: [0.25, 0.35, 0.7] }, { t: 1000, at: [0.25, 0.35, 0.7] }, { t: 1800, at: NEAR }], [[1000, 6000]]) }, cam, 6000, labels, { realism })
      expect(texts(r)).toEqual(["Paracetamol 1000. Morning and evening"])
    })

    it(`turning the box over while holding it does not repeat the name${tag}`, async () => {
      const cam = head()
      const r = await listen({ 3: held(cam, [{ t: 0, at: NEAR }, { t: 2000, at: NEAR }, { t: 2600, at: NEAR, flip: 1 }, { t: 6000, at: NEAR, flip: 1 }]) }, cam, 6000, labels, { realism })
      expect(texts(r)).toEqual(["Paracetamol 1000. Morning and evening"])
    })
  }

  it("two boxes held together: both names, never one alone", async () => {
    const cam = head()
    const r = await listen({
      3: held(cam, [{ t: 0, at: [-0.05, 0.03, 0.38] }]),
      4: held(cam, [{ t: 0, at: [0.06, 0.03, 0.38] }]),
    }, cam, 3000, labels)
    expect(texts(r)).toEqual([PHRASES.two(["Paracetamol 1000", "Ibuprofen 400"])])
  })

  it("a box held too far away: asks to bring it closer, never says a name", async () => {
    const cam = head()
    const r = await listen({ 3: held(cam, [{ t: 0, at: [0, 0.1, 0.95] }]) }, cam, 4000, labels)
    expect(texts(r).length).toBeGreaterThan(0)
    expect(texts(r).every((s) => s === PHRASES.tooFar || s === PHRASES.notRecognised)).toBe(true)
  })

  it("putting the box down and picking it up again after a while says it again", async () => {
    const cam = head()
    const r = await listen({ 3: held(cam, [{ t: 0, at: NEAR }], [[0, 2000], [5000, 8000]]) }, cam, 8000, labels)
    expect(texts(r)).toEqual(["Paracetamol 1000. Morning and evening", "Paracetamol 1000. Morning and evening"])
  })

  it("an unlabelled box says so", async () => {
    const cam = head()
    const r = await listen({ 7: held(cam, [{ t: 0, at: NEAR }]) }, cam, 3000, labels)
    expect(texts(r)).toEqual([PHRASES.unlabelled])
  })

  it("looking around a room with boxes on a shelf: no name, and a soft 'listening' sound after 20 s", async () => {
    const cam = head([{ t: 0, yawDeg: -40 }, { t: 12000, yawDeg: 40 }, { t: 24000, yawDeg: -40 }])
    const r = await listen({ 3: lying([1.5, 2.5, 0.9]), 4: lying([-1.6, 2.4, 0.9]) }, cam, 24000, labels)
    expect(r.said).toEqual([]) // nothing is said about boxes merely seen around the room
    expect(r.earcons.some((e) => e.text === "idle" && e.t >= 19000)).toBe(true)
  })
})
