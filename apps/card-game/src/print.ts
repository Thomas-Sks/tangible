import { markerCells } from "@tangible/devtools/sheet"
import { CARD_MARKER_SIZE, type Player } from "./cards.js"

const CARD_W = 63, CARD_H = 88 // mm, playing-card size
const MARKER = CARD_MARKER_SIZE * 1000
export const PLAYER_STYLE = [
  { name: "Player 1", color: "#ff7a1a", shape: "circle", label: "CIRCLE" },
  { name: "Player 2", color: "#a26bff", shape: "diamond", label: "DIAMOND" },
] as const

function marker(id: number, x: number, y: number): string {
  const cell = MARKER / 6
  const rects: string[] = [`<rect x="${x - cell}" y="${y - cell}" width="${MARKER + 2 * cell}" height="${MARKER + 2 * cell}" fill="#fff"/>`]
  markerCells(id).forEach((row, r) => row.forEach((black, c) => {
    if (black) rects.push(`<rect x="${(x + c * cell).toFixed(3)}" y="${(y + r * cell).toFixed(3)}" width="${cell.toFixed(3)}" height="${cell.toFixed(3)}" fill="#000" shape-rendering="crispEdges"/>`)
  }))
  return rects.join("")
}

function face(player: Player, side: "front" | "back", x: number, y: number): string {
  const s = PLAYER_STYLE[player]
  const id = side === "front" ? 1 + 2 * player : 2 + 2 * player
  const mx = x + (CARD_W - MARKER) / 2, my = y + (CARD_H - MARKER) / 2
  const title = side === "front" ? "SUMMON" : "SHIELD"
  return [
    `<rect x="${x + 1.5}" y="${y + 1.5}" width="${CARD_W - 3}" height="${CARD_H - 3}" rx="3" fill="#1b1030" stroke="${s.color}" stroke-width="3"/>`,
    s.shape === "circle"
      ? `<circle cx="${x + 12}" cy="${y + 11}" r="3" fill="${s.color}"/>`
      : `<rect x="${x + 9.5}" y="${y + 8.5}" width="5" height="5" fill="${s.color}" transform="rotate(45 ${x + 12} ${y + 11})"/>`,
    `<text x="${x + CARD_W / 2 + 3}" y="${y + 13}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="6" fill="${s.color}">${title}</text>`,
    marker(id, mx, my),
    `<text x="${x + CARD_W / 2}" y="${y + CARD_H - 8}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="4.2" fill="#f4ecdf">${s.name} · ${s.label}</text>`,
  ].join("")
}

/**
 * One A4 page with two fold-over strips: cut along the solid line, fold along the dashed line, glue.
 * Each card then shows its front marker on one side and its back marker on the other.
 */
export function cardSheetSvg(): string {
  const W = 210, H = 297
  const parts: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" role="img" aria-label="Printable Monster Mash cards">`,
    `<rect width="${W}" height="${H}" fill="#fff"/>`,
    `<text x="15" y="16" font-family="Helvetica, Arial, sans-serif" font-size="5" font-weight="700">Monster Mash cards. Print at 100% (actual size).</text>`,
    `<text x="15" y="23" font-family="Helvetica, Arial, sans-serif" font-size="3.6">Cut along the solid lines, fold along the dashed line, glue the halves back to back. Each black square must measure ${MARKER} mm.</text>`]
  ;([0, 1] as Player[]).forEach((p) => {
    const x = (W - 2 * CARD_W) / 2, y = 35 + p * (CARD_H + 30)
    parts.push(face(p, "front", x, y), face(p, "back", x + CARD_W, y))
    parts.push(`<rect x="${x}" y="${y}" width="${2 * CARD_W}" height="${CARD_H}" fill="none" stroke="#000" stroke-width="0.3"/>`)
    parts.push(`<line x1="${x + CARD_W}" y1="${y - 4}" x2="${x + CARD_W}" y2="${y + CARD_H + 4}" stroke="#000" stroke-width="0.3" stroke-dasharray="2 1.5"/>`)
    parts.push(`<text x="${x + CARD_W}" y="${y - 6}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="3">fold</text>`)
  })
  parts.push("</svg>")
  return parts.join("")
}

/** Open a print-ready page with the card sheet. */
export function printCards(): void {
  const w = window.open("", "_blank")
  if (!w) return
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Monster Mash cards</title>
<style>@page { size: A4; margin: 0 } html, body { margin: 0 } svg { display: block }</style></head>
<body>${cardSheetSvg()}<script>window.onload = () => window.print()</script></body></html>`)
  w.document.close()
}
