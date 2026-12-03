import { PLAYERS, type Player } from "./cards.js"
import { MAX_PIPS, MONSTERS, ROUNDS_TO_WIN, SHIELD_HEAL_COOLDOWN_MS, SHIELD_REDUCTION } from "./monsters.js"

// ---- Inputs (produced by input.ts from core events and pose snapshots, or by the keyboard) ----

export type Face = "front" | "back"
export interface CardView { readonly visible: boolean; readonly face: Face | null }
export type GameInput =
  | { readonly type: "frame"; readonly t: number; readonly cards: readonly [CardView, CardView] }
  | { readonly type: "spin"; readonly t: number; readonly player: Player; readonly dir: 1 | -1 }
  | { readonly type: "flip"; readonly t: number; readonly player: Player; readonly face: Face }
  | { readonly type: "contact"; readonly t: number; readonly attackers: readonly Player[] }
  | { readonly type: "separate"; readonly t: number }
  | { readonly type: "doubt"; readonly t: number; readonly player: Player }
  | { readonly type: "key"; readonly t: number; readonly key: "Enter" | "Escape" | "ArrowLeft" | "ArrowRight" | "Space"; readonly player?: Player }

// ---- State ----

export type Phase = "title" | "select" | "countdown" | "fight" | "paused" | "round-over" | "match-over"

export interface PlayerState {
  readonly monster: number
  readonly locked: boolean
  readonly hp: number
  readonly pips: number
  readonly chargeMs: number
  readonly face: Face | null
  readonly visible: boolean
  readonly lastSeenT: number
  /** Until when the monster shows a "?" (display only: the core only emits events it is sure of). */
  readonly doubtUntil: number
  readonly lastHealT: number
  readonly roundsWon: number
  readonly flippedSince: boolean
}

export interface GameState {
  readonly phase: Phase
  readonly t: number
  readonly phaseT: number
  readonly round: number
  readonly near: boolean
  /** Countdown target: a new round, or resuming a paused one. */
  readonly after: "new-round" | "resume"
  readonly bothFrontSince: number | null
  readonly bothGoneSince: number | null
  readonly lostPlayer: Player | null
  readonly players: readonly [PlayerState, PlayerState]
}

export type Effect =
  | { readonly type: "phase"; readonly phase: Phase }
  | { readonly type: "select"; readonly player: Player; readonly monster: number }
  | { readonly type: "lock"; readonly player: Player; readonly locked: boolean }
  | { readonly type: "pip"; readonly player: Player; readonly pips: number }
  | { readonly type: "strike"; readonly from: Player; readonly to: Player; readonly pips: number; readonly damage: number; readonly shielded: boolean; readonly clash: boolean }
  | { readonly type: "too-weak"; readonly player: Player }
  | { readonly type: "shield"; readonly player: Player; readonly up: boolean }
  | { readonly type: "heal"; readonly player: Player; readonly amount: number }
  | { readonly type: "hex"; readonly player: Player }
  | { readonly type: "ko"; readonly player: Player }
  | { readonly type: "round-won"; readonly player: Player | null }
  | { readonly type: "match-won"; readonly player: Player }
  | { readonly type: "ignored"; readonly reason: "not-visible" }
  | { readonly type: "paused"; readonly player: Player }

export const TIMING = {
  titleHoldMs: 1000,
  countdownMs: 3000,
  roundOverMs: 3000,
  freezeMs: 500,
  /** A card must be out of sight this long before the round pauses (hands, glare and fast moves hide cards briefly). */
  lostMs: 2500,
  leaveToSelectMs: 2000,
} as const

const freshPlayer = (monster = 0): PlayerState => ({
  monster, locked: false, hp: MONSTERS[monster]!.hp, pips: 0, chargeMs: 0, face: null, visible: false,
  lastSeenT: Number.NEGATIVE_INFINITY, doubtUntil: Number.NEGATIVE_INFINITY, lastHealT: Number.NEGATIVE_INFINITY, roundsWon: 0, flippedSince: false,
})

export function initialState(over: Partial<Pick<GameState, "phase">> & { monsters?: readonly [number, number] } = {}): GameState {
  const m = over.monsters ?? [0, 0]
  return {
    phase: over.phase ?? "title", t: 0, phaseT: 0, round: 1, near: false, after: "new-round",
    bothFrontSince: null, bothGoneSince: null, lostPlayer: null,
    players: [freshPlayer(m[0]), freshPlayer(m[1])],
  }
}

