import { describe, expect, it } from "vitest"
import { stickerPages } from "./print.js"
import { product } from "./testing.js"

describe("sticker pages", () => {
  it("prints each layout at exact size, with a 20 mm check square, and paginates", () => {
    const used = new Set<number>()
    const items = [product("Box A", "box", used), product("Syrup", "bottle", used, { diameterMm: 55 }), product("Drops", "small", used)]
    const pages = stickerPages(items)
    expect(pages[0]).toContain('width="20" height="20"') // check square
    expect(pages[0]).toContain('width="210mm" height="297mm"')
    expect(pages[0]).toContain('width="4.167" height="4.167"') // 25 mm box sticker: 6 cells of 4.167 mm
    expect(pages[0]).toContain('width="3.333" height="3.333"') // 20 mm band sticker
    expect(pages[0]).toContain('width="2.5" height="2.5"') // 15 mm cap sticker
    expect(pages[0]).toContain(`width="${(Math.round(Math.PI * 55 * 1000) / 1000).toString()}"`) // band length = circumference
    const many = Array.from({ length: 30 }, (_, i) => product(`Box ${i}`, "box", used))
    expect(stickerPages(many).length).toBeGreaterThan(1)
  })
  it("escapes product names", () => {
    const used = new Set<number>()
    expect(stickerPages([product("<b>x</b>", "small", used)])[0]).toContain("&lt;b&gt;x&lt;/b&gt;")
  })
})
