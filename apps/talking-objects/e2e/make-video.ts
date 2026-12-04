// Fake head camera: a box with the front sticker of the first product (marker id 0) picked up (it grows: brought closer),
// held in the middle of the view, then put down.
import { closeSync, mkdirSync, openSync, writeSync } from "node:fs"
import { dirname } from "node:path"
import { markerCells } from "@tangible/devtools/sheet"

export function makeVideo(path: string, w = 640, h = 480, fps = 15, seconds = 30): string {
  mkdirSync(dirname(path), { recursive: true })
  const fd = openSync(path, "w")
  writeSync(fd, `YUV4MPEG2 W${w} H${h} F${fps}:1 Ip A1:1 C420jpeg\n`)
  const uv = new Uint8Array((w / 2) * (h / 2)).fill(128)
  for (let i = 0; i < fps * seconds; i++) {
    const y = new Uint8Array(w * h)
    for (let p = 0; p < w * h; p++) y[p] = 70 + ((p * 13) % 29)
    const s = i / fps
    const visible = (s % 15) < 12 // held for 12 s, put down for 3 s
    if (visible) {
      // Picked up: far (small) for 1 s, brought closer over 0.7 s, then held. Multiples of 6 keep the cells whole.
      const inWindow = s % 15, grow = Math.min(1, Math.max(0, (inWindow - 1) / 0.7))
      const M = 6 * Math.round((42 + (150 - 42) * grow) / 6), cell = M / 6
      const x0 = (w - M) / 2 + Math.round(4 * Math.sin(s * 2)), y0 = (h - M) / 2
      for (let py = -30; py < M + 30; py++) for (let px = -30; px < M + 30; px++) y[(y0 + py) * w + x0 + px] = 230
      const cells = markerCells(0) // first sticker allocated by the helper desk (front of the first box)
      for (let py = 0; py < M; py++) for (let px = 0; px < M; px++) if (cells[Math.floor(py / cell)]![Math.floor(px / cell)]) y[(y0 + py) * w + x0 + px] = 16
    }
    writeSync(fd, "FRAME\n"); writeSync(fd, y); writeSync(fd, uv); writeSync(fd, uv)
  }
  closeSync(fd)
  return path
}
