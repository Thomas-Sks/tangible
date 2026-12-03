import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { initialState, step, type GameInput } from "./game.js"
import { MONSTERS } from "./monsters.js"
import { card, play, table } from "./testing.js"

const P1 = "card-1", P2 = "card-2"
const fight = (m: [number, number] = [1, 1]) => {
  const s = initialState({ phase: "fight", monsters: m })
  return { ...s, players: s.players.map((p) => ({ ...p, face: "front" as const })) as unknown as typeof s.players }
}
const kinds = (r: { effects: Array<{ type: string }> }) => r.effects.map((e) => e.type)

describe("flow", () => {
  it("both cards visible for 1 s on the title screen leads to selection", async () => {
    const r = await play(table("title-both", 2000, { [P1]: card([{ t: 0, x: -0.15 }]), [P2]: card([{ t: 0, x: 0.15 }]) }))
    expect(r.state.phase).toBe("select")
  })
  it("one card only stays on the title screen", async () => {
    const r = await play(table("title-one", 2500, { [P1]: card([{ t: 0, x: -0.15 }]) }))
    expect(r.state.phase).toBe("title")
  })
  it("turning a card a quarter turn selects next, back a quarter turn selects previous; flipping locks; both locked starts the countdown", async () => {
    const r = await play(table("select", 7000, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 800, x: -0.15 }, { t: 1300, x: -0.15, spinDeg: 90 }, { t: 2500, x: -0.15, spinDeg: 90 }, { t: 3000, x: -0.15, spinDeg: 0 },
        { t: 4000, x: -0.15, spinDeg: 0 }, { t: 4300, x: -0.15, flip: "mid" }, { t: 4600, x: -0.15, flip: "back" }]),
      [P2]: card([{ t: 0, x: 0.15 }, { t: 4800, x: 0.15 }, { t: 5100, x: 0.15, flip: "mid" }, { t: 5400, x: 0.15, flip: "back" }]),
    }), initialState({ phase: "select" }))
    const selects = r.effects.filter((e) => e.type === "select")
    expect(selects.map((e) => (e as { monster: number }).monster)).toEqual([1, 0])
    expect(r.effects.filter((e) => e.type === "lock").map((e) => (e as { player: number }).player)).toEqual([0, 1])
    expect(r.state.phase).toBe("countdown")
  })
})

describe("real-world flips (card hidden by the hand while turning)", () => {
  it("a flip during which the card is out of sight for 0.8 s still locks the choice", async () => {
    const r = await play(table("slow-flip", 5000, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 2000, x: -0.15 }, { t: 2800, x: -0.15, flip: "back" }], [[0, 2000], [2800, 5000]]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), initialState({ phase: "select" }))
    expect(r.effects.some((e) => e.type === "lock" && e.player === 0 && e.locked)).toBe(true)
  })
  it("flipping back after a hidden flip unlocks", async () => {
    const r = await play(table("slow-unflip", 8000, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 2000, x: -0.15 }, { t: 2800, x: -0.15, flip: "back" }, { t: 5000, x: -0.15, flip: "back" }, { t: 5800, x: -0.15 }], [[0, 2000], [2800, 5000], [5800, 8000]]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), initialState({ phase: "select" }))
    const locks = r.effects.filter((e) => e.type === "lock" && e.player === 0).map((e) => (e as { locked: boolean }).locked)
    expect(locks).toEqual([true, false])
  })
})

describe("real-world spins and pushes", () => {
  it("a quarter turn works with an oblique camera (phone held at an angle)", async () => {
    const scene = table("oblique", 4000, {
      [P1]: card([{ t: 0, x: -0.12 }, { t: 1000, x: -0.12 }, { t: 2000, x: -0.12, spinDeg: 90 }]),
      [P2]: card([{ t: 0, x: 0.12 }]),
    })
    const r = await play({ ...scene, cameraPath: [{ t: 0, eye: [0, -0.4, 0.35], target: [0, 0, 0], up: [0, 0, 1] }] }, initialState({ phase: "select" }))
    expect(r.effects.filter((e) => e.type === "select").map((e) => (e as { monster: number }).monster)).toEqual([1])
  })
  it("small wobbles (±30°) never change the monster", async () => {
    const r = await play(table("wobble", 5000, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 1000, x: -0.15, spinDeg: 30 }, { t: 2000, x: -0.15, spinDeg: -30 }, { t: 3000, x: -0.15, spinDeg: 30 }, { t: 4000, x: -0.15 }]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), initialState({ phase: "select" }))
    expect(r.effects.filter((e) => e.type === "select")).toEqual([])
  })

  it("a slow hand turn with the card covered half the time still steps the monster every quarter turn", async () => {
    // 180° counter-clockwise over 2 s while the hand hides the card every other 100 ms.
    const hidden: Array<[number, number]> = [[0, 1000]]
    for (let t = 1000; t < 3000; t += 200) hidden.push([t, t + 100])
    hidden.push([3000, 5000])
    const r = await play(table("hand-turn", 5000, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 1000, x: -0.15 }, { t: 3000, x: -0.15, spinDeg: 180 }], hidden),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), initialState({ phase: "select" }))
    expect(r.effects.filter((e) => e.type === "select").map((e) => (e as { monster: number }).monster)).toEqual([1, 2])
  })

  it("pulling back past 16 cm is enough to charge again and strike again", async () => {
    const r = await play(table("short-pullback", 9000, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 2200, x: -0.15 }, { t: 2600, x: 0.08 }, { t: 3500, x: 0.08 }, { t: 3900, x: -0.02 },
        { t: 6500, x: -0.02 }, { t: 6900, x: 0.08 }]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), fight([1, 2]))
    expect(r.effects.filter((e) => e.type === "strike" && e.from === 0)).toHaveLength(2)
  })
})

