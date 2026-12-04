import { Engine, loadRegistry } from "@tangible/core"

export interface Frame {
  t: number
  intrinsics: { fx: number; fy: number; cx: number; cy: number; width: number; height: number }
  markers: { id: number; corners: [[number, number], [number, number], [number, number], [number, number]] }[]
}
export type PageEvent = { t: number; page: number }

/** One object "book": face A = marker 3, face B = marker 4 (back of the card, turned 180 deg about x). */
export const bookRegistryJson = {
  version: 1,
  dictionary: "DICT_4X4_50",
  objects: [{
    id: "book", restHeight: 0, data: {}, markers: [
      { id: 3, size: 0.06, face: "A" },
      { id: 4, size: 0.06, face: "B", pose: { position: [0, 0, 0], rotation: [1, 0, 0, 0] } },
    ],
  }],
}

/** Page turns from a recorded session: the core's `faceChanged` (continuity, stability, confidence) drives the page. */
export function pages(frames: Frame[]): PageEvent[] {
  const registry = loadRegistry(bookRegistryJson)
  const engine = new Engine(registry, { mobility: "fixed", reference: "none" })
  const out: PageEvent[] = []
  let page = 0
  for (const f of frames) {
    const events = engine.step({
      t: f.t,
      intrinsics: { ...f.intrinsics, dist: [], source: "estimated" },
      markers: f.markers.filter((m) => m.id === 3 || m.id === 4),
    })
    for (const e of events) {
      if (e.name !== "faceChanged" || e.object !== "book") continue
      if (e.from === "A" && e.to === "B") page += 1
      else if (e.from === "B" && e.to === "A") page -= 1
      else continue
      out.push({ t: e.t, page })
    }
  }
  return out
}
