import { z } from "zod"

/** What the user stored for one slot. `label: null` = sticker printed but not named yet. */
export const slotDataSchema = z.object({
  label: z.string().min(1).max(80).nullable(),
  note: z.string().max(200).optional(),
  createdAt: z.number(),
})
export type SlotData = z.infer<typeof slotDataSchema>

export const SLOT_COUNT = 25
export const MARKER_SIZE = 0.05 // metres: 5 cm stickers
export const slotId = (k: number) => `slot-${k}`
export const slotOf = (objectId: string): number | null => {
  const m = /^slot-(\d+)$/.exec(objectId)
  return m ? Number(m[1]) : null
}

/** 25 slots, two stickers each (front and back of a pack): slot k uses marker ids 2k and 2k+1. */
export function buildRegistry(labels: ReadonlyMap<number, SlotData>) {
  return {
    version: 1,
    dictionary: "DICT_4X4_50",
    objects: Array.from({ length: SLOT_COUNT }, (_, k) => ({
      id: slotId(k),
      markers: [
        { id: 2 * k, size: MARKER_SIZE, face: "front" },
        { id: 2 * k + 1, size: MARKER_SIZE, face: "back", pose: { position: [0, 0, -0.02], rotation: [0, 1, 0, 0] } },
      ],
      data: labels.get(k) ?? { label: null, createdAt: 0 },
    })),
    references: [],
  }
}

export const cameraConfig = { mobility: "mobile", reference: "none" } as const
