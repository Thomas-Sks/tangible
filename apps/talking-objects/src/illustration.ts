// Product illustrations for the helper desk: the container, with its real sticker codes where they go.
// Shapes only (no <text>): user input never reaches this markup, so it is safe to set as innerHTML.
import { markerCells } from "@tangible/devtools/sheet"
import { DICTIONARY, type Product } from "./model.js"

type Draft = Pick<Product, "container" | "markers" | "stickerMm"> & { readonly diameterMm?: number | undefined }

const r = (n: number) => Math.round(n * 100) / 100
const INK = "#0f172a", LINE = "#94a3b8"

/** One sticker: white quiet zone, then the 6×6 code. `sx` squeezes it horizontally (seen at an angle on a curve). */
function code(id: number, cx: number, cy: number, size: number, sx = 1): string {
  const cell = size / 6, w = size * sx, q = cell * 0.9
  const cells = markerCells(id, DICTIONARY).flatMap((row, y) => row.map((on, x) => (on
    ? `<rect class="c" x="${r(cx - w / 2 + x * cell * sx)}" y="${r(cy - size / 2 + y * cell)}" width="${r(cell * sx + 0.15)}" height="${r(cell + 0.15)}"/>`
    : ""))).join("")
  return `<g data-code="${id}"><rect x="${r(cx - w / 2 - q * sx)}" y="${r(cy - size / 2 - q)}" width="${r(w + 2 * q * sx)}" height="${r(size + 2 * q)}" rx="1.2" fill="#fff" stroke="#cbd5e1" stroke-width="0.6"/><g fill="${INK}" shape-rendering="crispEdges">${cells}</g></g>`
}

/** Sticker size on screen: exaggerated so the code stays visible, but still ordered 15 < 20 < 25 mm. */
const px = (mm: number) => mm * 1.5

function box(d: Draft): string {
  const s = px(d.stickerMm)
  return `<path d="M58 44 L80 28 L156 28 L134 44 Z" fill="#e2e8f0" stroke="${LINE}"/>
<path d="M134 44 L156 28 L156 128 L134 144 Z" fill="#cbd5e1" stroke="${LINE}"/>
<rect x="58" y="44" width="76" height="100" fill="#f8fafc" stroke="${LINE}"/>
<rect x="64" y="128" width="64" height="8" rx="2" fill="#e2e8f0"/>
${code(d.markers[0]!, 96, 84, s)}
<path d="M141 66 l8 -5 v26 l-8 5 z" fill="none" stroke="#0f766e" stroke-width="1.2" stroke-dasharray="2 2"/>`
}

function bottle(d: Draft): string {
  const s = px(d.stickerMm), m = d.markers, n = m.length
  const band = `<rect x="66" y="${r(98 - s / 2 - 7)}" width="68" height="${r(s + 14)}" fill="#ccfbf1" opacity="0.7"/>`
  // Seen from the front: the first sticker faces us, its neighbours wrap away on each side.
  const side = n >= 3 ? code(m[n - 1]!, 72, 98, s, 0.38) : ""
  const right = n >= 2 ? code(m[1]!, 128, 98, s, 0.38) : ""
  return `<path d="M91 20 h18 v14 c0 8 25 12 25 28 v84 q0 8 -8 8 h-52 q-8 0 -8 -8 v-84 c0 -16 25 -20 25 -28 z" fill="#f8fafc" stroke="${LINE}"/>
<rect x="88" y="10" width="24" height="12" rx="2" fill="#475569"/>
<path d="M74 64 q-2 30 0 70" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.9"/>
${band}${side}${code(m[0]!, 100, 98, s)}${right}`
}

function small(d: Draft): string {
  const s = px(d.stickerMm)
  return `<rect x="70" y="70" width="60" height="78" rx="9" fill="#f8fafc" stroke="${LINE}"/>
<rect x="76" y="92" width="48" height="30" rx="3" fill="#fef3c7" opacity="0.8"/>
<rect x="67" y="54" width="66" height="18" rx="4" fill="#64748b"/>
<ellipse cx="100" cy="54" rx="33" ry="7" fill="#94a3b8"/>
<path d="M118 50 C130 38 138 34 146 34" fill="none" stroke="#0f766e" stroke-width="1.2" stroke-dasharray="2 2"/>
<circle cx="160" cy="34" r="${r(s / 2 + 12)}" fill="#fff" stroke="#0f766e" stroke-width="1.2"/>
${code(d.markers[0]!, 160, 34, s)}`
}

/** SVG markup (viewBox 0 0 200 160) of the container and its visible stickers. */
export function illustration(d: Draft): string {
  const body = d.container === "box" ? box(d) : d.container === "bottle" ? bottle(d) : small(d)
  return `<svg viewBox="0 0 200 160" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true"><ellipse cx="100" cy="152" rx="56" ry="5" fill="#0f172a" opacity="0.07"/>${body}</svg>`
}
