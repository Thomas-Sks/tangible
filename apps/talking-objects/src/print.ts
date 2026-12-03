import { markerCells } from "@tangible/devtools/sheet"
import { DICTIONARY, layout, type Product } from "./model.js"

const PAGE_W = 210, PAGE_H = 297, MARGIN = 12
const f = (n: number) => (Math.round(n * 1000) / 1000).toString()
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!)

/** One sticker: the code, one white cell of quiet zone each side, a dashed cut line. Size = black square side (mm). */
function code(id: number, x: number, y: number, size: number): string {
  const cell = size / 6
  const out = [`<rect x="${f(x - cell)}" y="${f(y - cell)}" width="${f(size + 2 * cell)}" height="${f(size + 2 * cell)}" fill="#fff" stroke="#9aa3ad" stroke-width="0.25" stroke-dasharray="1.2 0.8"/>`]
  markerCells(id, DICTIONARY).forEach((row, r) => row.forEach((black, c) => {
    if (black) out.push(`<rect x="${f(x + c * cell)}" y="${f(y + r * cell)}" width="${f(cell)}" height="${f(cell)}" fill="#000" shape-rendering="crispEdges"/>`)
  }))
  return out.join("")
}

interface Block { readonly h: number; readonly svg: (x: number, y: number) => string }

function block(p: Product): Block {
  const s = p.stickerMm, q = s / 6
  const title = (x: number, y: number) => `<text x="${f(x)}" y="${f(y)}" font-size="3.6" font-weight="600" fill="#1f2937">${esc(p.name)}</text>`
  const caption = (x: number, y: number, t: string) => `<text x="${f(x)}" y="${f(y)}" font-size="2.6" fill="#4b5563">${esc(t)}</text>`
  const placed = layout(p)
  if (p.container === "bottle") {
    const circ = Math.PI * (p.diameterMm ?? 50), step = circ / placed.length
    const h = s + 2 * q
    return {
      h: h + 14,
      svg: (x, y) => [
        title(x, y + 3.6),
        caption(x, y + 8, `Bottle band, ${p.diameterMm} mm diameter: cut along the outline, wrap around the bottle, codes upright.`),
        `<rect x="${f(x)}" y="${f(y + 10)}" width="${f(circ)}" height="${f(h)}" fill="#fff" stroke="#6b7280" stroke-width="0.3"/>`,
        ...placed.map((m, k) => code(m.id, x + k * step + (step - s) / 2, y + 10 + q, s)),
      ].join(""),
    }
  }
  const labels = p.container === "box" ? ["Front", "Back"] : ["Cap"]
  return {
    h: s + 2 * q + 16,
    svg: (x, y) => [
      title(x, y + 3.6),
      caption(x, y + 8, p.container === "box" ? "Box: one sticker on each large face." : "Small item: one sticker on the cap."),
      ...placed.map((m, k) => code(m.id, x + q + k * (s + 2 * q + 14), y + 10 + q, s) + caption(x + k * (s + 2 * q + 14), y + 10 + s + 2 * q + 3.5, labels[k]!)),
    ].join(""),
  }
}

/** A4 pages (SVG, millimetres). Page 1 starts with a 20 mm check square to measure before printing everything. */
export function stickerPages(products: readonly Product[]): string[] {
  const pages: string[][] = [[]]
  let y = MARGIN
  const header = [
    `<text x="${MARGIN}" y="${MARGIN + 4}" font-size="5" font-weight="700" fill="#111827">Talking Objects stickers</text>`,
    `<text x="${MARGIN}" y="${MARGIN + 10}" font-size="3" fill="#374151">Print at 100 % (actual size) on matte label paper. The square below must measure exactly 20 mm.</text>`,
    `<rect x="${MARGIN}" y="${MARGIN + 14}" width="20" height="20" fill="none" stroke="#111827" stroke-width="0.4"/>`,
    `<text x="${MARGIN + 24}" y="${MARGIN + 25}" font-size="3" fill="#374151">20 mm check square</text>`,
  ]
  pages[0]!.push(...header)
  y += 40
  for (const p of products) {
    const b = block(p)
    if (y + b.h > PAGE_H - MARGIN) { pages.push([]); y = MARGIN }
    pages[pages.length - 1]!.push(b.svg(MARGIN, y))
    y += b.h + 6
  }
  return pages.map((parts, i) => `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}mm" height="${PAGE_H}mm" viewBox="0 0 ${PAGE_W} ${PAGE_H}" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="Sticker page ${i + 1}"><rect width="${PAGE_W}" height="${PAGE_H}" fill="#fff"/>${parts.join("")}</svg>`)
}

export function printStickers(products: readonly Product[]): void {
  const w = window.open("", "_blank")
  if (!w) return
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Talking Objects stickers</title><style>@page { size: A4; margin: 0 } html, body { margin: 0 } svg { display: block; page-break-after: always }</style></head><body>${stickerPages(products).join("")}<script>window.onload = () => window.print()</script></body></html>`)
  w.document.close()
}
