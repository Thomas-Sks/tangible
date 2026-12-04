import { describe, expect, it } from "vitest"
import { silentWav } from "./voice.js"

describe("silent unlock clip", () => {
  it("is a well-formed 8 kHz 8-bit mono WAV of silence", () => {
    const b = Uint8Array.from(atob(silentWav().split(",")[1]!), (c) => c.charCodeAt(0))
    const v = new DataView(b.buffer)
    const tag = (o: number) => String.fromCharCode(...b.slice(o, o + 4))
    expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"])
    expect(v.getUint32(4, true)).toBe(b.length - 8)
    expect([v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true)]).toEqual([1, 8000, 8])
    expect(b.slice(44).every((x) => x === 128)).toBe(true)
  })
})
