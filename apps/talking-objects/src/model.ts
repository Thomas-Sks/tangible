import { z } from "zod"
import { quat, type Pose } from "@tangible/core"

export const DICTIONARY = "DICT_4X4_250"
export const ID_COUNT = 250

export const containerSchema = z.enum(["box", "bottle", "small"])
export type Container = z.infer<typeof containerSchema>

/** A product prepared by the helper. `markers` are allocated by the app; poses come from `layout()`. */
export const productSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{4,40}$/),
  name: z.string().trim().min(1).max(80),
  note: z.string().trim().max(200).optional(),
  container: containerSchema,
  stickerMm: z.union([z.literal(15), z.literal(20), z.literal(25)]),
  diameterMm: z.number().min(15).max(150).optional(),
  markers: z.array(z.number().int().min(0).max(ID_COUNT - 1)).min(1).max(6),
  updatedAt: z.number(),
})
export type Product = z.infer<typeof productSchema>

/** What the user's phone receives: products plus their announcement audio (base64 mp3, optional). */
export const kitSchema = z.object({
  app: z.literal("talking-objects"),
  version: z.literal(2),
  createdAt: z.number(),
  products: z.array(productSchema).max(120),
  audio: z.record(z.string(), z.string().max(400_000)).default({}),
})
export type Kit = z.infer<typeof kitSchema>

export const DEFAULT_STICKER: Record<Container, 15 | 20 | 25> = { box: 25, bottle: 20, small: 15 }

/** How many stickers a container needs (P2). */
export function stickerCount(container: Container, stickerMm: number, diameterMm = 50): number {
  if (container === "box") return 2
  if (container === "small") return 1
  return Math.min(6, Math.max(3, Math.ceil((Math.PI * diameterMm) / (1.6 * stickerMm))))
}

export interface Placed { readonly id: number; readonly face: string; readonly pose: Pose }

/**
 * Sticker poses in the object frame (metres). Object frame: y along the bottle axis / box height, z out of the
 * front face. Each sticker's own z is its outward normal, which is what the core needs.
 */
export function layout(p: Pick<Product, "container" | "markers" | "diameterMm">): Placed[] {
  if (p.container === "box") {
    const half = 0.01 // stickers on opposite faces of a ~2 cm thick box
    return [
      { id: p.markers[0]!, face: "front", pose: { position: [0, 0, half], rotation: quat.identity } },
      { id: p.markers[1]!, face: "back", pose: { position: [0, 0, -half], rotation: quat.fromAxisAngle([0, 1, 0], Math.PI) } },
    ]
  }
  if (p.container === "small") return [{ id: p.markers[0]!, face: "top", pose: { position: [0, 0, 0], rotation: quat.identity } }]
  const r = (p.diameterMm ?? 50) / 2000
  return p.markers.map((id, k) => {
    const a = (2 * Math.PI * k) / p.markers.length
    const q = quat.fromAxisAngle([0, 1, 0], a)
    return { id, face: `side-${k + 1}`, pose: { position: [r * Math.sin(a), 0, r * Math.cos(a)], rotation: q } }
  })
}

/** Pick free marker ids for a product. Throws when the dictionary is full. */
export function allocate(used: ReadonlySet<number>, count: number): number[] {
  const out: number[] = []
  for (let id = 0; id < ID_COUNT && out.length < count; id++) if (!used.has(id)) out.push(id)
  if (out.length < count) throw new Error("No free sticker codes left: remove unused products first.")
  return out
}

export function buildRegistry(products: readonly Product[]) {
  return {
    version: 1,
    dictionary: DICTIONARY,
    objects: products.map((p) => ({
      id: p.id,
      markers: layout(p).map((m) => ({ id: m.id, size: p.stickerMm / 1000, face: m.face, pose: { position: m.pose.position, rotation: m.pose.rotation } })),
      data: { name: p.name, ...(p.note ? { note: p.note } : {}) },
    })),
    references: [],
  }
}
export const productDataSchema = z.object({ name: z.string(), note: z.string().optional() })

/** Head-mounted camera, no reference: a mobile camera (absolute events off by design). */
export const cameraConfig = { mobility: "mobile", reference: "none" } as const

/**
 * "Within reach and held" (U1), as core configuration: any sticker size, at most 45 cm away, in the lower-central
 * part of the view where the hands are, stable 300 ms.
 */
/**
 * "In the hand" distance. 0.6 m: arm's length with margin, because without calibration the phone's field of view is
 * estimated and distances can read about 20 % too long on wide phone cameras. A shelf (1 m and more) stays out.
 */
export const REACH_M = 0.6
export const coreThresholds = {
  // Small stickers on a low-resolution glasses stream: a 20-25 mm code is 25-35 px, which ArucoDetector reads reliably.
  confidence: { ramps: { sidePx: [12, 28] as [number, number], cosGrazing: [0.15, 0.5] as [number, number] } },
  focus: { minSize: 0, maxDistance: REACH_M, zone: { x: [0.15, 0.85] as [number, number], y: [0.15, 1] as [number, number] }, stableMs: 300, unfocusMs: 400 },
} as const

export const newProductId = () => `p-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("")}`
