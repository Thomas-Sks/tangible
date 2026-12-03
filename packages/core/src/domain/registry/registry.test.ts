import { describe, expect, it } from "vitest"
import { z } from "zod"
import { createRegistry, loadRegistry } from "./registry.js"

const base = () => ({
  version: 1,
  objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }], data: { label: "x" } }, { id: "b", markers: [{ id: 2, size: 0.05 }, { id: 3, size: 0.05, face: "back" }] }],
  references: [{ id: "r", markers: [{ id: 10, size: 0.1 }], surfaces: [{ id: "top", size: [0.5, 0.3] }], zones: [{ id: "z", shape: "box", center: [0, 0, 0], halfExtents: [1, 1, 1] }] }],
})

describe("registry", () => {
  it("loads a valid registry and resolves markers", () => {
    const r = loadRegistry(base())
    expect(r.dictionary).toBe("DICT_4X4_50")
    expect(r.markers.get(3)).toMatchObject({ kind: "object", owner: "b", face: "back" })
    expect(r.markers.get(10)?.kind).toBe("reference")
    expect(r.references.get("r")?.surfaces[0]?.contactDistance).toBe(0.02)
  })
  it("reports unknown keys with a hint", () => {
    const b = base() as any
    b.objects[0].colour = "red"
    const r = createRegistry(b)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatchObject({ path: "objects.0", expected: "only known keys", received: "colour" })
  })
  it("reports wrong types with path, expected and received", () => {
    const b = base() as any
    b.objects[0].markers[0].size = "big"
    const r = createRegistry(b)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatchObject({ path: "objects.0.markers.0.size", expected: "number", received: '"big"' })
  })
  it("rejects duplicate marker ids across objects and references", () => {
    const b = base() as any
    b.references[0].markers[0].id = 2
    const r = createRegistry(b)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.some((e) => e.received.includes("already used"))).toBe(true)
  })
  it("rejects ids outside the dictionary", () => {
    const b = base() as any
    b.objects[0].markers[0].id = 50
    const r = createRegistry(b)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]?.expected).toContain("[0, 49]")
  })
  it("accepts a larger dictionary for larger ids", () => {
    const b = base() as any
    b.dictionary = "DICT_4X4_250"
    b.objects[0].markers[0].id = 200
    expect(createRegistry(b).ok).toBe(true)
  })
  it("validates app-provided data with the app schema", () => {
    const r = createRegistry(base(), { dataSchema: z.object({ label: z.string() }) })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]?.path).toBe("objects.1.data")
  })
  it("throws a readable message from loadRegistry", () => {
    expect(() => loadRegistry({ version: 2 })).toThrow(/Invalid registry/)
  })
})
