export type Passive = "iron-shield" | "none" | "shield-heal" | "hex"

export interface Monster {
  readonly id: string
  readonly name: string
  readonly tagline: string
  readonly hp: number
  readonly power: number
  /** Milliseconds to fill one energy pip. */
  readonly pipMs: number
  readonly passive: Passive
  readonly passiveText: string
}

export const MONSTERS: readonly Monster[] = [
  { id: "pumpkin-king", name: "Pumpkin King", tagline: "A grinning jack-o'-lantern brute", hp: 14, power: 2, pipMs: 1200, passive: "iron-shield", passiveText: "Its shield blocks all damage" },
  { id: "wisp", name: "Wisp", tagline: "A ghost that never stops moving", hp: 8, power: 2, pipMs: 600, passive: "none", passiveText: "Fastest charge" },
  { id: "mummy", name: "Mummy", tagline: "Wrapped, patient, hard to finish", hp: 11, power: 2, pipMs: 900, passive: "shield-heal", passiveText: "Heals 1 HP when it raises its shield" },
  { id: "hex-witch", name: "Hex Witch", tagline: "Hits hard, curses harder", hp: 10, power: 3, pipMs: 1000, passive: "hex", passiveText: "A full-energy hit drains the enemy's energy" },
]

/** Rounds needed to win the match. One round: the first K.O. wins. */
export const ROUNDS_TO_WIN = 1
export const MAX_PIPS = 3
export const SHIELD_REDUCTION = 0.75
export const SHIELD_HEAL_COOLDOWN_MS = 3000
