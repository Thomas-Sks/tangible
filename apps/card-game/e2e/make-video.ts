// Y4M clip for Chrome's fake camera: a wooden table seen from above with the two printed cards.
// Card 2 slides into card 1 between 7 s and 8 s, then back.
import { closeSync, mkdirSync, openSync, writeSync } from "node:fs"
import { dirname } from "node:path"
import { markerCells } from "@tangible/devtools/sheet"

export function makeVideo(path: string, w = 640, h = 480, fps = 15, seconds = 14): string {
  mkdirSync(dirname(path), { recursive: true })
  const fd = openSync(path, "w")
  writeSync(fd, `YUV4MPEG2 W${w} H${h} F${fps}:1 Ip A1:1 C420jpeg\n`)
  const u = new Uint8Array((w / 2) * (h / 2)).fill(118), v = new Uint8Array((w / 2) * (h / 2)).fill(150) // warm wood tint
  const M = 72, cell = M / 6
  for (let i = 0; i < fps * seconds; i++) {
    const y = new Uint8Array(w * h)
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) y[py * w + px] = 90 + ((px * 7 + Math.floor(py / 9) * 13) % 23)
    const card = (id: number, cx: number, cy: number) => {
      const cw = 112, ch = 156
      for (let py = -ch / 2; py < ch / 2; py++) for (let px = -cw / 2; px < cw / 2; px++) y[(cy + py) * w + cx + px] = 30
      for (let py = -M / 2 - cell; py < M / 2 + cell; py++) for (let px = -M / 2 - cell; px < M / 2 + cell; px++) y[(cy + py) * w + cx + px] = 235
      const cells = markerCells(id)
      for (let py = 0; py < M; py++) for (let px = 0; px < M; px++) if (cells[Math.floor(py / cell)]![Math.floor(px / cell)]) y[(cy - M / 2 + py) * w + cx - M / 2 + px] = 16
    }
    const s = i / fps
    const k = s < 7 ? 0 : s < 8 ? s - 7 : s < 9 ? 1 : s < 10 ? 10 - s : 0
    card(1, 180, 240)
    card(3, Math.round(470 - 170 * k), 240)
    writeSync(fd, "FRAME\n"); writeSync(fd, y); writeSync(fd, u); writeSync(fd, v)
  }
  closeSync(fd)
  return path
}
