import { describe, expect, it } from "vitest"
import { cardSheetSvg } from "./print.js"

describe("printable cards", () => {
  it("is an A4 SVG with four card faces and the 4 card markers at 40 mm", () => {
    const svg = cardSheetSvg()
    expect(svg).toContain('width="210mm" height="297mm"')
    expect((svg.match(/SUMMON/g) ?? []).length).toBe(2)
    expect((svg.match(/SHIELD/g) ?? []).length).toBe(2)
    // 40 mm marker = 6 cells of 6.667 mm.
    expect(svg).toContain('width="6.667" height="6.667"')
    expect(svg).toContain("must measure 40 mm")
  })
})
