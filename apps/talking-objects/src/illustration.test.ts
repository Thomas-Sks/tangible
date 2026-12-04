import { markerCells } from "@tangible/devtools/sheet"
import { describe, expect, it } from "vitest"
import { illustration } from "./illustration.js"
import { DICTIONARY } from "./model.js"

const codes = (svg: string) => [...svg.matchAll(/data-code="(\d+)"/g)].map((m) => Number(m[1]))
const black = (id: number) => markerCells(id, DICTIONARY).flat().filter(Boolean).length
const cellsOf = (svg: string, id: number) => (svg.split(`data-code="${id}"`)[1]!.split("</g>")[0]!.match(/<rect class="c"/g) ?? []).length

describe("product illustration", () => {
  it("draws the real codes of a box (front visible) with all their black cells", () => {
    const svg = illustration({ container: "box", markers: [7, 8], stickerMm: 25 })
    expect(codes(svg)).toEqual([7])
    expect(cellsOf(svg, 7)).toBe(black(7))
  })
  it("shows up to three codes of a bottle band, in band order", () => {
    expect(codes(illustration({ container: "bottle", markers: [3, 4, 5, 6], stickerMm: 20, diameterMm: 60 }))).toEqual([6, 3, 4])
    expect(codes(illustration({ container: "bottle", markers: [3, 4, 5], stickerMm: 20 }))).toEqual([5, 3, 4])
  })
  it("draws the cap code of a small item", () => {
    const svg = illustration({ container: "small", markers: [12], stickerMm: 15 })
    expect(codes(svg)).toEqual([12])
    expect(cellsOf(svg, 12)).toBe(black(12))
  })
  it("contains no text, so no user input ever reaches the markup", () => {
    expect(illustration({ container: "box", markers: [1, 2], stickerMm: 25 })).not.toMatch(/<text/)
  })
})