const other = (p: Player): Player => (p === 0 ? 1 : 0)
const setPlayer = (s: GameState, p: Player, patch: Partial<PlayerState>): GameState => {
  const players = [...s.players] as [PlayerState, PlayerState]
  players[p] = { ...players[p], ...patch }
  return { ...s, players }
}
const resetRound = (s: GameState): GameState => ({
  ...s, near: false,
  players: s.players.map((pl) => ({ ...pl, hp: MONSTERS[pl.monster]!.hp, pips: 0, chargeMs: 0 })) as unknown as [PlayerState, PlayerState],
})

/** Pure reducer. Time comes only from inputs. */
export function step(s0: GameState, input: GameInput): { state: GameState; effects: Effect[] } {
  const fx: Effect[] = []
  let s: GameState = { ...s0, t: Math.max(s0.t, input.t) }
  const go = (phase: Phase, patch: Partial<GameState> = {}) => {
    s = { ...s, ...patch, phase, phaseT: s.t }
    fx.push({ type: "phase", phase })
  }

  if (input.type === "doubt") {
    s = setPlayer(s, input.player, { doubtUntil: input.t + TIMING.freezeMs })
    return { state: s, effects: fx }
  }

  if (input.type === "frame") {
    const prevT = s0.t
    PLAYERS.forEach((p) => {
      const c = input.cards[p]
      const before = s.players[p].face
      s = setPlayer(s, p, { visible: c.visible, ...(c.visible ? { lastSeenT: input.t } : {}) })
      // A real flip often hides the card for longer than the core's disappear delay, so the core restarts
      // tracking on the other face without a faceChanged event. A face change between frames is a flip too.
      if (c.visible && c.face && c.face !== before) {
        if (before === null) s = setPlayer(s, p, { face: c.face })
        else flip(p, c.face)
      }
    })
    const both = s.players.every((pl) => pl.visible)
    const bothFront = s.players.every((pl) => pl.visible && pl.face === "front")
    const none = s.players.every((pl) => !pl.visible)
    s = { ...s, bothFrontSince: bothFront ? (s.bothFrontSince ?? input.t) : null, bothGoneSince: none ? (s.bothGoneSince ?? input.t) : null }

    switch (s.phase) {
      case "title":
        if (s.bothFrontSince !== null && input.t - s.bothFrontSince >= TIMING.titleHoldMs) go("select")
        break
      case "countdown":
        if (input.t - s.phaseT >= TIMING.countdownMs) {
          if (s.after === "new-round") s = resetRound(s)
          go("fight")
        }
        break
      case "fight": {
        const dt = Math.max(0, input.t - prevT)
        PLAYERS.forEach((p) => {
          const pl = s.players[p]
          if (!s.near && pl.visible && pl.face === "front" && pl.pips < MAX_PIPS) {
            let charge = pl.chargeMs + dt
            let pips = pl.pips
            const per = MONSTERS[pl.monster]!.pipMs
            while (charge >= per && pips < MAX_PIPS) { charge -= per; pips++ }
            if (pips === MAX_PIPS) charge = 0
            if (pips !== pl.pips) fx.push({ type: "pip", player: p, pips })
            s = setPlayer(s, p, { pips, chargeMs: charge })
          }
        })
        const lost = PLAYERS.find((p) => input.t - s.players[p].lastSeenT > TIMING.lostMs)
        if (lost !== undefined) { fx.push({ type: "paused", player: lost }); go("paused", { lostPlayer: lost }) }
        break
      }
      case "paused":
        if (both) go("countdown", { after: "resume", lostPlayer: null })
        break
      case "round-over":
        if (input.t - s.phaseT >= TIMING.roundOverMs) {
          const winner = PLAYERS.find((p) => s.players[p].roundsWon >= ROUNDS_TO_WIN)
          if (winner !== undefined) {
            fx.push({ type: "match-won", player: winner })
            s = { ...s, players: s.players.map((pl) => ({ ...pl, flippedSince: false })) as unknown as [PlayerState, PlayerState] }
            go("match-over")
          } else go("countdown", { after: "new-round", round: s.round + 1 })
        }
        break
      case "match-over":
        if (s.bothGoneSince !== null && input.t - s.bothGoneSince >= TIMING.leaveToSelectMs) backToSelect()
        break
      case "select":
        break
    }
    return { state: s, effects: fx }
  }

  if (input.type === "key") {
    if (s.phase === "title" && input.key === "Enter") go("select")
    else if (s.phase === "select" && input.player !== undefined) {
      const p = input.player
      if (input.key === "ArrowLeft" || input.key === "ArrowRight") spin(p, input.key === "ArrowRight" ? 1 : -1)
      else if (input.key === "Space" || input.key === "Enter") lock(p, !s.players[p].locked)
    } else if (s.phase === "match-over" && input.key === "Enter") rematch()
    else if (s.phase === "match-over" && input.key === "Escape") backToSelect()
    return { state: s, effects: fx }
  }

  if (input.type === "spin") {
    if (s.phase === "select") spin(input.player, input.dir)
    return { state: s, effects: fx }
  }

  if (input.type === "flip") {
    flip(input.player, input.face)
    return { state: s, effects: fx }
  }

  if (input.type === "separate") {
    s = { ...s, near: false }
    return { state: s, effects: fx }
  }

  // contact
  if (s.phase !== "fight" || s.near) { s = { ...s, near: true }; return { state: s, effects: fx } }
  s = { ...s, near: true }
  if (PLAYERS.some((p) => !s.players[p].visible)) { fx.push({ type: "ignored", reason: "not-visible" }); return { state: s, effects: fx } }
  const clash = input.attackers.length === 2
  const before = s.players
  const damage: [number, number] = [0, 0]
  for (const a of input.attackers) {
    const target = other(a)
    const atk = before[a], def = before[target]
    const ma = MONSTERS[atk.monster]!, md = MONSTERS[def.monster]!
    if (atk.pips === 0) { fx.push({ type: "too-weak", player: a }); continue }
    const shielded = def.face === "back"
    const raw = atk.pips * ma.power
    const dmg = shielded ? (md.passive === "iron-shield" ? 0 : Math.round(raw * (1 - SHIELD_REDUCTION))) : raw
    damage[target] += dmg
    fx.push({ type: "strike", from: a, to: target, pips: atk.pips, damage: dmg, shielded, clash })
    s = setPlayer(s, a, { pips: 0, chargeMs: 0 })
    if (ma.passive === "hex" && atk.pips === MAX_PIPS) {
      s = setPlayer(s, target, { pips: 0, chargeMs: 0 })
      fx.push({ type: "hex", player: target })
    }
  }
  PLAYERS.forEach((p) => { if (damage[p]) s = setPlayer(s, p, { hp: Math.max(0, s.players[p].hp - damage[p]) }) })
  const ko = PLAYERS.filter((p) => s.players[p].hp === 0)
  if (ko.length) {
    ko.forEach((p) => fx.push({ type: "ko", player: p }))
    const winner = ko.length === 1 ? other(ko[0]!) : null
    if (winner !== null) s = setPlayer(s, winner, { roundsWon: s.players[winner].roundsWon + 1 })
    fx.push({ type: "round-won", player: winner })
    go("round-over")
  }
  return { state: s, effects: fx }

  function flip(p: Player, face: Face) {
    if (s.players[p].face === face) return
    s = setPlayer(s, p, { face })
    if (s.phase === "select") lock(p, face === "back")
    else if (s.phase === "fight") {
      fx.push({ type: "shield", player: p, up: face === "back" })
      const pl = s.players[p], m = MONSTERS[pl.monster]!
      if (face === "back" && m.passive === "shield-heal" && s.t - pl.lastHealT >= SHIELD_HEAL_COOLDOWN_MS && pl.hp < m.hp) {
        s = setPlayer(s, p, { hp: pl.hp + 1, lastHealT: s.t })
        fx.push({ type: "heal", player: p, amount: 1 })
      }
    } else if (s.phase === "match-over") {
      s = setPlayer(s, p, { flippedSince: true })
      if (s.players.every((pl) => pl.flippedSince)) rematch()
    }
  }

  function spin(p: Player, dir: 1 | -1) {
    if (s.players[p].locked) return
    const monster = (s.players[p].monster + dir + MONSTERS.length) % MONSTERS.length
    s = setPlayer(s, p, { monster, hp: MONSTERS[monster]!.hp })
    fx.push({ type: "select", player: p, monster })
  }
  function lock(p: Player, locked: boolean) {
    if (s.players[p].locked === locked) return
    s = setPlayer(s, p, { locked })
    fx.push({ type: "lock", player: p, locked })
    if (s.players.every((pl) => pl.locked)) go("countdown", { after: "new-round", round: 1 })
  }
  function rematch() {
    s = { ...s, players: s.players.map((pl) => ({ ...pl, roundsWon: 0 })) as unknown as [PlayerState, PlayerState] }
    go("countdown", { after: "new-round", round: 1 })
  }
  function backToSelect() {
    s = { ...s, players: s.players.map((pl) => ({ ...pl, roundsWon: 0, locked: false })) as unknown as [PlayerState, PlayerState] }
    go("select")
  }
}
