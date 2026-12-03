import { describe, expect, it } from "vitest"
import type { SlotData } from "./data.js"
import { Labelling } from "./labelling.js"
import { PHRASES } from "./phrases.js"

const setup = (initial: Record<number, SlotData> = {}) => {
  const said: string[] = []
  const store = new Map<number, SlotData>(Object.entries(initial).map(([k, v]) => [Number(k), v]))
  const l = new Labelling({ say: (t) => said.push(t), earcon: () => {} }, (k) => store.get(k) ?? null, (k, d) => store.set(k, d), () => 42)
  return { l, said, store }
}

describe("labelling", () => {
  it("show, name, read back, confirm: saves only after confirmation", () => {
    const { l, said, store } = setup()
    l.start(); l.onFocus(3, 0.9)
    expect(l.submit("Paracetamol 1000", "Morning and evening")).toBe(true)
    expect(store.has(3)).toBe(false) // not saved before confirmation (L3)
    expect(said.at(-1)).toBe(PHRASES.label.readBack("Paracetamol 1000", "Morning and evening"))
    l.confirm()
    expect(store.get(3)).toEqual({ label: "Paracetamol 1000", note: "Morning and evening", createdAt: 42 })
  })
  it("ignores a low-confidence focus while waiting for the box", () => {
    const { l } = setup()
    l.start(); l.onFocus(3, 0.3)
    expect(l.state.step).toBe("show")
  })
  it("reads the existing name before overwriting (L4)", () => {
    const { l, said } = setup({ 3: { label: "Old name", createdAt: 1 } })
    l.start(); l.onFocus(3, 0.9)
    expect(said.at(-1)).toBe(PHRASES.label.existing("Old name"))
  })
  it("refuses an empty name, retry goes back to typing, cancel saves nothing", () => {
    const { l, store } = setup()
    l.start(); l.onFocus(3, 0.9)
    expect(l.submit("   ")).toBe(false)
    l.submit("Salt"); l.retry()
    expect(l.state.step).toBe("name")
    l.cancel()
    expect(store.size).toBe(0)
  })
})
