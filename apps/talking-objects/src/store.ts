import { z } from "zod"
import { SLOT_COUNT, slotDataSchema, type SlotData } from "./data.js"

const DB = "talking-objects", STORE = "slots"

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
const tx = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/** Labels live on this device only (IndexedDB). Nothing is sent anywhere. */
export const store = {
  async all(): Promise<Map<number, SlotData>> {
    const out = new Map<number, SlotData>()
    for (let k = 0; k < SLOT_COUNT; k++) {
      const v = await tx<unknown>("readonly", (s) => s.get(k))
      const p = slotDataSchema.safeParse(v)
      if (p.success && p.data.label) out.set(k, p.data)
    }
    return out
  },
  save: (k: number, d: SlotData) => tx("readwrite", (s) => s.put(slotDataSchema.parse(d), k)),
  remove: (k: number) => tx("readwrite", (s) => s.delete(k)),
}

const exportSchema = z.object({ app: z.literal("talking-objects"), version: z.literal(1), slots: z.record(z.string(), slotDataSchema) })

export function exportJson(labels: ReadonlyMap<number, SlotData>): string {
  return JSON.stringify({ app: "talking-objects", version: 1, slots: Object.fromEntries([...labels].map(([k, v]) => [String(k), v])) }, null, 2)
}

/** Validates an export file; never trusts its content. */
export function parseImport(text: string): Map<number, SlotData> {
  const parsed = exportSchema.parse(JSON.parse(text))
  const out = new Map<number, SlotData>()
  for (const [k, v] of Object.entries(parsed.slots)) {
    const n = Number(k)
    if (Number.isInteger(n) && n >= 0 && n < SLOT_COUNT) out.set(n, v)
  }
  return out
}
