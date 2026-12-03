// Builds a Y4M clip for Chrome's fake camera: printed markers seen from above; marker 2 slides toward marker 1.
import { mkdirSync, openSync, writeSync, closeSync } from "node:fs"
import { dirname } from "node:path"
import { markerCells } from "../src/sheet.js"

export function makeVideo(path: string, opts = { w: 640, h: 480, fps: 15, seconds: 6 }): string {
  const { w, h, fps, seconds } = opts
  mkdirSync(dirname(path), { recursive: true })
  const fd = openSync(path, "w")
  writeSync(fd, `YUV4MPEG2 W${w} H${h} F${fps}:1 Ip A1:1 C420jpeg\n`)
  const uv = new Uint8Array((w / 2) * (h / 2)).fill(128)
  const n = fps * seconds
  for (let i = 0; i < n; i++) {
    const y = new Uint8Array(w * h).fill(235)
    const draw = (id: number, x0: number, y0: number, size: number) => {
      const cells = markerCells(id)
      const cell = size / 6
      for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
        if (cells[Math.floor(py / cell)]![Math.floor(px / cell)]) y[(y0 + py) * w + (x0 + px)] = 16
      }
    }
    const u = Math.min(1, Math.max(0, (i / fps - 2) / 2)) // slide between 2 s and 4 s
    draw(0, 40, 40, 96)
    draw(1, 200, 220, 96)
    draw(2, Math.round(470 - 140 * u), 220, 96)
    writeSync(fd, "FRAME\n"); writeSync(fd, y); writeSync(fd, uv); writeSync(fd, uv)
  }
  closeSync(fd)
  return path
}
