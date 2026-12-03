import { describe, expect, it } from "vitest"
import { loadOpenCvNode } from "@tangible/source-browser/opencv-node"
import { createMarkerDetector } from "@tangible/source-browser/detector"
import { markerCells, markerSheet } from "./sheet.js"

describe("marker sheet", () => {
  it("every DICT_4X4_250 marker we draw is decoded by OpenCV (DICT_4X4_250) with the same id", async () => {
    const { cv } = await loadOpenCvNode()
    const c = cv as any
    const detector = createMarkerDetector(cv, { dictionary: "DICT_4X4_250" })
    const CELL = 12, PAD = 24, S = 6 * CELL + 2 * PAD
    for (let id = 0; id < 250; id++) {
      const img = new c.Mat(S, S, c.CV_8UC1, new c.Scalar(255))
      markerCells(id, "DICT_4X4_250").forEach((row, r) => row.forEach((black, col) => {
        if (black) c.rectangle(img, new c.Point(PAD + col * CELL, PAD + r * CELL), new c.Point(PAD + (col + 1) * CELL - 1, PAD + (r + 1) * CELL - 1), new c.Scalar(0), -1)
      }))
      const ids = detector.detectGray(img).map((d) => d.id)
      img.delete()
      expect(ids, `marker ${id}`).toEqual([id])
    }
  })

  it("produces a valid multi-page PDF with exact physical sizes", () => {
    const markers = Array.from({ length: 30 }, (_, i) => ({ id: i, sizeMm: 50, label: `object ${i}` }))
    const s = markerSheet({ markers, title: "Tangible test sheet" })
    const text = new TextDecoder().decode(s.pdf)
    expect(text.startsWith("%PDF-1.4")).toBe(true)
    expect(text.trim().endsWith("%%EOF")).toBe(true)
    expect(s.pages).toBeGreaterThan(1)
    expect(text).toContain(`/Count ${s.pages}`)
    // One black cell of a 50 mm marker is 50/6 mm = 23.622 pt.
    expect(text).toContain(" 23.622 23.622 re f")
    // xref offsets point at objects.
    const xref = Number(text.match(/startxref\n(\d+)/)![1])
    expect(text.slice(xref, xref + 4)).toBe("xref")
    const first = Number(text.slice(xref).split("\n")[3]!.slice(0, 10))
    expect(text.slice(first, first + 7)).toBe("1 0 obj")
    expect(s.svgPages[0]).toContain('width="210mm"')
  })

  it("rejects ids outside the dictionary and markers too large for the page", () => {
    expect(() => markerCells(50)).toThrow(/0..49/)
    expect(() => markerCells(250, "DICT_4X4_250")).toThrow(/0..249/)
    expect(() => markerCells(1, "DICT_5X5_50")).toThrow(/support/)
    expect(() => markerSheet({ markers: [{ id: 1, sizeMm: 400 }] })).toThrow(/does not fit/)
  })
})
