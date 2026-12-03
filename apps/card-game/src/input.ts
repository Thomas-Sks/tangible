import { quat, vec3, type PoseSnapshot, type Tangible, type TangibleEvent, type Vec3 } from "@tangible/core"
import { CARD_OBJECT_ID, PLAYERS, playerOf, type Player } from "./cards.js"
import type { CardView, Face, GameInput } from "./game.js"

/** Core events the game acts on. Doubt about any other event is irrelevant to the game. */
const GAME_EVENTS: ReadonlySet<string> = new Set(["appear", "near", "apart", "faceChanged"])

export interface InputOptions {
  /** Minimum speed toward the other card to count as an attack, m/s. */
  readonly approachSpeed?: number
  /** Window used to measure approach speed, ms. */
  readonly windowMs?: number
  /** Turn needed for one selection step, degrees. */
  readonly spinStepDeg?: number
}

/** Turns generic core events and pose snapshots into game inputs. All game meaning is decided here, not in the core. */
export class InputInterpreter {
  private readonly history: Array<Array<{ t: number; p: Vec3 }>> = [[], []]
  private readonly approach: number
  private readonly windowMs: number
  private readonly stepRad: number
  /** Per card: heading where the last spin step happened, face it was measured on, last time seen. */
  private readonly spin: Array<{ anchor: number | null; face: string | null; seenT: number }> = [
    { anchor: null, face: null, seenT: Number.NEGATIVE_INFINITY }, { anchor: null, face: null, seenT: Number.NEGATIVE_INFINITY },
  ]
  constructor(opts: InputOptions = {}) {
    this.approach = opts.approachSpeed ?? 0.05
    this.windowMs = opts.windowMs ?? 300
    this.stepRad = ((opts.spinStepDeg ?? 35) * Math.PI) / 180
  }

  onSnapshot(s: PoseSnapshot): GameInput[] {
    const out: GameInput[] = []
    const cards = PLAYERS.map((p) => {
      const o = s.objects.find((x) => x.id === CARD_OBJECT_ID[p])
      if (o?.visible && o.cameraPose) {
        const h = this.history[p]!
        h.push({ t: s.t, p: o.cameraPose.position })
        while (h.length > 2 && h[1]!.t <= s.t - this.windowMs * 2) h.shift()
        out.push(...this.spinFrom(p, o.cameraPose.rotation, o.face, s.t))
      }
      return { visible: !!o?.visible, face: (o?.face as Face | null) ?? null } satisfies CardView
    }) as unknown as [CardView, CardView]
    out.push({ type: "frame", t: s.t, cards })
    return out
  }

  /**
   * Selection spins come from the card's heading in the image, read on every frame, rather than from the core's
   * `rotated` event: a hand turning a card covers it and never holds it still, so `rotated` (which waits for
   * stability) fires late or not at all. The heading of a flat card is not affected by the planar tilt ambiguity.
   */
  private spinFrom(p: Player, q: readonly [number, number, number, number], face: string | null, t: number): GameInput[] {
    const st = this.spin[p]!
    const normal = quat.rotate(q, [0, 0, 1])
    // Only a card lying roughly face-on to the camera has a meaningful heading (not mid-flip).
    if (Math.abs(normal[2]) < 0.6) { st.anchor = null; return [] }
    const x = quat.rotate(q, [1, 0, 0])
    const heading = Math.atan2(x[1], x[0])
    if (st.anchor === null || st.face !== face || t - st.seenT > 1500) { st.anchor = heading; st.face = face; st.seenT = t; return [] }
    st.seenT = t
    const d = Math.atan2(Math.sin(heading - st.anchor), Math.cos(heading - st.anchor))
    if (Math.abs(d) < this.stepRad) return []
    st.anchor += Math.sign(d) * this.stepRad
    // Image y points down, so a decreasing heading is a counter-clockwise turn on screen: "next".
    return [{ type: "spin", t, player: p, dir: d < 0 ? 1 : -1 }]
  }

  onEvent(e: TangibleEvent): GameInput[] {
    switch (e.name) {
      case "faceChanged": {
        const p = playerOf(e.object)
        return p === null ? [] : [{ type: "flip", t: e.t, player: p, face: e.to as Face }]
      }
      case "near":
        return [{ type: "contact", t: e.t, attackers: this.attackers(e.t) }]
      case "apart":
        return [{ type: "separate", t: e.t }]
      case "uncertain": {
        // Only doubt about an event the game uses freezes a monster (the core may also doubt `moved`, which the game ignores).
        const p = playerOf(e.object)
        return p === null || !GAME_EVENTS.has(e.about) ? [] : [{ type: "doubt", t: e.t, player: p }]
      }
      case "ambiguous":
        if (!GAME_EVENTS.has(e.about)) return []
        return e.objects.map(playerOf).filter((p): p is Player => p !== null).map((player) => ({ type: "doubt" as const, t: e.t, player }))
      default:
        return []
    }
  }

  /** Who moved toward the other card in the last `windowMs`. */
  private attackers(t: number): Player[] {
    const speed = PLAYERS.map((p) => {
      const h = this.history[p]!
      const now = h[h.length - 1]
      const then = [...h].reverse().find((x) => x.t <= t - this.windowMs) ?? h[0]
      const otherNow = this.history[p === 0 ? 1 : 0]!.at(-1)
      if (!now || !then || !otherNow || now.t === then.t) return 0
      const toward = vec3.normalize(vec3.sub(otherNow.p, now.p))
      const v = vec3.scale(vec3.sub(now.p, then.p), 1000 / (now.t - then.t))
      return vec3.dot(v, toward)
    })
    const attacking = PLAYERS.filter((p) => speed[p]! >= this.approach)
    if (attacking.length) return attacking
    return [speed[0]! >= speed[1]! ? 0 : 1]
  }
}

/** Wire a Tangible instance to the game: events first, then the snapshot of the same frame (core dispatch order). */
export function connect(t: Tangible, interpreter: InputInterpreter, send: (i: GameInput) => void): () => void {
  const offs = [
    ...(["faceChanged", "near", "apart", "uncertain", "ambiguous"] as const).map((n) => t.on(n, (e) => interpreter.onEvent(e as TangibleEvent).forEach(send))),
    t.poses.subscribe((s) => interpreter.onSnapshot(s).forEach(send)),
  ]
  return () => offs.forEach((off) => off())
}
