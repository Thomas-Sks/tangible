import { describe, expect, it } from "vitest"
import { PHRASES } from "./phrases.js"
import { head, held, listen, PHONE, pickUp, product, standing } from "./testing.js"

const used = new Set<number>()
const doliprane = product("Doliprane 1000", "box", used, { note: "Morning and evening" })
const ibuprofen = product("Ibuprofen 400", "box", used)
const syrup = product("Cough syrup", "bottle", used, { diameterMm: 55 })
const drops = product("Eye drops", "small", used)
const all = [doliprane, ibuprofen, syrup, drops]
const HAND: [number, number, number] = [0, 0.1, 0.32] // in the hand, below eye level, 32 cm
const texts = (r: { said: Array<{ text: string }> }) => r.said.map((s) => s.text)

describe("Talking Objects with the glasses camera (504 x 896)", () => {
  for (const realism of [false, true]) {
    const tag = realism ? " (realism: hand occlusion, blur)" : ""
    it(`picking up a box says its name and note once, with its stored voice${tag}`, async () => {
      const cam = head()
      const r = await listen(all, { [doliprane.id]: held(cam, [{ t: 0, at: [0.25, 0.4, 0.7] }, { t: 1000, at: [0.25, 0.4, 0.7] }, { t: 1800, at: HAND }], [[1000, 6000]]) }, cam, 6000, { realism })
      expect(r.said).toEqual([{ t: expect.any(Number), text: "Doliprane 1000. Morning and evening", audioFor: doliprane.id }])
    })
    it(`turning a bottle in the hand says it once (band of stickers around it)${tag}`, async () => {
      const cam = head()
      const r = await listen(all, { [syrup.id]: held(cam, [...pickUp(500, HAND), { t: 2200, at: HAND }, { t: 5200, at: HAND, turnDeg: 200 }]) }, cam, 6500, { realism })
      expect(texts(r)).toEqual(["Cough syrup"])
    })
  }

  it("a small vial with a 15 mm sticker on the cap is read when held close", async () => {
    const cam = head()
    const r = await listen(all, { [drops.id]: held(cam, pickUp(500, [0, 0.06, 0.24])) }, cam, 3500)
    expect(texts(r)).toEqual(["Eye drops"])
  })

  it("products on a shelf in front of the user are never announced, even well detected and centred", async () => {
    const cam = head([{ t: 0, yawDeg: -15 }, { t: 6000, yawDeg: 15 }, { t: 12000, yawDeg: 0 }])
    const r = await listen(all, { [doliprane.id]: standing([0.05, 0.75, 1.35]), [ibuprofen.id]: standing([-0.1, 0.8, 1.35]), [syrup.id]: standing([0.15, 0.7, 1.3]) }, cam, 12000, { intrinsics: PHONE })
    expect(r.said).toEqual([])
  })

  it("a product on the shelf is announced only once it is taken in the hand", async () => {
    const cam = head()
    const shelf = standing([0.05, 0.75, 1.35])
    const inHand = held(cam, [{ t: 0, at: [0, 0.05, 0.32] }]) // phone camera is landscape: the hand sits a little higher in view
    const r = await listen(all, { [ibuprofen.id]: (t) => (t < 3000 ? shelf(t) : inHand(t)) }, cam, 6000, { intrinsics: PHONE })
    expect(r.said.map((s) => [s.text, s.t >= 3000])).toEqual([["Ibuprofen 400", true]])
  })

  it("two products held together: both names, never one alone", async () => {
    const cam = head()
    const r = await listen(all, { [doliprane.id]: held(cam, pickUp(500, [-0.06, 0.1, 0.32], [-0.08, 0.25, 0.6])), [ibuprofen.id]: held(cam, pickUp(500, [0.07, 0.1, 0.32], [0.12, 0.25, 0.6])) }, cam, 3500)
    expect(texts(r)).toEqual([PHRASES.two(["Doliprane 1000", "Ibuprofen 400"])])
  })

  it("putting it down and picking it up again later says it again", async () => {
    const cam = head()
    // Picked up, put back on the table (out of view), picked up again.
    const r = await listen(all, { [doliprane.id]: held(cam, [...pickUp(300, HAND), { t: 1800, at: HAND }, { t: 5000, at: [0.05, 0.25, 0.6] }, { t: 5100, at: [0.05, 0.25, 0.6] }, { t: 5800, at: HAND }], [[0, 2000], [5000, 8500]]) }, cam, 8500)
    expect(texts(r)).toEqual(["Doliprane 1000. Morning and evening", "Doliprane 1000. Morning and evening"])
  })

  it("only what is picked up: a product lying within reach is not announced until it is lifted towards the user", async () => {
    const cam = head()
    // Lying 36 cm away (within reach, centred, well detected) for 4 s, then lifted 14 cm closer.
    const r = await listen(all, { [doliprane.id]: held(cam, [{ t: 0, at: [0, 0.12, 0.36] }, { t: 4000, at: [0, 0.12, 0.36] }, { t: 4600, at: [0, 0.08, 0.22] }]) }, cam, 6500)
    expect(r.said.map((s) => [s.text, s.t >= 4000])).toEqual([["Doliprane 1000. Morning and evening", true]])
  })

  it("looking at products lying close by without picking them up says nothing", async () => {
    const cam = head([{ t: 0, yawDeg: -12 }, { t: 5000, yawDeg: 12 }, { t: 9000, yawDeg: 0 }])
    const near = (at: [number, number, number]) => held(head(), [{ t: 0, at }]) // fixed relative to the start view
    const r = await listen(all, { [doliprane.id]: near([-0.06, 0.12, 0.34]), [ibuprofen.id]: near([0.06, 0.12, 0.35]) }, cam, 9000)
    expect(r.said).toEqual([])
  })

  it("nothing said for 20 s while looking around: a soft 'listening' sound", async () => {
    const cam = head([{ t: 0, yawDeg: -40 }, { t: 12000, yawDeg: 40 }, { t: 24000, yawDeg: -40 }])
    const r = await listen(all, { [doliprane.id]: standing([1.5, 2.5, 0.9]) }, cam, 24000)
    expect(r.said).toEqual([])
    expect(r.earcons.some((e) => e.text === "idle" && e.t >= 19000)).toBe(true)
  })
})