describe("fight", () => {
  const apart = (ms: number) => table("charge", ms, { [P1]: card([{ t: 0, x: -0.15 }]), [P2]: card([{ t: 0, x: 0.15 }]) })

  it("charge: 2 s apart fills Wisp to 3 pips and Pumpkin King to 1", async () => {
    const r = await play(apart(2000), fight([1, 0]))
    expect(r.state.players[0].pips).toBe(3)
    expect(r.state.players[1].pips).toBe(1)
  })

  it("a push that stops 11 cm away (no full contact) still strikes", async () => {
    const r = await play(table("reach", 3500, {
      [P1]: card([{ t: 0, x: -0.2 }, { t: 2200, x: -0.2 }, { t: 2600, x: 0.04 }]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), fight([1, 2]))
    expect(r.effects.filter((e) => e.type === "strike" && e.from === 0)).toHaveLength(1)
  })

  it("strike: player 1 pushes into a still player 2: only player 1 strikes, damage = pips x power", async () => {
    const r = await play(table("strike", 3500, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 2200, x: -0.15 }, { t: 2600, x: 0.08 }]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), fight([1, 3]))
    const strikes = r.effects.filter((e) => e.type === "strike")
    expect(strikes).toHaveLength(1)
    expect(strikes[0]).toMatchObject({ from: 0, to: 1, pips: 3, damage: 6, clash: false })
    expect(r.state.players[1].hp).toBe(MONSTERS[3]!.hp - 6)
  })

  it("clash: both push at once: both strike", async () => {
    const r = await play(table("clash", 3500, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 2200, x: -0.15 }, { t: 2600, x: -0.035 }]),
      [P2]: card([{ t: 0, x: 0.15 }, { t: 2200, x: 0.15 }, { t: 2600, x: 0.035 }]),
    }), fight([1, 1]))
    const strikes = r.effects.filter((e) => e.type === "strike")
    expect(strikes.map((e) => (e as { from: number }).from).sort()).toEqual([0, 1])
    expect(strikes.every((e) => (e as { clash: boolean }).clash)).toBe(true)
  })

  it("shield: player 2 flips, then player 1 strikes with 3 pips: damage reduced by 75 %", async () => {
    const r = await play(table("shield", 4500, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 3000, x: -0.15 }, { t: 3400, x: 0.08 }]),
      [P2]: card([{ t: 0, x: 0.15 }, { t: 1000, x: 0.15 }, { t: 1300, x: 0.15, flip: "mid" }, { t: 1600, x: 0.15, flip: "back" }]),
    }), fight([3, 1]))
    const strike = r.effects.find((e) => e.type === "strike") as { damage: number; shielded: boolean; pips: number } | undefined
    expect(strike).toMatchObject({ shielded: true, pips: 3 })
    expect(strike!.damage).toBe(Math.round(3 * 3 * 0.25))
  })

  it("holding the cards together after a strike does not strike again", async () => {
    const r = await play(table("hold", 6000, {
      [P1]: card([{ t: 0, x: -0.15 }, { t: 2200, x: -0.15 }, { t: 2600, x: 0.08 }]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), fight([1, 2]))
    expect(r.effects.filter((e) => e.type === "strike")).toHaveLength(1)
  })

  it("doubt alone changes nothing; a confident contact right after it still counts", () => {
    let s = fight([1, 1])
    s = { ...s, players: s.players.map((p) => ({ ...p, pips: 3, visible: true, lastSeenT: 1000 })) as unknown as typeof s.players, t: 1000 }
    const d = step(s, { type: "doubt", t: 1000, player: 1 })
    expect(d.effects).toEqual([])
    expect(d.state.players[1].doubtUntil).toBe(1500)
    const r = step(d.state, { type: "contact", t: 1033, attackers: [0] })
    expect(kinds(r)).toContain("strike")
  })

  it("energy charges again after a strike when a card was lost for a moment while the cards touched", async () => {
    // P1 strikes, its card is covered for 1 s while still touching, then reappears far away: charging must resume.
    const r = await play(table("lost-while-near", 7000, {
      [P1]: card([{ t: 0, x: -0.2 }, { t: 2200, x: -0.2 }, { t: 2600, x: 0.07 }, { t: 3600, x: 0.07 }, { t: 3700, x: -0.2 }], [[0, 2800], [3800, 7000]]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), fight([1, 2]))
    expect(r.effects.some((e) => e.type === "strike" && e.from === 0)).toBe(true)
    expect(r.state.near).toBe(false)
    expect(r.state.players[0].pips).toBe(3)
  })

  it("a card hidden for 2 s does not pause the round", async () => {
    const r = await play(table("brief-loss", 5000, {
      [P1]: card([{ t: 0, x: -0.15 }], [[0, 1500], [3500, 5000]]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), fight())
    expect(r.effects.some((e) => e.type === "paused")).toBe(false)
  })

  it("a card hidden for 3 s pauses the round, and it resumes when the card is back", async () => {
    const r = await play(table("lost", 7000, {
      [P1]: card([{ t: 0, x: -0.15 }], [[0, 1500], [4500, 7000]]),
      [P2]: card([{ t: 0, x: 0.15 }]),
    }), fight())
    expect(r.effects.some((e) => e.type === "paused" && e.player === 0)).toBe(true)
    expect(r.effects.filter((e) => e.type === "phase").map((e) => (e as { phase: string }).phase)).toEqual(["paused", "countdown"])
  })
})

describe("match", () => {
  it("the first K.O. wins the match and shows the winner screen", () => {
    let s = fight([3, 1]) // Hex Witch (10 HP, power 3) vs Wisp (8 HP)
    let t = 0
    const run = (i: GameInput) => { s = step(s, i).state }
    const frame = () => run({ type: "frame", t: (t += 100), cards: [{ visible: true, face: "front" }, { visible: true, face: "front" }] })
    for (let round = 0; round < 1; round++) {
      while (s.phase !== "fight") frame()
      while (s.phase === "fight") {
        for (let i = 0; i < 31; i++) frame() // 3 s apart: 3 pips
        run({ type: "contact", t, attackers: [0] })
        run({ type: "separate", t: (t += 100) })
      }
    }
    while (s.phase === "round-over") frame()
    expect(s.phase).toBe("match-over")
    expect(s.players[0].roundsWon).toBe(1)
  })

  it("Mummy heals when it raises its shield, at most once every 3 s", () => {
    let s = fight([0, 2])
    s = { ...s, players: [s.players[0], { ...s.players[1], hp: 5 }] as unknown as typeof s.players }
    const flip = (t: number, face: "front" | "back") => { s = step(s, { type: "flip", t, player: 1, face }).state }
    flip(1000, "back"); flip(1500, "front"); flip(2000, "back"); flip(4500, "front"); flip(4600, "back")
    expect(s.players[1].hp).toBe(7)
  })
})

describe("doubt never changes the game (D3)", () => {
  it("any sequence of doubt and frame inputs leaves HP, selection and locks unchanged", () => {
    fc.assert(fc.property(
      fc.constantFrom("select", "fight") as fc.Arbitrary<"select" | "fight">,
      fc.array(fc.record({ kind: fc.constantFrom("doubt", "frame"), player: fc.constantFrom(0, 1) as fc.Arbitrary<0 | 1>, dt: fc.integer({ min: 1, max: 60 }) }), { maxLength: 40 }),
      (phase, seq) => {
        const start = { ...initialState({ phase, monsters: [1, 2] }) }
        let s = { ...start, players: start.players.map((p) => ({ ...p, face: "back" as const, visible: true, lastSeenT: 0 })) as unknown as typeof start.players }
        const before = JSON.stringify(s.players.map((p) => [p.hp, p.monster, p.locked]))
        let t = 0
        for (const x of seq) {
          t += x.dt
          s = step(s, x.kind === "doubt" ? { type: "doubt", t, player: x.player } : { type: "frame", t, cards: [{ visible: true, face: "back" }, { visible: true, face: "back" }] }).state
        }
        expect(JSON.stringify(s.players.map((p) => [p.hp, p.monster, p.locked]))).toBe(before)
      },
    ))
  })
})
