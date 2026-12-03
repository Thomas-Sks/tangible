import { z } from "zod"

export type Player = 0 | 1
export const PLAYERS: readonly Player[] = [0, 1]

/** Schema of each card's `data` in the registry. */
export const cardDataSchema = z.object({ player: z.union([z.literal(0), z.literal(1)]) })

export const CARD_MARKER_SIZE = 0.04
export const CARD_OBJECT_ID = ["card-1", "card-2"] as const

/** Two cards, a different marker on each side. Front ids 1 and 3, back ids 2 and 4. */
export const cardRegistry = {
  version: 1,
  dictionary: "DICT_4X4_50",
  objects: PLAYERS.map((p) => ({
    id: CARD_OBJECT_ID[p],
    markers: [
      { id: 1 + 2 * p, size: CARD_MARKER_SIZE, face: "front" },
      // Back marker: same centre, rotated 180 degrees about the card's y axis.
      { id: 2 + 2 * p, size: CARD_MARKER_SIZE, face: "back", pose: { position: [0, 0, 0], rotation: [0, 1, 0, 0] } },
    ],
    data: { player: p },
  })),
  references: [],
}

export const cameraConfig = { mobility: "fixed", reference: "none" } as const

/**
 * Core thresholds tuned for this game (app configuration, not a core change).
 * A strike lands when the card centres come within 12 cm (cards touching side by side are about 6.5 cm apart),
 * so a push does not need full contact. Players pull back past 16 cm to charge again.
 */
export const coreThresholds = {
  near: { near: 0.12, apart: 0.16 },
  // Selection: one notch per quarter turn of the card, emitted while the hand is still turning it.
  rotated: { mode: "step", angleDeg: 90 },
} as const

export const playerOf = (objectId: string): Player | null =>
  objectId === CARD_OBJECT_ID[0] ? 0 : objectId === CARD_OBJECT_ID[1] ? 1 : null
