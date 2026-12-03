import { DICT_4X4_250_BITS } from "./dict-4x4-50.js"

const SIZES: Readonly<Record<string, number>> = { DICT_4X4_50: 50, DICT_4X4_100: 100, DICT_4X4_250: 250 }

export interface SheetMarker {
  readonly id: number
  /** Printed side of the black square, millimetres (this is the `size` to declare in the registry, in metres). */
  readonly sizeMm: number
  readonly label?: string
}
export interface SheetOptions {
  readonly markers: readonly SheetMarker[]
  readonly page?: "A4" | "Letter"
  readonly marginMm?: number
  readonly dictionary?: string
  readonly title?: string
}
export interface MarkerSheet {
  readonly pdf: Uint8Array
  readonly svgPages: readonly string[]
  readonly pages: number
}

const PAGES = { A4: [210, 297], Letter: [215.9, 279.4] } as const
const PT = 72 / 25.4
const GRID = 6 // 4x4 data + 1 black border cell each side

/** Cell matrix (6x6, true = black) of a marker. Throws for unsupported dictionaries or ids. */
export function markerCells(id: number, dictionary = "DICT_4X4_50"): boolean[][] {
  const size = SIZES[dictionary]
  if (size === undefined) throw new Error(`Marker sheets support DICT_4X4_50, DICT_4X4_100 and DICT_4X4_250 only (got ${dictionary}).`)
  const bits = id >= 0 && id < size ? DICT_4X4_250_BITS[id] : undefined
  if (bits === undefined) throw new Error(`Marker id ${id} is outside ${dictionary} (0..${size - 1}).`)
  return Array.from({ length: GRID }, (_, r) =>
    Array.from({ length: GRID }, (_, c) => r === 0 || c === 0 || r === GRID - 1 || c === GRID - 1 || bits[(r - 1) * 4 + (c - 1)] === "0"))
}

interface Placed { readonly m: SheetMarker; readonly x: number; readonly y: number; readonly page: number }

/** Shelf packing in reading order. Each tile = marker + one white cell of quiet zone each side + a label line. */
function layout(o: SheetOptions): { placed: Placed[]; pages: number; w: number; h: number } {
  const [w, h] = PAGES[o.page ?? "A4"]
  const margin = o.marginMm ?? 12
  const titleH = o.title ? 8 : 0
  const placed: Placed[] = []
  let page = 0, x = margin, y = margin + titleH, rowH = 0
  for (const m of o.markers) {
    const q = m.sizeMm / GRID
    const tileW = m.sizeMm + 2 * q, tileH = m.sizeMm + 2 * q + 6
    if (tileW > w - 2 * margin || tileH > h - 2 * margin - titleH) throw new Error(`Marker ${m.id} (${m.sizeMm} mm) does not fit on the page.`)
    if (x + tileW > w - margin) { x = margin; y += rowH + 3; rowH = 0 }
    if (y + tileH > h - margin) { page++; x = margin; y = margin + titleH; rowH = 0 }
    placed.push({ m, x: x + q, y: y + q, page })
    x += tileW + 3
    rowH = Math.max(rowH, tileH)
  }
  return { placed, pages: page + 1, w, h }
}

const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, "?")
const xml = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!)
const f = (n: number) => (Math.round(n * 1000) / 1000).toString()
const caption = (m: SheetMarker) => `#${m.id}  ${m.sizeMm} mm${m.label ? `  ${m.label}` : ""}`

/** Printable marker sheet. Print at 100% scale ("actual size"), then measure one marker to check. */
export function markerSheet(o: SheetOptions): MarkerSheet {
  const dict = o.dictionary ?? "DICT_4X4_50"
  const { placed, pages, w, h } = layout(o)

  // ---- PDF (vector, built-in Helvetica, no dependency) ----
  const streams: string[] = []
  for (let p = 0; p < pages; p++) {
    const ops: string[] = ["0 g"]
    const Y = (mm: number) => (h - mm) * PT
    if (o.title) ops.push(`BT /F1 11 Tf ${f((o.marginMm ?? 12) * PT)} ${f(Y((o.marginMm ?? 12) + 4))} Td (${esc(o.title)}) Tj ET`)
    for (const { m, x, y } of placed.filter((q) => q.page === p)) {
      const cell = m.sizeMm / GRID
      markerCells(m.id, dict).forEach((row, r) => row.forEach((black, c) => {
        if (black) ops.push(`${f((x + c * cell) * PT)} ${f(Y(y + (r + 1) * cell))} ${f(cell * PT)} ${f(cell * PT)} re f`)
      }))
      ops.push(`0.6 G 0.3 w [2 2] 0 d ${f((x - cell) * PT)} ${f(Y(y + m.sizeMm + cell))} ${f((m.sizeMm + 2 * cell) * PT)} ${f((m.sizeMm + 2 * cell) * PT)} re S [] 0 d`)
      ops.push(`BT /F1 7 Tf ${f((x - cell) * PT)} ${f(Y(y + m.sizeMm + cell + 4))} Td (${esc(caption(m))}) Tj ET`)
    }
    streams.push(ops.join("\n"))
  }
  const objs: string[] = []
  const pageIds = streams.map((_, i) => 4 + i * 2)
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>"
  objs[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages} >>`
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  streams.forEach((s, i) => {
    objs[4 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(w * PT)} ${f(h * PT)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`
    objs[5 + i * 2] = `<< /Length ${s.length} >>\nstream\n${s}\nendstream`
  })
  let body = "%PDF-1.4\n"
  const offsets: number[] = []
  for (let i = 1; i < objs.length; i++) { offsets[i] = body.length; body += `${i} 0 obj\n${objs[i]}\nendobj\n` }
  const xref = body.length
  body += `xref\n0 ${objs.length}\n0000000000 65535 f \n${offsets.slice(1).map((o2) => `${String(o2).padStart(10, "0")} 00000 n \n`).join("")}`
  body += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  const pdf = new TextEncoder().encode(body)

  // ---- SVG (screen preview, same geometry in mm) ----
  const svgPages = Array.from({ length: pages }, (_, p) => {
    const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" role="img" aria-label="${xml(`Marker sheet page ${p + 1} of ${pages}`)}"><rect width="${w}" height="${h}" fill="#fff"/>`]
    if (o.title) parts.push(`<text x="${o.marginMm ?? 12}" y="${(o.marginMm ?? 12) + 4}" font-family="Helvetica, Arial, sans-serif" font-size="3.9">${xml(o.title)}</text>`)
    for (const { m, x, y } of placed.filter((q) => q.page === p)) {
      const cell = m.sizeMm / GRID
      parts.push(`<g aria-label="${xml(caption(m))}">`)
      markerCells(m.id, dict).forEach((row, r) => row.forEach((black, c) => {
        if (black) parts.push(`<rect x="${f(x + c * cell)}" y="${f(y + r * cell)}" width="${f(cell)}" height="${f(cell)}" fill="#000" shape-rendering="crispEdges"/>`)
      }))
      parts.push(`<text x="${f(x - cell)}" y="${f(y + m.sizeMm + cell + 4)}" font-family="Helvetica, Arial, sans-serif" font-size="2.5">${xml(caption(m))}</text></g>`)
    }
    parts.push("</svg>")
    return parts.join("")
  })
  return { pdf, svgPages, pages }
}
