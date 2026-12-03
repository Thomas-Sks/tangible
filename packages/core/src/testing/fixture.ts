import type { Intrinsics } from "../domain/camera/camera.js"
import type { CameraConfig } from "../domain/config.js"
import type { Pt, Vec3 } from "../domain/math/types.js"

export interface FixtureHeader {
  readonly type: "header"
  readonly version: 1
  readonly name: string
  readonly description?: string
  readonly intrinsics: Intrinsics
  readonly camera: CameraConfig
}
export interface FixtureMarker { readonly id: number; readonly corners: readonly [Pt, Pt, Pt, Pt]; readonly blur?: number }
export interface FixtureFrame {
  readonly t: number
  readonly markers: readonly FixtureMarker[]
  readonly motion?: { readonly gravity: Vec3 }
}
export interface Fixture { readonly header: FixtureHeader; readonly frames: readonly FixtureFrame[] }

const round = (x: number) => Math.round(x * 1000) / 1000
const roundCorners = (c: FixtureMarker["corners"]) => c.map((p) => [round(p[0]), round(p[1])]) as unknown as FixtureMarker["corners"]

/** JSON Lines: header first, then one frame per line. Pixel values are rounded to 1/1000 px so files are stable. */
export function toJsonl(f: Fixture): string {
  const lines = [JSON.stringify(f.header)]
  for (const fr of f.frames) {
    lines.push(JSON.stringify({
      t: fr.t,
      markers: fr.markers.map((m) => ({ id: m.id, corners: roundCorners(m.corners), ...(m.blur !== undefined ? { blur: m.blur } : {}) })),
      ...(fr.motion ? { motion: { gravity: fr.motion.gravity.map(round) } } : {}),
    }))
  }
  return `${lines.join("\n")}\n`
}

export function parseJsonl(text: string): Fixture {
  const lines = text.split("\n").filter((l) => l.trim().length > 0)
  if (lines.length === 0) throw new Error("Empty fixture")
  const header = JSON.parse(lines[0]!) as FixtureHeader
  if (header.type !== "header" || header.version !== 1) throw new Error("Fixture line 1 must be a version 1 header")
  const frames = lines.slice(1).map((l, i) => {
    const f = JSON.parse(l) as FixtureFrame
    if (typeof f.t !== "number" || !Array.isArray(f.markers)) throw new Error(`Fixture line ${i + 2}: expected { t, markers }`)
    return f
  })
  return { header, frames }
}
